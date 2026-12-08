
import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";

export async function GET() {
  try {
    const collaborators = await prisma.collaborator.findMany({
      include: {
        projects: {
          include: {
            project: {
              select: {
                id: true,
                name: true,
              },
            },
          },
        },
      },
      orderBy: {
        artistName: "asc",
      },
    });

    return NextResponse.json(
      collaborators.map((collaborator) => ({
        id: collaborator.id,
        artistName: collaborator.artistName,
        legalName: collaborator.legalName,
        email: collaborator.email,
        projects: collaborator.projects.map((membership) => ({
          id: membership.project.id,
          name: membership.project.name,
        })),
      }))
    );
  } catch (error) {
    console.error("Failed to fetch global collaborators:", error);
    return NextResponse.json(
      { error: "Failed to fetch global collaborators." },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();

    const artistName =
      typeof body.artistName === "string" ? body.artistName.trim() : "";
    const legalName =
      typeof body.legalName === "string" ? body.legalName.trim() : "";
    const email =
      typeof body.email === "string" ? body.email.trim() : "";
    const projectId =
      typeof body.projectId === "string" ? body.projectId : "";

    if (!artistName || !projectId) {
      return NextResponse.json(
        { error: "Artist name and project ID are required." },
        { status: 400 }
      );
    }

    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json(
        { error: "Please provide a valid email address." },
        { status: 400 }
      );
    }

    const result = await prisma.$transaction(async (tx) => {
      const project = await tx.project.findUnique({
        where: { id: projectId },
      });

      if (!project) throw new Error("PROJECT_NOT_FOUND");

      const matches = await tx.collaborator.findMany({
        where: { artistName },
      });

      if (matches.length > 1) {
        throw new Error("AMBIGUOUS_COLLABORATOR");
      }

      let collaborator = matches[0];

      if (collaborator) {
        if (
          (legalName && collaborator.legalName && legalName !== collaborator.legalName) ||
          (email && collaborator.email && email.toLowerCase() !== collaborator.email.toLowerCase())
        ) {
          throw new Error("COLLABORATOR_DETAILS_CONFLICT");
        }

        collaborator = await tx.collaborator.update({
          where: { id: collaborator.id },
          data: {
            legalName: collaborator.legalName || legalName || null,
            email: collaborator.email || email || null,
          },
        });
      } else {
        collaborator = await tx.collaborator.create({
          data: {
            artistName,
            legalName: legalName || null,
            email: email || null,
          },
        });
      }

      const existing = await tx.projectCollaborator.findUnique({
        where: {
          projectId_collaboratorId: {
            projectId,
            collaboratorId: collaborator.id,
          },
        },
      });

      if (existing) throw new Error("ALREADY_IN_PROJECT");

      const membership = await tx.projectCollaborator.create({
        data: {
          projectId,
          collaboratorId: collaborator.id,
        },
      });

      return {
        id: membership.id,
        artistName: collaborator.artistName,
        legalName: collaborator.legalName,
        email: collaborator.email,
      };
    });

    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    if (error instanceof Error) {
      const messages: Record<string, string> = {
        PROJECT_NOT_FOUND: "Project not found.",
        ALREADY_IN_PROJECT: "This collaborator is already in the project.",
        AMBIGUOUS_COLLABORATOR: "Multiple global profiles have this artist name. Merge or resolve them first.",
        COLLABORATOR_DETAILS_CONFLICT: "The existing profile has conflicting legal name or email details.",
      };

      if (messages[error.message]) {
        return NextResponse.json(
          { error: messages[error.message] },
          { status: error.message === "PROJECT_NOT_FOUND" ? 404 : 409 }
        );
      }
    }

    console.error("Collaborator creation failed:", error);
    return NextResponse.json(
      { error: "Failed to add collaborator." },
      { status: 500 }
    );
  }
}
