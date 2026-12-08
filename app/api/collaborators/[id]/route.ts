
import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await request.json();

    const artistName =
      typeof body.artistName === "string" ? body.artistName.trim() : "";

    const legalName =
      typeof body.legalName === "string" ? body.legalName.trim() : "";

    const email =
      typeof body.email === "string" ? body.email.trim() : "";

    const projectId =
      typeof body.projectId === "string" ? body.projectId : "";

    if (!artistName) {
      return NextResponse.json(
        { error: "Artist name is required." },
        { status: 400 }
      );
    }

    if (!projectId) {
      return NextResponse.json(
        { error: "Project ID is required." },
        { status: 400 }
      );
    }

    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json(
        { error: "Please provide a valid email address." },
        { status: 400 }
      );
    }

    const membership = await prisma.projectCollaborator.findFirst({
      where: {
        id,
        projectId,
      },
      include: {
        collaborator: true,
      },
    });

    if (!membership) {
      return NextResponse.json(
        { error: "Collaborator not found in this project." },
        { status: 404 }
      );
    }

    const duplicateName = await prisma.collaborator.findFirst({
      where: {
        artistName,
        NOT: { id: membership.collaboratorId },
      },
    });

    if (duplicateName) {
      return NextResponse.json(
        {
          error:
            "Another global collaborator already uses this artist name. Resolve that identity before changing the name.",
        },
        { status: 409 }
      );
    }

    const updated = await prisma.collaborator.update({
      where: {
        id: membership.collaboratorId,
      },
      data: {
        artistName,
        legalName: legalName || null,
        email: email || null,
      },
    });

    return NextResponse.json({
      id: membership.id,
      artistName: updated.artistName,
      legalName: updated.legalName,
      email: updated.email,
    });
  } catch (error) {
    console.error("Collaborator update failed:", error);

    return NextResponse.json(
      { error: "Could not update collaborator." },
      { status: 500 }
    );
  }
}
