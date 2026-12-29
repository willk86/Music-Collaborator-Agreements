import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  const user = await prisma.user.findFirst({
    orderBy: { createdAt: "asc" },
  });

  if (!user) {
    throw new Error("Create an account before running the seed.");
  }

  const existing = await prisma.project.findFirst({
    where: { name: "SLS", userId: user.id },
  });

  if (existing) {
    console.log("SLS already exists. Seed skipped.");
    return;
  }

  const project = await prisma.project.create({
    data: {
      userId: user.id,
      name: "SLS",
      plannedReleaseDate: new Date("2026-11-20T00:00:00.000Z"),
      status: "DRAFT",
    },
  });

  const names = [
    "Yung Shugo",
    "STXPHNE",
    "Lino_Killa Beat",
    "AxL",
  ];

  const collaboratorMap: Record<string, string> = {};

  for (const name of names) {
    let collaborator = await prisma.collaborator.findFirst({
      where: { artistName: name, userId: user.id },
    });

    if (!collaborator) {
      collaborator = await prisma.collaborator.create({
        data: {
          userId: user.id,
          artistName: name,
        },
      });
    }

    const membership = await prisma.projectCollaborator.create({
      data: {
        projectId: project.id,
        collaboratorId: collaborator.id,
      },
    });

    collaboratorMap[name] = membership.id;
  }

  const tracks = [
    {
      title: "golddigger",
      artist: "STXPHNE",
      roles: {
        lyrics: ["STXPHNE"],
        production: ["Lino_Killa Beat"],
        mixing: ["STXPHNE", "Yung Shugo"],
        mastering: ["Yung Shugo"],
      },
    },
    {
      title: "school kidd",
      artist: "STXPHNE",
      roles: {
        lyrics: ["STXPHNE"],
        production: ["Yung Shugo"],
        mixing: ["Yung Shugo"],
        mastering: ["Yung Shugo"],
      },
    },
    {
      title: "still dgaf",
      artist: "AxL & STXPHNE",
      roles: {
        lyrics: ["AxL", "STXPHNE"],
        production: ["Yung Shugo", "Lino_Killa Beat"],
        mixing: ["Yung Shugo"],
        mastering: ["Yung Shugo"],
      },
    },
    {
      title: "apple pay",
      artist: "STXPHNE",
      roles: {
        lyrics: ["STXPHNE"],
        production: ["Yung Shugo"],
        mixing: ["STXPHNE", "Yung Shugo"],
        mastering: ["Yung Shugo"],
      },
    },
    {
      title: "rstfr!",
      artist: "STXPHNE",
      roles: {
        lyrics: ["STXPHNE"],
        production: ["Yung Shugo"],
        mixing: ["STXPHNE", "Yung Shugo"],
        mastering: ["Yung Shugo"],
      },
    },
  ];

  for (const [index, trackData] of tracks.entries()) {
    const track = await prisma.track.create({
      data: {
        projectId: project.id,
        title: trackData.title,
        artistDisplayName: trackData.artist,
        sortOrder: index + 1,
      },
    });

    for (const [role, members] of Object.entries(trackData.roles)) {
      for (const member of members) {
        await prisma.contribution.create({
          data: {
            trackId: track.id,
            projectCollaboratorId: collaboratorMap[member],
            role,
          },
        });
      }
    }
  }

  console.log("SLS project, collaborators, tracks and contributions seeded.");
}

main()
 .catch((error) => {
    console.error(error);
    process.exit(1);
  })
 .finally(async () => {
    await prisma.$disconnect();
  });