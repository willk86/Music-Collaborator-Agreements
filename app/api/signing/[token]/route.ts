
import { createHash } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ token: string }> }
) {
  try {
    const { token } = await params;

    if (!/^[a-f0-9]{64}$/i.test(token)) {
      return NextResponse.json(
        { error: "Invalid signing link." },
        { status: 403 }
      );
    }

    const tokenHash = createHash("sha256")
      .update(token)
      .digest("hex");

    const signature = await prisma.agreementSignature.findFirst({
      where: {
        signingLink: {
          is: {
            tokenHash,
            usedAt: null,
            OR: [
              { expiresAt: null },
              { expiresAt: { gt: new Date() } },
            ],
          },
        },
      },
      include: {
        agreementVersion: true,
        signingLink: true,
        projectCollaborator: {
          include: {
            collaborator: true,
          },
        },
      },
    });

    if (!signature || !signature.signingLink) {
      return NextResponse.json(
        { error: "This signing link is invalid, expired, or already used." },
        { status: 403 }
      );
    }

    if (signature.signedAt) {
      return NextResponse.json(
        { error: "This agreement has already been signed." },
        { status: 403 }
      );
    }

    const snapshot = JSON.parse(
      signature.agreementVersion.snapshotJson
    );

    return NextResponse.json(
      {
        agreement: {
          id: signature.agreementVersion.id,
          version: signature.agreementVersion.version,
          contentHash: signature.agreementVersion.contentHash,
          snapshot,
        },
        signer: {
          projectCollaboratorId: signature.projectCollaboratorId,
          artistName:
            signature.projectCollaborator.collaborator.artistName,
          legalName:
            signature.projectCollaborator.collaborator.legalName,
          email: signature.projectCollaborator.collaborator.email,
          signerName: signature.signerName,
        },
      },
      {
        headers: {
          "Cache-Control": "no-store, private",
        },
      }
    );
  } catch (error) {
    console.error("Signing link validation failed:", error);

    return NextResponse.json(
      { error: "Failed to load the agreement." },
      { status: 500 }
    );
  }
}
