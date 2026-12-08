-- CreateTable
CREATE TABLE "SignedAgreementPdf" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "signatureId" TEXT NOT NULL,
    "fileName" TEXT NOT NULL,
    "storagePath" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "SignedAgreementPdf_signatureId_fkey" FOREIGN KEY ("signatureId") REFERENCES "AgreementSignature" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "SignedAgreementPdf_signatureId_key" ON "SignedAgreementPdf"("signatureId");
