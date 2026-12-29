import { getCurrentUserId } from "@/lib/auth";
import {
  createHash,
  randomBytes,
} from "node:crypto";
import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";

const ROLE_WEIGHTS: Record<string, number> = {
  lyrics: 40,
  production: 30,
  mixing: 20,
  mastering: 10,
};

const ROLES = ["lyrics", "production", "mixing", "mastering"] as const;

type RoleWeights = Record<(typeof ROLES)[number], number>;

const SIGNING_LINK_EXPIRY_DAYS = 7;

function parseRoleWeights(json: string): RoleWeights {
  const weights = JSON.parse(json);

  if (
   !weights ||
    typeof weights!== "object" ||
    ROLES.some(
      (role) =>
        typeof weights[role]!== "number" ||
       !Number.isInteger(weights[role]) ||
        weights[role] < 0 ||
        weights[role] > 100
    ) ||
    ROLES.reduce((total, role) => total + weights[role], 0)!== 100
  ) {
    throw new Error("Project role weights must be valid percentages totaling 100.");
  }

  return {
    lyrics: weights.lyrics,
    production: weights.production,
    mixing: weights.mixing,
    mastering: weights.mastering,
  };
}

function calculateTrackSplits(
  contributions: any[],
  roleWeights: RoleWeights
) {
  const totals: Record<string, number> = {};

  for (const role of ROLES) {
    const members = contributions.filter(
      (contribution) => contribution.role === role
    );

    if (members.length === 0) continue;

    const share = roleWeights[role] / members.length;

    for (const member of members) {
      const membershipId = member.projectCollaboratorId;
      totals[membershipId] = (totals[membershipId] || 0) + share;
    }
  }

  return totals;
}

