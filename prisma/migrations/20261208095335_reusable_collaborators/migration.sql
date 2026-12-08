
-- Create the new project membership table.
CREATE TABLE "ProjectCollaborator" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "projectId" TEXT NOT NULL,
    "collaboratorId" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ProjectCollaborator_projectId_fkey"
      FOREIGN KEY ("projectId") REFERENCES "Project" ("id")
      ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "ProjectCollaborator_collaboratorId_fkey"
      FOREIGN KEY ("collaboratorId") REFERENCES "Collaborator" ("id")
      ON DELETE CASCADE ON UPDATE CASCADE
);

-- Preserve every existing collaborator's project membership.
INSERT INTO "ProjectCollaborator" ("id", "projectId", "collaboratorId", "createdAt")
SELECT
    'pc_' || "id",
    "projectId",
    "id",
    "createdAt"
FROM "Collaborator";

-- Rebuild AgreementSignature while preserving its existing records.
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;

CREATE TABLE "new_AgreementSignature" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "agreementVersionId" TEXT NOT NULL,
    "projectCollaboratorId" TEXT NOT NULL,
    "signerName" TEXT NOT NULL,
    "signerEmail" TEXT,
    "signatureData" TEXT,
    "signedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AgreementSignature_agreementVersionId_fkey"
      FOREIGN KEY ("agreementVersionId") REFERENCES "AgreementVersion" ("id")
      ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "AgreementSignature_projectCollaboratorId_fkey"
      FOREIGN KEY ("projectCollaboratorId") REFERENCES "ProjectCollaborator" ("id")
      ON DELETE RESTRICT ON UPDATE CASCADE
);

INSERT INTO "new_AgreementSignature" (
    "id",
    "agreementVersionId",
    "projectCollaboratorId",
    "signerName",
    "signerEmail",
    "signatureData",
    "signedAt",
    "createdAt"
)
SELECT
    s."id",
    s."agreementVersionId",
    'pc_' || c."id",
    s."signerName",
    s."signerEmail",
    s."signatureData",
    s."signedAt",
    s."createdAt"
FROM "AgreementSignature" s
JOIN "Collaborator" c ON c."id" = s."collaboratorId";

DROP TABLE "AgreementSignature";
ALTER TABLE "new_AgreementSignature" RENAME TO "AgreementSignature";

-- Rebuild Collaborator without the old projectId field.
CREATE TABLE "new_Collaborator" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "artistName" TEXT NOT NULL,
    "legalName" TEXT,
    "email" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

INSERT INTO "new_Collaborator" (
    "id", "artistName", "legalName", "email", "createdAt"
)
SELECT
    "id", "artistName", "legalName", "email", "createdAt"
FROM "Collaborator";

DROP TABLE "Collaborator";
ALTER TABLE "new_Collaborator" RENAME TO "Collaborator";

-- Rebuild Contribution while preserving its existing records.
CREATE TABLE "new_Contribution" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "trackId" TEXT NOT NULL,
    "projectCollaboratorId" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    CONSTRAINT "Contribution_trackId_fkey"
      FOREIGN KEY ("trackId") REFERENCES "Track" ("id")
      ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Contribution_projectCollaboratorId_fkey"
      FOREIGN KEY ("projectCollaboratorId") REFERENCES "ProjectCollaborator" ("id")
      ON DELETE CASCADE ON UPDATE CASCADE
);

INSERT INTO "new_Contribution" (
    "id", "trackId", "projectCollaboratorId", "role"
)
SELECT
    co."id",
    co."trackId",
    'pc_' || c."id",
    co."role"
FROM "Contribution" co
JOIN "Collaborator" c ON c."id" = co."collaboratorId";

DROP TABLE "Contribution";
ALTER TABLE "new_Contribution" RENAME TO "Contribution";

CREATE UNIQUE INDEX "Contribution_trackId_projectCollaboratorId_role_key"
ON "Contribution"("trackId", "projectCollaboratorId", "role");

CREATE INDEX "ProjectCollaborator_collaboratorId_idx"
ON "ProjectCollaborator"("collaboratorId");

CREATE UNIQUE INDEX "ProjectCollaborator_projectId_collaboratorId_key"
ON "ProjectCollaborator"("projectId", "collaboratorId");

PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
