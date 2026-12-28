
import { createHash } from "node:crypto";
import {
  uploadSignedPdf,
  deleteSignedPdf,
} from "@/lib/s3";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";

async function generateSignedPdf(
  snapshot: any,
  signature: {
    signerName: string;
    signatureData: string;
    signedAt: Date;
  },
  version: number,
  contentHash: string | null
) {
  const pdf = await PDFDocument.create();

  const regularFont = await pdf.embedFont(StandardFonts.Helvetica);
  const boldFont = await pdf.embedFont(StandardFonts.HelveticaBold);

  const pageWidth = 595.28;
  const pageHeight = 841.89;
  const margin = 50;
  const usableWidth = pageWidth - margin * 2;

  let page = pdf.addPage([pageWidth, pageHeight]);
  let y = pageHeight - margin;

  function addPage() {
    page = pdf.addPage([pageWidth, pageHeight]);
    y = pageHeight - margin;
  }

  function writeLine(
    text: string,
    options?: {
      bold?: boolean;
      size?: number;
      indent?: number;
    }
  ) {
    const size = options?.size ?? 10;
    const font = options?.bold ? boldFont : regularFont;
    const indent = options?.indent ?? 0;

    if (y < margin + size + 5) {
      addPage();
    }

    page.drawText(text, {
      x: margin + indent,
      y,
      size,
      font,
      color: rgb(0.1, 0.1, 0.1),
      maxWidth: usableWidth - indent,
    });

    y -= size + 6;
  }

  function writeParagraph(
    text: string,
    options?: {
      bold?: boolean;
      size?: number;
      indent?: number;
    }
  ) {
    const size = options?.size ?? 10;
    const font = options?.bold ? boldFont : regularFont;
    const indent = options?.indent ?? 0;

    const words = String(text).split(/\s+/);
    let line = "";

    for (const word of words) {
      const candidate = line ? `${line} ${word}` : word;

      if (
        font.widthOfTextAtSize(candidate, size) >
        usableWidth - indent
      ) {
        if (line) {
          writeLine(line, options);
        }
        line = word;
      } else {
        line = candidate;
      }
    }

    if (line) {
      writeLine(line, options);
    }
  }

  function heading(text: string) {
    y -= 8;
    writeLine(text, { bold: true, size: 13 });
    y -= 3;
  }

  const project = snapshot.project;

  writeLine("MUSIC COLLABORATOR AGREEMENT", {
    bold: true,
    size: 18,
  });

  writeLine(project.name, { bold: true, size: 15 });

  writeLine(`Agreement version: ${version}`);
  writeLine(`Project type: ${project.projectType}`);

  writeLine(
    `Planned release: ${
      project.plannedReleaseDate
        ? new Date(project.plannedReleaseDate).toLocaleDateString("en-GB")
        : "Not specified"
    }`
  );

  heading("1. PROJECT COLLABORATORS");

  for (const collaborator of snapshot.collaborators) {
    const identity = collaborator.legalName
      ? `${collaborator.artistName} (${collaborator.legalName})`
      : collaborator.artistName;

    writeParagraph(identity);
  }

  heading("2. TRACK CONTRIBUTIONS AND REVENUE ALLOCATION");

  for (const track of snapshot.tracks) {
    writeLine(track.title, { bold: true, size: 11 });

    writeLine(`Artist: ${track.artistDisplayName}`);

    writeLine("Contributions:", { bold: true });

    for (const contribution of track.contributions) {
      writeParagraph(
        `${contribution.artistName} — ${contribution.role}`,
        { indent: 10 }
      );
    }

    writeLine("Revenue allocation:", { bold: true });

    for (const split of track.splits) {
      writeLine(
        `${split.artistName}: ${split.percentage}%`,
        { indent: 10 }
      );
    }

    writeLine(`Total allocation: ${track.totalAllocation}%`);

    y -= 8;
  }

  heading("3. REVENUE CALCULATION METHOD");

  writeParagraph(snapshot.revenueCalculation.description);

  heading("4. COLLABORATOR SIGNATURE");

  writeLine(`Signer: ${signature.signerName}`);
  writeLine(`Typed signature: ${signature.signatureData}`);

  writeLine(
    `Signed on: ${signature.signedAt.toISOString()}`
  );

  heading("5. AGREEMENT VERIFICATION");

  writeParagraph(
    "This PDF represents the agreement snapshot reviewed and signed by the collaborator identified above."
  );

  writeParagraph(`Agreement SHA-256: ${contentHash ?? "Unavailable"}`);

  const pdfBytes = await pdf.save();

  return Buffer.from(pdfBytes);
}


