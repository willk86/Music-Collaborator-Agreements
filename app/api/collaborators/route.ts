
import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";

export async function POST(request: Request) {
  try {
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

    const project = await prisma.project.findFirst({
      where: { name: "SLS" },
    });

    if (!project) {
      return NextResponse.json(
        { error: "SLS project not found." },
        { status: 404 }
      );
    }

    const collaborator = await prisma.collaborator.create({
      data: {
        projectId: project.id,
        artistName,
        legalName: legalName || null,
        email: email || null,
      },
    });

    return NextResponse.json(collaborator, { status: 201 });
  } catch (error) {
    console.error("Collaborator creation failed:", error);

    return NextResponse.json(
      { error: "Failed to create collaborator. Artist names must be unique within SLS." },
      { status: 500 }
    );
  }
}
