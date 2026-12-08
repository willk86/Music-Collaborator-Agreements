
import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: agreementVersionId } = await params;
    const body = await request.json();

    const projectCollaboratorId =
      typeof body.projectCollaboratorId === "string"
        ? body.projectCollaboratorId.trim()
        : "";

    const signerName =
      typeof body.signerName === "string"
        ? body.signerName.trim()
        : "";

    const signatureData =
      typeof body.signatureData === "string"
        ? body.signatureData.trim()
        : "";

    if (!projectCollaboratorId || !signerName || !signatureData) {
      return NextResponse.json(
        { error: "Collaborator, signer name, and signature are required." },
        { status: 400 }
      );
    }

    const result = await prisma.$transaction(async (tx) => {
      const agreement = await tx.agreementVersion.findUnique({
        where: { id: agreementVersionId },
      });

      if (!agreement) {
        throw new Error("AGREEMENT_NOT_FOUND");
      }

      const signature = await tx.agreementSignature.findFirst({
        where: {
          agreementVersionId,
          projectCollaboratorId,
        },
      });

      if (!signature) {
        throw new Error("SIGNATURE_RECORD_NOT_FOUND");
      }

      if (signature.signedAt) {
        throw new Error("ALREADY_SIGNED");
      }

      const updatedSignature = await tx.agreementSignature.update({
        where: { id: signature.id },
        data: {
          signerName,
          signatureData,
          signedAt: new Date(),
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
          projectId: agreement.projectId,
          agreementVersionId,
          actorName: signerName,
          action: "AGREEMENT_SIGNED",
          detailsJson: JSON.stringify({
            projectCollaboratorId,
            signedAt: updatedSignature.signedAt,
          }),
        },
      });

      return {
        signature: updatedSignature,
        status,
      };
    });

    return NextResponse.json(result);
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Unknown error";

    if (message === "AGREEMENT_NOT_FOUND") {
      return NextResponse.json(
        { error: "Agreement not found." },
        { status: 404 }
      );
    }

    if (message === "SIGNATURE_RECORD_NOT_FOUND") {
      return NextResponse.json(
        { error: "This collaborator is not required to sign this agreement." },
        { status: 404 }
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
      { error: "Failed to record signature." },
      { status: 500 }
    );
  }
}
