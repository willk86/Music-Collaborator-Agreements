/*
  Warnings:

  - Made the column `userId` on table `Collaborator` required. This step will fail if there are existing NULL values in that column.
  - Made the column `userId` on table `Project` required. This step will fail if there are existing NULL values in that column.

*/
-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Collaborator" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "artistName" TEXT NOT NULL,
    "legalName" TEXT,
    "email" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Collaborator_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_Collaborator" ("artistName", "createdAt", "email", "id", "legalName", "userId") SELECT "artistName", "createdAt", "email", "id", "legalName", "userId" FROM "Collaborator";
DROP TABLE "Collaborator";
ALTER TABLE "new_Collaborator" RENAME TO "Collaborator";
CREATE INDEX "Collaborator_userId_artistName_idx" ON "Collaborator"("userId", "artistName");
CREATE TABLE "new_Project" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "projectType" TEXT NOT NULL DEFAULT 'ALBUM',
    "plannedReleaseDate" DATETIME,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "roleWeightsJson" TEXT NOT NULL DEFAULT '{"lyrics":40,"production":30,"mixing":20,"mastering":10}',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Project_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_Project" ("createdAt", "id", "name", "plannedReleaseDate", "projectType", "roleWeightsJson", "status", "updatedAt", "userId") SELECT "createdAt", "id", "name", "plannedReleaseDate", "projectType", "roleWeightsJson", "status", "updatedAt", "userId" FROM "Project";
DROP TABLE "Project";
ALTER TABLE "new_Project" RENAME TO "Project";
CREATE INDEX "Project_userId_idx" ON "Project"("userId");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
