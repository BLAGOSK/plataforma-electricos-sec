-- CreateTable
CREATE TABLE "InvitacionOrganizacion" (
    "id" TEXT NOT NULL,
    "organizacionId" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "rol" "RolOrganizacion" NOT NULL DEFAULT 'MIEMBRO',
    "invitadoPorId" TEXT,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "InvitacionOrganizacion_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "InvitacionOrganizacion_email_idx" ON "InvitacionOrganizacion"("email");

-- CreateIndex
CREATE UNIQUE INDEX "InvitacionOrganizacion_organizacionId_email_key" ON "InvitacionOrganizacion"("organizacionId", "email");

-- AddForeignKey
ALTER TABLE "InvitacionOrganizacion" ADD CONSTRAINT "InvitacionOrganizacion_organizacionId_fkey" FOREIGN KEY ("organizacionId") REFERENCES "Organizacion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InvitacionOrganizacion" ADD CONSTRAINT "InvitacionOrganizacion_invitadoPorId_fkey" FOREIGN KEY ("invitadoPorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
