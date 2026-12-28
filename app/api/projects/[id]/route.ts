
import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;

    const result = await prisma.$transaction(async (tx) => {
      const project = await tx.project.findUnique({
        where: { id },
        include: {
          agreements: {
            select: {
              signatures: {
                where: {
                  signedAt: { not: null },
                },
                select: { id: true },
              },
            },
          },
        },
      });

      if (!project) {
        return { action: "NOT_FOUND" as const };
      }

      const hasSignedSignatures = project.agreements.some(
        (agreement) => agreement.signatures.length > 0
      );

      if (hasSignedSignatures) {
        await tx.project.update({
          where: { id },
          data: { status: "ARCHIVED" },
        });

        return { action: "ARCHIVED" as const };
      }

      // Delete agreements first so their unsigned signatures,
      // signing links and related PDF records are removed.
      await tx.agreementVersion.deleteMany({
        where: { projectId: id },
      });

      // Project-specific records are removed through the
      // configured cascade relationships. Global collaborators remain.
      await tx.project.delete({
        where: { id },
      });

      return { action: "DELETED" as const };
    });

    if (result.action === "NOT_FOUND") {
      return NextResponse.json(
        { error: "Project not found." },
        { status: 404 }
      );
    }

    return NextResponse.json(result);
  } catch (error) {
    console.error("Project deletion/archive failed:", error);

    return NextResponse.json(
      { error: "Failed to delete or archive project." },
      { status: 500 }
    );
  }
}
