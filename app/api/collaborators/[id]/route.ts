import { prisma } from "@/lib/prisma";
import { getCurrentUserId } from "@/lib/auth";
import { NextResponse } from "next/server";

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const userId = await getCurrentUserId();

    if (!userId) {
      return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
    }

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

    const membership = await prisma.projectCollaborator.findFirst({
      where: {
        id,
        projectId,
        project: { userId },
        collaborator: { userId },
      },
      include: {
        collaborator: true,
        project: { select: { status: true } },
      },
    });

    if (!membership) {
      return NextResponse.json(
        { error: "Collaborator not found in this project." },
        { status: 404 }
      );
    }

    if (membership.project.status === "ARCHIVED") {
      return NextResponse.json(
        { error: "Archived projects are read-only." },
        { status: 409 }
      );
    }

    const duplicateName = await prisma.collaborator.findFirst({
      where: {
        userId,
        artistName,
        NOT: { id: membership.collaboratorId },
      },
    });

    if (duplicateName) {
      return NextResponse.json(
        {
          error:
            "Another collaborator already uses this artist name. Resolve that identity before changing the name.",
        },
        { status: 409 }
      );
    }

    const updated = await prisma.collaborator.update({
      where: { id: membership.collaboratorId, userId },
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

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const userId = await getCurrentUserId();

    if (!userId) {
      return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
    }

    const { id } = await params;
    const { searchParams } = new URL(request.url);
    const projectId = searchParams.get("projectId");

    if (!projectId) {
      return NextResponse.json(
        { error: "Project ID is required." },
        { status: 400 }
      );
    }

    const membership = await prisma.projectCollaborator.findFirst({
      where: {
        id,
        projectId,
        project: { userId },
        collaborator: { userId },
      },
      include: {
        project: { select: { status: true } },
        signatures: {
          include: {
            agreementVersion: {
              include: {
                signatures: { select: { signedAt: true } },
              },
            },
          },
        },
      },
    });

    if (!membership) {
      return NextResponse.json(
        { error: "Collaborator not found in this project." },
        { status: 404 }
      );
    }

    if (membership.project.status === "ARCHIVED") {
      return NextResponse.json(
        { error: "Archived projects are read-only." },
        { status: 409 }
      );
    }

    const hasSignedAgreement = membership.signatures.some((signature) =>
      signature.agreementVersion.signatures.some(
        (agreementSignature) => agreementSignature.signedAt !== null
      )
    );

    if (hasSignedAgreement) {
      return NextResponse.json(
        {
          error:
            "This collaborator belongs to an agreement that has already been signed. Their project membership cannot be removed without affecting signed agreement history.",
        },
        { status: 409 }
      );
    }

    await prisma.$transaction(async (tx) => {
      await tx.agreementSignature.deleteMany({
        where: { projectCollaboratorId: id },
      });

      await tx.projectCollaborator.delete({
        where: { id },
      });
    });

    return NextResponse.json({
      success: true,
      message: "Collaborator removed from this project.",
    });
  } catch (error) {
    console.error("Collaborator removal failed:", error);
    return NextResponse.json(
      { error: "Could not remove collaborator from this project." },
      { status: 500 }
    );
  }
}