export async function GET(request: Request) {
  try {
    const userId = await getCurrentUserId();

    if (!userId) {
      return NextResponse.json(
        { error: "Unauthorized." },
        { status: 401 }
      );
    }

    const { searchParams } = new URL(request.url);
    const projectId = searchParams.get("projectId");

    if (!projectId) {
      return NextResponse.json(
        { error: "Project ID is required." },
        { status: 400 }
      );
    }

    const project = await prisma.project.findFirst({
      where: { id: projectId, userId },
      select: { id: true },
    });

    if (!project) {
      return NextResponse.json(
        { error: "Project not found." },
        { status: 404 }
      );
    }

    const agreements = await prisma.agreementVersion.findMany({
      where: { projectId },
      include: {
        signatures: {
          orderBy: { createdAt: "asc" },
          include: {
            signedPdf: {
              select: {
                fileName: true,
                createdAt: true,
              },
            },
          },
        },
      },
      orderBy: { version: "desc" },
    });

    return NextResponse.json(agreements);
  } catch (error) {
    console.error("Failed to fetch agreements:", error);

    return NextResponse.json(
      { error: "Failed to fetch agreements." },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const userId = await getCurrentUserId();

    if (!userId) {
      return NextResponse.json(
        { error: "Unauthorized." },
        { status: 401 }
      );
    }

    const body = await request.json();

    const projectId =
      typeof body.projectId === "string"? body.projectId.trim() : "";

    if (!projectId) {
      return NextResponse.json(
        { error: "Project ID is required." },
        { status: 400 }
      );
    }

    const baseUrl = new URL(request.url).origin;

    const agreementResult = await prisma.$transaction(async (tx) => {
      const project = await tx.project.findFirst({
        where: { id: projectId, userId },
        include: {
          collaborators: {
            include: {
              collaborator: true,
            },
            orderBy: { createdAt: "asc" },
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
      });

      if (!project) {
        throw new Error("PROJECT_NOT_FOUND");
      }

      const projectMembershipIds = new Set(
        project.collaborators.map((membership) => membership.id)
      );

      const roleWeights = parseRoleWeights(project.roleWeightsJson);

      const tracks = project.tracks.map((track) => {
        for (const contribution of track.contributions) {
          if (
          !projectMembershipIds.has(
              contribution.projectCollaboratorId
            )
          ) {
            throw new Error("INVALID_TRACK_CONTRIBUTION");
          }
        }

        const splits = calculateTrackSplits(track.contributions, roleWeights);

        const totalAllocation = Object.values(splits).reduce(
          (total, share) => total + share,
          0
        );

        const missingRoles = ROLES.filter(
          (role) =>
          !track.contributions.some(
              (contribution) => contribution.role === role
            )
        );

        if (Math.abs(totalAllocation - 100) >= 0.01) {
          throw new Error(
            `INCOMPLETE_TRACK:${track.title}:${totalAllocation}`
          );
        }

        return {
          id: track.id,
          title: track.title,
          artistDisplayName: track.artistDisplayName,
          contributions: track.contributions.map((contribution) => ({
            id: contribution.id,
            collaboratorId: contribution.projectCollaboratorId,
            artistName:
              contribution.projectCollaborator.collaborator.artistName,
            legalName:
              contribution.projectCollaborator.collaborator.legalName,
            role: contribution.role,
          })),
          splits: Object.entries(splits).map(
            ([membershipId, percentage]) => {
              const membership = project.collaborators.find(
                (item) => item.id === membershipId
              );

              return {
                projectCollaboratorId: membershipId,
                artistName: membership?.collaborator.artistName,
                legalName: membership?.collaborator.legalName,
                percentage: Number(percentage.toFixed(4)),
              };
            }
          ),
          totalAllocation: Number(totalAllocation.toFixed(4)),
          missingRoles,
        };
      });

      const collaborators = project.collaborators.map((membership) => ({
        projectCollaboratorId: membership.id,
        collaboratorId: membership.collaboratorId,
        artistName: membership.collaborator.artistName,
        legalName: membership.collaborator.legalName,
        email: membership.collaborator.email,
      }));

      const snapshot = {
        project: {
          id: project.id,
          name: project.name,
          projectType: project.projectType,
          plannedReleaseDate:
            project.plannedReleaseDate?.toISOString()?? null,
        },
        collaborators,
        tracks,
        revenueCalculation: {
          method: "ROLE_WEIGHTED",
          roleWeights,
          description:
            "Each role's weight is divided equally among the collaborators credited for that role on each track.",
        },
        generatedAt: new Date().toISOString(),
      };

      const snapshotJson = JSON.stringify(snapshot);

      const contentHash = createHash("sha256")
      .update(snapshotJson)
      .digest("hex");

      const previousVersion = await tx.agreementVersion.findFirst({
        where: { projectId },
        orderBy: { version: "desc" },
        select: { version: true },
      });

      const nextVersion = (previousVersion?.version?? 0) + 1;

      const expiresAt = new Date(
        Date.now() +
          SIGNING_LINK_EXPIRY_DAYS * 24 * 60 * 60 * 1000
      );

      const signingLinks: {
        projectCollaboratorId: string;
        artistName: string;
        email: string | null;
        url: string;
      }[] = [];

      const createdAgreement = await tx.agreementVersion.create({
        data: {
          projectId,
          version: nextVersion,
          status: "DRAFT",
          snapshotJson,
          contentHash,
          signatures: {
            create: project.collaborators.map((membership) => {
              const token = randomBytes(32).toString("hex");

              const tokenHash = createHash("sha256")
              .update(token)
              .digest("hex");

              signingLinks.push({
                projectCollaboratorId: membership.id,
                artistName: membership.collaborator.artistName,
                email: membership.collaborator.email,
                url: `${baseUrl}/sign/${token}`,
              });

              return {
                signerName:
                  membership.collaborator.legalName?.trim() ||
                  membership.collaborator.artistName,
                signerEmail: membership.collaborator.email,
                projectCollaborator: {
                  connect: { id: membership.id },
                },
                signingLink: {
                  create: {
                    tokenHash,
                    expiresAt,
                  },
                },
              };
            }),
          },
          },
  include: {
    signatures: {
      orderBy: { createdAt: "asc" },
      include: {
        signedPdf: {
          select: {
            fileName: true,
            createdAt: true,
          },
        },
      },
    },
  },
      });

      await tx.auditEvent.create({
        data: {
          projectId,
          agreementVersionId: createdAgreement.id,
          actorName: "System",
          action: "AGREEMENT_DRAFT_CREATED",
          detailsJson: JSON.stringify({
            version: nextVersion,
            contentHash,
            signingLinksGenerated: signingLinks.length,
            signingLinkExpiryDays: SIGNING_LINK_EXPIRY_DAYS,
          }),
        },
      });

      return {
        agreement: createdAgreement,
        signingLinks,
      };
    });

    return NextResponse.json(
      {
      ...agreementResult.agreement,
        signingLinks: agreementResult.signingLinks,
      },
      { status: 201 }
    );
  } catch (error) {
    const message =
      error instanceof Error? error.message : "Unknown error";

    if (message === "PROJECT_NOT_FOUND") {
      return NextResponse.json(
        { error: "Project not found." },
        { status: 404 }
      );
    }

    if (message === "PROJECT_ARCHIVED") {
      return NextResponse.json(
        { error: "Archived projects cannot receive new agreements." },
        { status: 409 },
      );
    }

    if (message === "PROJECT_HAS_NO_TRACKS") {
      return NextResponse.json(
        {
          error: "Add at least one track before creating an agreement.",
        },
        { status: 400 }
      );
    }

    if (message === "PROJECT_HAS_NO_COLLABORATORS") {
      return NextResponse.json(
        {
          error: "Add collaborators before creating an agreement.",
        },
        { status: 400 }
      );
    }

    if (message.startsWith("INCOMPLETE_TRACK:")) {
      const [, trackTitle, total] = message.split(":");

      return NextResponse.json(
        {
          error: `Track "${trackTitle}" has an incomplete allocation (${Number(
            total
          ).toFixed(2)}%). Every track must total 100%.`,
        },
        { status: 400 }
      );
    }

    if (message === "INVALID_TRACK_CONTRIBUTION") {
      return NextResponse.json(
        {
          error:
            "A track contains an invalid collaborator contribution.",
        },
        { status: 400 }
      );
    }

    console.error("Agreement creation failed:", error);

    return NextResponse.json(
      { error: "Failed to create agreement." },
      { status: 500 }
    );
  }
}