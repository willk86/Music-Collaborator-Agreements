import { prisma } from "@/lib/prisma";
import { getCurrentUserId } from "@/lib/auth";
import { NextResponse } from "next/server";

const PROJECT_TYPES = ["ALBUM", "EP", "SINGLE", "OTHER"];

const DEFAULT_ROLE_WEIGHTS = {
  lyrics: 40,
  production: 30,
  mixing: 20,
  mastering: 10,
};

function formatProject(project: any) {
  const { roleWeightsJson, ...projectData } = project;

  return {
    ...projectData,
    roleWeights: JSON.parse(roleWeightsJson),
    collaborators: project.collaborators?.map((membership: any) => ({
      id: membership.id,
      artistName: membership.collaborator.artistName,
      legalName: membership.collaborator.legalName,
      email: membership.collaborator.email,
    })),
    tracks: project.tracks?.map((track: any) => ({
      ...track,
      contributions: track.contributions.map((contribution: any) => ({
        id: contribution.id,
        collaboratorId: contribution.projectCollaboratorId,
        role: contribution.role,
        collaborator: {
          artistName: contribution.projectCollaborator.collaborator.artistName,
        },
      })),
    })),
  };
}

export async function GET() {
  try {
    const userId = await getCurrentUserId();

    if (!userId) {
      return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
    }

    const projects = await prisma.project.findMany({
      where: { userId },
      include: {
        collaborators: {
          include: {
            collaborator: true,
          },
        },
        tracks: {
          orderBy: { sortOrder: "asc" },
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
        },
      },
      orderBy: { createdAt: "desc" },
    });

    return NextResponse.json(projects.map(formatProject));
  } catch (error) {
    console.error("Failed to fetch projects:", error);

    return NextResponse.json(
      { error: "Failed to fetch projects" },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const userId = await getCurrentUserId();

    if (!userId) {
      return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
    }

    const body = await request.json();

    const name =
      typeof body.name === "string" ? body.name.trim() : "";

    const projectType =
      typeof body.projectType === "string"
        ? body.projectType.toUpperCase()
        : "";

    if (!name) {
      return NextResponse.json(
        { error: "Project name is required." },
        { status: 400 }
      );
    }

    if (!PROJECT_TYPES.includes(projectType)) {
      return NextResponse.json(
        { error: "Invalid project type." },
        { status: 400 }
      );
    }

    const plannedReleaseDate = body.plannedReleaseDate
      ? new Date(body.plannedReleaseDate)
      : null;

    if (
      plannedReleaseDate &&
      Number.isNaN(plannedReleaseDate.getTime())
    ) {
      return NextResponse.json(
        { error: "Invalid release date." },
        { status: 400 }
      );
    }

    const project = await prisma.project.create({
      data: {
        userId,
        name,
        projectType,
        plannedReleaseDate,
        roleWeightsJson: JSON.stringify(DEFAULT_ROLE_WEIGHTS),
      },
    });

    return NextResponse.json(formatProject(project), { status: 201 });
  } catch (error) {
    console.error("Project creation failed:", error);

    return NextResponse.json(
      { error: "Failed to create project." },
      { status: 500 }
    );
  }
}
