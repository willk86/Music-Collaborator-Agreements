
import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";

const VALID_ROLES = ["lyrics", "production", "mixing", "mastering"];

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await request.json();

    const { artistDisplayName, contributions } = body;

    if (
      typeof artistDisplayName !== "string" ||
      !artistDisplayName.trim() ||
      !Array.isArray(contributions)
    ) {
      return NextResponse.json(
        { error: "Invalid track data." },
        { status: 400 }
      );
    }

    for (const contribution of contributions) {
      if (
        typeof contribution.collaboratorId !== "string" ||
        !VALID_ROLES.includes(contribution.role)
      ) {
        return NextResponse.json(
          { error: "Invalid contribution data." },
          { status: 400 }
        );
      }
    }

    const track = await prisma.track.findUnique({
      where: { id },
    });

    if (!track) {
      return NextResponse.json(
        { error: "Track not found." },
        { status: 404 }
      );
    }

    const project = await prisma.project.findUnique({
  where: { id: track.projectId },
  select: { status: true },
});

if (!project) {
  return NextResponse.json(
    { error: "Project not found." },
    { status: 404 },
  );
}

if (project.status === "ARCHIVED") {
  return NextResponse.json(
    { error: "Archived projects cannot be modified." },
    { status: 409 },
  );
}

    const memberships = await prisma.projectCollaborator.findMany({
      where: {
        projectId: track.projectId,
        id: {
          in: contributions.map(
            (contribution: { collaboratorId: string }) =>
              contribution.collaboratorId
          ),
        },
      },
      select: { id: true },
    });

    const validMembershipIds = new Set(
      memberships.map((membership) => membership.id)
    );

    if (
      contributions.some(
        (contribution: { collaboratorId: string }) =>
          !validMembershipIds.has(contribution.collaboratorId)
      )
    ) {
      return NextResponse.json(
        { error: "A collaborator does not belong to this project." },
        { status: 400 }
      );
    }

    const uniqueContributions = new Set(
      contributions.map(
        (contribution: { collaboratorId: string; role: string }) =>
          `${contribution.collaboratorId}:${contribution.role}`
      )
    );

    if (uniqueContributions.size !== contributions.length) {
      return NextResponse.json(
        { error: "Duplicate contributions are not allowed." },
        { status: 400 }
      );
    }

    const updatedTrack = await prisma.$transaction(async (tx) => {
      await tx.contribution.deleteMany({
        where: { trackId: id },
      });

      await tx.track.update({
        where: { id },
        data: {
          artistDisplayName: artistDisplayName.trim(),
        },
      });

      if (contributions.length > 0) {
        await tx.contribution.createMany({
          data: contributions.map(
            (contribution: {
              collaboratorId: string;
              role: string;
            }) => ({
              trackId: id,
              projectCollaboratorId: contribution.collaboratorId,
              role: contribution.role,
            })
          ),
        });
      }

      return tx.track.findUnique({
        where: { id },
        include: {
          contributions: {
            include: {
              projectCollaborator: {
                include: {
                  collaborator: true,
                },
              },
            },
          },
        },
      });
    });

    if (!updatedTrack) {
      return NextResponse.json(
        { error: "Updated track could not be retrieved." },
        { status: 500 }
      );
    }

    const formattedTrack = {
      ...updatedTrack,
      contributions: updatedTrack.contributions.map((contribution) => ({
        id: contribution.id,
        collaboratorId: contribution.projectCollaboratorId,
        role: contribution.role,
        collaborator: {
          artistName:
            contribution.projectCollaborator.collaborator.artistName,
        },
      })),
    };

    return NextResponse.json(formattedTrack);
  } catch (error) {
    console.error("Track update failed:", error);

    return NextResponse.json(
      { error: "Failed to update track." },
      { status: 500 }
    );
  }
}
