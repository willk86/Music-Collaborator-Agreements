import { prisma } from "@/lib/prisma";
import { getCurrentUserId } from "@/lib/auth";
import { NextResponse } from "next/server";

export async function POST(request: Request) {
  try {
    const userId = await getCurrentUserId();

    if (!userId) {
      return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
    }

    const body = await request.json();

    const keepId =
      typeof body.keepId === "string" ? body.keepId : "";
    const mergeId =
      typeof body.mergeId === "string" ? body.mergeId : "";

    if (!keepId || !mergeId || keepId === mergeId) {
      return NextResponse.json(
        { error: "Select two different collaborator profiles." },
        { status: 400 }
      );
    }

    const result = await prisma.$transaction(async (tx) => {
      const keep = await tx.collaborator.findFirst({
        where: { id: keepId, userId },
      });

      const duplicate = await tx.collaborator.findFirst({
        where: { id: mergeId, userId },
      });

      if (!keep || !duplicate) {
        throw new Error("COLLABORATOR_NOT_FOUND");
      }

      if (
        keep.legalName &&
        duplicate.legalName &&
        keep.legalName !== duplicate.legalName
      ) {
        throw new Error("LEGAL_NAME_CONFLICT");
      }

      if (
        keep.email &&
        duplicate.email &&
        keep.email.toLowerCase() !== duplicate.email.toLowerCase()
      ) {
        throw new Error("EMAIL_CONFLICT");
      }

      const memberships = await tx.projectCollaborator.findMany({
        where: {
          collaboratorId: { in: [keep.id, duplicate.id] },
          project: { userId },
        },
        include: {
          project: { select: { status: true } },
        },
      });

      if (
        memberships.some(
          (membership) => membership.project.status === "ARCHIVED"
        )
      ) {
        throw new Error("ARCHIVED_PROJECT");
      }

      const duplicateMemberships = memberships.filter(
        (membership) => membership.collaboratorId === duplicate.id
      );

      for (const membership of duplicateMemberships) {
        const existingMembership =
          await tx.projectCollaborator.findUnique({
            where: {
              projectId_collaboratorId: {
                projectId: membership.projectId,
                collaboratorId: keep.id,
              },
            },
          });

        if (existingMembership) {
          const contributions = await tx.contribution.findMany({
            where: { projectCollaboratorId: membership.id },
          });

          for (const contribution of contributions) {
            const existingContribution =
              await tx.contribution.findUnique({
                where: {
                  trackId_projectCollaboratorId_role: {
                    trackId: contribution.trackId,
                    projectCollaboratorId: existingMembership.id,
                    role: contribution.role,
                  },
                },
              });

            if (existingContribution) {
              await tx.contribution.delete({
                where: { id: contribution.id },
              });
            } else {
              await tx.contribution.update({
                where: { id: contribution.id },
                data: {
                  projectCollaboratorId: existingMembership.id,
                },
              });
            }
          }

          await tx.agreementSignature.updateMany({
            where: { projectCollaboratorId: membership.id },
            data: { projectCollaboratorId: existingMembership.id },
          });

          await tx.projectCollaborator.delete({
            where: { id: membership.id },
          });
        } else {
          await tx.projectCollaborator.update({
            where: { id: membership.id },
            data: { collaboratorId: keep.id },
          });
        }
      }

      await tx.collaborator.update({
        where: { id: keep.id, userId },
        data: {
          legalName: keep.legalName || duplicate.legalName,
          email: keep.email || duplicate.email,
        },
      });

      await tx.collaborator.delete({
        where: { id: duplicate.id, userId },
      });

      return {
        keptCollaboratorId: keep.id,
        mergedCollaboratorId: duplicate.id,
      };
    });

    return NextResponse.json({
      message: "Collaborator profiles merged successfully.",
      ...result,
    });
  } catch (error) {
    if (error instanceof Error) {
      const messages: Record<string, string> = {
        COLLABORATOR_NOT_FOUND:
          "One or both collaborator profiles were not found.",
        LEGAL_NAME_CONFLICT:
          "The profiles have different legal names. Resolve this before merging.",
        EMAIL_CONFLICT:
          "The profiles have different email addresses. Resolve this before merging.",
        ARCHIVED_PROJECT:
          "These collaborator profiles are linked to an archived project. They cannot be merged.",
      };

      if (messages[error.message]) {
        return NextResponse.json(
          { error: messages[error.message] },
          { status: 409 }
        );
      }
    }

    console.error("Collaborator merge failed:", error);
    return NextResponse.json(
      { error: "Failed to merge collaborator profiles." },
      { status: 500 }
    );
  }
}
