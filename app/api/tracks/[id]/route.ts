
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
      include: { project: true },
    });

    if (!track) {
      return NextResponse.json(
        { error: "Track not found." },
        { status: 404 }
      );
    }

    const collaborators = await prisma.collaborator.findMany({
      where: { projectId: track.projectId },
      select: { id: true },
    });

    const validCollaboratorIds = new Set(
      collaborators.map((collaborator) => collaborator.id)
    );

    if (
      contributions.some(
        (contribution: { collaboratorId: string }) =>
          !validCollaboratorIds.has(contribution.collaboratorId)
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

      await tx.contribution.createMany({
        data: contributions.map(
          (contribution: {
            collaboratorId: string;
            role: string;
          }) => ({
            trackId: id,
            collaboratorId: contribution.collaboratorId,
            role: contribution.role,
          })
        ),
      });

      return tx.track.findUnique({
        where: { id },
        include: {
          contributions: {
            include: { collaborator: true },
          },
        },
      });
    });

    return NextResponse.json(updatedTrack);
  } catch (error) {
    console.error("Track update failed:", error);

    return NextResponse.json(
      { error: "Failed to update track." },
      { status: 500 }
    );
  }
}
