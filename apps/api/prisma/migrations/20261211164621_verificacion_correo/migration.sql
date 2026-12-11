-- AlterTable
ALTER TABLE "User" ADD COLUMN     "emailVerificadoAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "VerificacionEmail" (
    "id" TEXT NOT NULL,
    "usuarioId" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "usedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "VerificacionEmail_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "VerificacionEmail_tokenHash_key" ON "VerificacionEmail"("tokenHash");

-- CreateIndex
CREATE INDEX "VerificacionEmail_usuarioId_idx" ON "VerificacionEmail"("usuarioId");

-- AddForeignKey
ALTER TABLE "VerificacionEmail" ADD CONSTRAINT "VerificacionEmail_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Las cuentas creadas antes de la verificación de correo se consideran verificadas.
UPDATE "User" SET "emailVerificadoAt" = "createdAt" WHERE "emailVerificadoAt" IS NULL;
