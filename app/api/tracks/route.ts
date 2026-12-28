import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";

export async function POST(request: Request) {
  try {
    const body = await request.json();

    const projectId =
      typeof body.projectId === "string" ? body.projectId.trim() : "";

    const title =
      typeof body.title === "string" ? body.title.trim() : "";

    const artistDisplayName =
      typeof body.artistDisplayName === "string"
        ? body.artistDisplayName.trim()
        : title;

    if (!projectId || !title || !artistDisplayName) {
      return NextResponse.json(
        { error: "Project, track title, and artist display name are required." },
        { status: 400 }
      );
    }

    const project = await prisma.project.findUnique({
        where: { id: projectId },
        select: { id: true, status: true },
    });

    if (!project) {
      return NextResponse.json(
        { error: "Project not found." },
        { status: 404 }
      );
    }

    if (project.status === "ARCHIVED") {
        return NextResponse.json(
            { error: "Archived projects cannot be modified." },
            { status: 409 },
        );
    }

    const existingTrack = await prisma.track.findUnique({
      where: {
        projectId_title: {
          projectId,
          title,
        },
      },
    });

    if (existingTrack) {
      return NextResponse.json(
        { error: "A track with this title already exists in this project." },
        { status: 409 }
      );
    }

    const lastTrack = await prisma.track.findFirst({
      where: { projectId },
      orderBy: { sortOrder: "desc" },
      select: { sortOrder: true },
    });

    const track = await prisma.track.create({
      data: {
        projectId,
        title,
        artistDisplayName,
        sortOrder: (lastTrack?.sortOrder ?? -1) + 1,
      },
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

    return NextResponse.json(
      {
        ...track,
        contributions: [],
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("Track creation failed:", error);

    return NextResponse.json(
      { error: "Failed to create track." },
      { status: 500 }
    );
  }
}