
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

    if (!artistName) {
      return NextResponse.json(
        { error: "Artist name is required." },
        { status: 400 }
      );
    }

    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json(
        { error: "Please provide a valid email address." },
        { status: 400 }
      );
    }

    const existing = await prisma.collaborator.findFirst({
      where: {
        id,
        project: { name: "SLS" },
      },
    });

    if (!existing) {
      return NextResponse.json(
        { error: "Collaborator not found." },
        { status: 404 }
      );
    }

    const updated = await prisma.collaborator.update({
      where: { id },
      data: {
        artistName,
        legalName: legalName || null,
        email: email || null,
      },
    });

    return NextResponse.json(updated);
  } catch (error) {
    console.error("Collaborator update failed:", error);

    return NextResponse.json(
      { error: "Could not update collaborator. The artist name may already be in use." },
      { status: 409 }
    );
  }
}
