-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Project" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "projectType" TEXT NOT NULL DEFAULT 'ALBUM',
    "plannedReleaseDate" DATETIME,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "roleWeightsJson" TEXT NOT NULL DEFAULT '{"lyrics":40,"production":30,"mixing":20,"mastering":10}',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);
INSERT INTO "new_Project" ("createdAt", "id", "name", "plannedReleaseDate", "projectType", "status", "updatedAt") SELECT "createdAt", "id", "name", "plannedReleaseDate", "projectType", "status", "updatedAt" FROM "Project";
DROP TABLE "Project";
ALTER TABLE "new_Project" RENAME TO "Project";
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
