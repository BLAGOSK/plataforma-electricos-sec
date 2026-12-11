-- AlterTable
ALTER TABLE "Proyecto" ADD COLUMN     "organizacionId" TEXT;

-- CreateIndex
CREATE INDEX "Proyecto_organizacionId_idx" ON "Proyecto"("organizacionId");

-- AddForeignKey
ALTER TABLE "Proyecto" ADD CONSTRAINT "Proyecto_organizacionId_fkey" FOREIGN KEY ("organizacionId") REFERENCES "Organizacion"("id") ON DELETE SET NULL ON UPDATE CASCADE;

