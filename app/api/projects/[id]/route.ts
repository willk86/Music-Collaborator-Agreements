import { prisma } from "@/lib/prisma";
import { getCurrentUserId } from "@/lib/auth";
import { NextResponse } from "next/server";

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const userId = await getCurrentUserId();

    if (!userId) {
      return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
    }

    const { id } = await params;

    const result = await prisma.$transaction(async (tx) => {
      const project = await tx.project.findFirst({
        where: { id, userId },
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

      await tx.agreementVersion.deleteMany({
        where: { projectId: id },
      });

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