export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  let storageKey: string | null = null;
  let pdfUploaded = false;

  try {
    // Reject requests from other websites.
    const origin = request.headers.get("origin");

    if (!origin) {
      return NextResponse.json(
        { error: "Missing request origin." },
        { status: 403 }
      );
    }

    let suppliedOrigin: string;

    try {
      suppliedOrigin = new URL(origin).origin;
    } catch {
      return NextResponse.json(
        { error: "Invalid request origin." },
        { status: 403 }
      );
    }

    const expectedOrigin = new URL(request.url).origin;

    if (suppliedOrigin !== expectedOrigin) {
      return NextResponse.json(
        { error: "Cross-origin signing requests are not allowed." },
        { status: 403 }
      );
    }

    const { id: agreementVersionId } = await params;
    const body = await request.json();

    const token =
      typeof body.token === "string" ? body.token.trim() : "";

    const signerName =
      typeof body.signerName === "string"
        ? body.signerName.trim()
        : "";

    const signatureData =
      typeof body.signatureData === "string"
        ? body.signatureData.trim()
        : "";

    if (
      !/^[a-f0-9]{64}$/i.test(token) ||
      !signerName ||
      !signatureData
    ) {
      return NextResponse.json(
        {
          error:
            "A valid signing link, signer name, and signature are required.",
        },
        { status: 400 }
      );
    }

    if (signerName.length > 200 || signatureData.length > 20000) {
      return NextResponse.json(
        { error: "The signer name or signature is too long." },
        { status: 400 }
      );
    }

    const tokenHash = createHash("sha256")
      .update(token)
      .digest("hex");

    const result = await prisma.$transaction(async (tx) => {
      const now = new Date();

      const signature = await tx.agreementSignature.findFirst({
        where: {
          agreementVersionId,
          signingLink: {
            is: {
              tokenHash,
              usedAt: null,
              OR: [
                { expiresAt: null },
                { expiresAt: { gt: now } },
              ],
            },
          },
        },
        include: {
          agreementVersion: true,
          signingLink: true,
        },
      });

      if (!signature || !signature.signingLink) {
        throw new Error("INVALID_OR_EXPIRED_LINK");
      }

      if (signature.signedAt) {
        throw new Error("ALREADY_SIGNED");
      }

      const claimedLink = await tx.signingLink.updateMany({
        where: {
          id: signature.signingLink.id,
          tokenHash,
          usedAt: null,
          OR: [
            { expiresAt: null },
            { expiresAt: { gt: now } },
          ],
        },
        data: {
          usedAt: now,
        },
      });

      if (claimedLink.count !== 1) {
        throw new Error("INVALID_OR_EXPIRED_LINK");
      }

      const updatedSignature = await tx.agreementSignature.update({
        where: { id: signature.id },
        data: {
          signerName,
          signatureData,
          signedAt: now,
        },
      });

      const signatures = await tx.agreementSignature.findMany({
        where: { agreementVersionId },
      });

      const signedCount = signatures.filter(
        (item) => item.signedAt !== null
      ).length;

      const status =
        signedCount === signatures.length
          ? "FULLY_SIGNED"
          : signedCount > 0
            ? "PARTIALLY_SIGNED"
            : "DRAFT";

      await tx.agreementVersion.update({
        where: { id: agreementVersionId },
        data: { status },
      });

      await tx.auditEvent.create({
        data: {
          projectId: signature.agreementVersion.projectId,
          agreementVersionId,
          actorName: signerName,
          action: "AGREEMENT_SIGNED",
          detailsJson: JSON.stringify({
            projectCollaboratorId:
              signature.projectCollaboratorId,
            signedAt: now,
          }),
        },
      });

      const snapshot = JSON.parse(
        signature.agreementVersion.snapshotJson
      );

      const pdfBytes = await generateSignedPdf(
        snapshot,
        {
          signerName: updatedSignature.signerName,
          signatureData: updatedSignature.signatureData!,
          signedAt: updatedSignature.signedAt!,
        },
        signature.agreementVersion.version,
        signature.agreementVersion.contentHash
      );

      const safeProjectName = snapshot.project.name
        .replace(/[^a-z0-9-_]/gi, "_")
        .slice(0, 60);

      const safeSignerName = signerName
        .replace(/[^a-z0-9-_]/gi, "_")
        .slice(0, 60);

      const fileName =
        `${safeProjectName}_v${signature.agreementVersion.version}_` +
        `${safeSignerName}_${signature.id}.pdf`;

      storageKey = `signed-agreements/${fileName}`;

await uploadSignedPdf(storageKey, pdfBytes);
pdfUploaded = true;

await tx.signedAgreementPdf.create({
  data: {
    signatureId: signature.id,
    fileName,
    storagePath: storageKey,
  },
});

return {
  pdfBytes,
  fileName,
};
    });

    return new NextResponse(result.pdfBytes, {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${result.fileName}"`,
        "Content-Length": String(result.pdfBytes.length),
        "Cache-Control": "no-store, private",
      },
    });
  } catch (error) {
    // Remove an archive file if the database transaction fails.
    if (pdfUploaded && storageKey) {
    try {
        await deleteSignedPdf(storageKey);
      } catch (cleanupError) {
        console.error(
          "Failed to clean up uploaded S3 PDF:",
        cleanupError
      );
    }
  }
    if (pdfUploaded && storageKey) {
  try {
    await deleteSignedPdf(storageKey);
  } catch (cleanupError) {
    console.error(
      "Failed to clean up uploaded S3 PDF:",
      cleanupError
    );
  }
}
    if (pdfUploaded && storageKey) {
  try {
    await deleteSignedPdf(storageKey);
  } catch (cleanupError) {
    console.error(
      "Failed to clean up uploaded S3 PDF:",
      cleanupError
    );
  }
}

    const message =
      error instanceof Error ? error.message : "Unknown error";

    if (message === "INVALID_OR_EXPIRED_LINK") {
      return NextResponse.json(
        {
          error:
            "This signing link is invalid, expired, or has already been used.",
        },
        { status: 403 }
      );
    }

    if (message === "ALREADY_SIGNED") {
      return NextResponse.json(
        { error: "This collaborator has already signed this agreement." },
        { status: 409 }
      );
    }

    console.error("Agreement signing failed:", error);

    return NextResponse.json(
      { error: "Failed to record signature and generate PDF." },
      { status: 500 }
    );
  }
}
