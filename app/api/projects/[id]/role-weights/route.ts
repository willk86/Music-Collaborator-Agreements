import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";
import { getCurrentUserId } from "@/lib/auth";

const ROLES = ["lyrics", "production", "mixing", "mastering"] as const;

type RoleWeights = Record<(typeof ROLES)[number], number>;

function validateRoleWeights(value: unknown): value is RoleWeights {
  if (!value || typeof value!== "object" || Array.isArray(value)) {
    return false;
  }

  const weights = value as Record<string, unknown>;

  if (Object.keys(weights).length!== ROLES.length) {
    return false;
  }

  for (const role of ROLES) {
    const weight = weights[role];

    if (
      typeof weight!== "number" ||
    !Number.isInteger(weight) ||
      weight < 0 ||
      weight > 100
    ) {
      return false;
    }
  }

  return ROLES.reduce(
    (total, role) => total + (weights[role] as number),
    0
  ) === 100;
}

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

    if (!validateRoleWeights(body.roleWeights)) {
      return NextResponse.json(
        {
          error:
            "Role weights must contain lyrics, production, mixing, and mastering percentages totaling exactly 100.",
        },
        { status: 400 }
      );
    }

    const existingProject = await prisma.project.findFirst({
      where: { id, userId },
      select: { id: true, status: true },
    });

    if (!existingProject) {
      return NextResponse.json(
        { error: "Project not found." },
        { status: 404 }
      );
    }

    if (existingProject.status === "ARCHIVED") {
      return NextResponse.json(
        { error: "Archived projects cannot be modified." },
        { status: 409 }
      );
    }

    const project = await prisma.project.update({
      where: { id: existingProject.id },
      data: {
        roleWeightsJson: JSON.stringify(body.roleWeights),
      },
      select: {
        id: true,
        roleWeightsJson: true,
      },
    });

    return NextResponse.json({
      id: project.id,
      roleWeights: JSON.parse(project.roleWeightsJson),
    });
  } catch (error) {
    console.error("Failed to update project role weights:", error);

    return NextResponse.json(
      { error: "Failed to update project role weights." },
      { status: 500 }
    );
  }
}