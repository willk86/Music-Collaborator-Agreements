
import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";

type SnapshotTrack = {
  title: string;
  artistDisplayName: string;
  contributions: {
    artistName: string;
    legalName: string | null;
    role: string;
  }[];
  splits: {
    projectCollaboratorId: string;
    artistName: string;
    legalName: string | null;
    percentage: number;
  }[];
  totalAllocation: number;
};

function safeFilename(value: string) {
  return value
    .replace(/[^a-z0-9_-]/gi, "_")
    .replace(/_+/g, "_")
    .slice(0, 60);
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string; signatureId: string }> }
) {
  try {
    const { id, signatureId } = await params;

    const agreement = await prisma.agreementVersion.findUnique({
      where: { id },
      include: {
        signatures: {
          where: { id: signatureId },
        },
      },
    });

    if (!agreement) {
      return NextResponse.json(
        { error: "Agreement not found." },
        { status: 404 }
      );
    }

    const signature = agreement.signatures[0];

    if (!signature || !signature.signedAt || !signature.signatureData) {
      return NextResponse.json(
        { error: "A completed signature is required to download this PDF." },
        { status: 403 }
      );
    }

    const snapshot = JSON.parse(agreement.snapshotJson);

    const pdf = await PDFDocument.create();
    const regularFont = await pdf.embedFont(StandardFonts.Helvetica);
    const boldFont = await pdf.embedFont(StandardFonts.HelveticaBold);

    const pageWidth = 595.28;
    const pageHeight = 841.89;
    const margin = 48;
    const fontSize = 10;
    const lineHeight = 15;

    let page = pdf.addPage([pageWidth, pageHeight]);
    let y = pageHeight - margin;

    function addPage() {
      page = pdf.addPage([pageWidth, pageHeight]);
      y = pageHeight - margin;
    }

    function writeLine(
      value: string,
      options?: { bold?: boolean; size?: number; color?: ReturnType<typeof rgb> }
    ) {
      const size = options?.size ?? fontSize;
      const font = options?.bold ? boldFont : regularFont;

      if (y < margin + lineHeight) {
        addPage();
      }

      page.drawText(value, {
        x: margin,
        y,
        size,
        font,
        color: options?.color ?? rgb(0.12, 0.12, 0.12),
        maxWidth: pageWidth - margin * 2,
      });

      y -= lineHeight;
    }

    function writeParagraph(value: string, bold = false) {
      const font = bold ? boldFont : regularFont;
      const maxWidth = pageWidth - margin * 2;
      const words = value.split(/\s+/);
      let line = "";

      for (const word of words) {
        const candidate = line ? `${line} ${word}` : word;

        if (font.widthOfTextAtSize(candidate, fontSize) > maxWidth) {
          if (line) writeLine(line, { bold });
          line = word;
        } else {
          line = candidate;
        }
      }

      if (line) writeLine(line, { bold });
    }

    writeLine(snapshot.project.name, { bold: true, size: 20 });
    writeLine(`Agreement version ${agreement.version}`, {
      bold: true,
      size: 13,
    });
    writeLine(`Project type: ${snapshot.project.projectType}`);
    writeLine(
      `Planned release: ${
        snapshot.project.plannedReleaseDate
          ? new Date(snapshot.project.plannedReleaseDate).toLocaleDateString()
          : "Not specified"
      }`
    );

    y -= 12;
    writeLine("PARTICIPANTS", { bold: true, size: 13 });

    for (const collaborator of snapshot.collaborators) {
      const name = collaborator.legalName
        ? `${collaborator.artistName} (${collaborator.legalName})`
        : collaborator.artistName;

      writeParagraph(name);
    }

    y -= 12;
    writeLine("TRACK CONTRIBUTIONS AND REVENUE SPLITS", {
      bold: true,
      size: 13,
    });

    for (const track of snapshot.tracks as SnapshotTrack[]) {
      y -= 8;
      writeParagraph(track.title, true);
      writeParagraph(`Artist: ${track.artistDisplayName}`);

      writeLine("Contributions:", { bold: true });

      for (const contribution of track.contributions) {
        writeParagraph(
          `${contribution.artistName} — ${contribution.role}`
        );
      }

      y -= 4;
      writeLine("Revenue allocation:", { bold: true });

      for (const split of track.splits) {
        writeParagraph(
          `${split.artistName}: ${split.percentage.toFixed(2)}%`
        );
      }

      writeLine(
        `Total allocation: ${track.totalAllocation.toFixed(2)}%`,
        { bold: true }
      );
    }

    y -= 16;
    writeLine("COLLABORATOR SIGNATURE", { bold: true, size: 13 });

    writeParagraph(`Signer: ${signature.signerName}`);
    writeParagraph(
      `Signed on: ${signature.signedAt.toISOString()}`
    );

    writeLine("Typed signature:", { bold: true });
    writeParagraph(signature.signatureData);

    y -= 16;
    writeLine("AGREEMENT VERIFICATION", { bold: true, size: 13 });
    writeParagraph(`Version: ${agreement.version}`);
    writeParagraph(`SHA-256: ${agreement.contentHash ?? "Unavailable"}`);

    const pdfBytes = await pdf.save();

    const filename = safeFilename(
      `${snapshot.project.name}_v${agreement.version}_${signature.signerName}`
    );

    return new NextResponse(Buffer.from(pdfBytes), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${filename}.pdf"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    console.error("PDF generation failed:", error);

    return NextResponse.json(
      { error: "Failed to generate agreement PDF." },
      { status: 500 }
    );
  }
}
