-- CreateEnum
CREATE TYPE "RolOrganizacion" AS ENUM ('PROPIETARIO', 'ADMINISTRADOR', 'MIEMBRO');

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "encabezadoInforme" JSONB;

-- CreateTable
CREATE TABLE "Organizacion" (
    "id" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "rut" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Organizacion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MiembroOrganizacion" (
    "organizacionId" TEXT NOT NULL,
    "usuarioId" TEXT NOT NULL,
    "rol" "RolOrganizacion" NOT NULL DEFAULT 'MIEMBRO',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MiembroOrganizacion_pkey" PRIMARY KEY ("organizacionId","usuarioId")
);

-- CreateTable
CREATE TABLE "MemoriaCalculo" (
    "id" TEXT NOT NULL,
    "usuarioId" TEXT NOT NULL,
    "organizacionId" TEXT,
    "proyectoId" TEXT,
    "proyectoRef" TEXT,
    "proyectoNombre" TEXT,
    "extension" TEXT NOT NULL,
    "herramienta" TEXT NOT NULL,
    "titulo" TEXT NOT NULL,
    "resumen" TEXT NOT NULL,
    "cumple" BOOLEAN,
    "normativa" TEXT[],
    "versionNormativa" TEXT NOT NULL,
    "versionPlataforma" TEXT NOT NULL,
    "datos" JSONB NOT NULL,
    "idLocal" TEXT,
    "calculadoAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "eliminadoAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MemoriaCalculo_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ListadoUsuario" (
    "usuarioId" TEXT NOT NULL,
    "clave" TEXT NOT NULL,
    "datos" JSONB NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ListadoUsuario_pkey" PRIMARY KEY ("usuarioId","clave")
);

-- CreateIndex
CREATE UNIQUE INDEX "Organizacion_rut_key" ON "Organizacion"("rut");

-- CreateIndex
CREATE INDEX "MiembroOrganizacion_usuarioId_idx" ON "MiembroOrganizacion"("usuarioId");

-- CreateIndex
CREATE INDEX "MemoriaCalculo_usuarioId_eliminadoAt_calculadoAt_idx" ON "MemoriaCalculo"("usuarioId", "eliminadoAt", "calculadoAt");

-- CreateIndex
CREATE INDEX "MemoriaCalculo_usuarioId_extension_idx" ON "MemoriaCalculo"("usuarioId", "extension");

-- CreateIndex
CREATE INDEX "MemoriaCalculo_proyectoId_idx" ON "MemoriaCalculo"("proyectoId");

-- CreateIndex
CREATE INDEX "MemoriaCalculo_organizacionId_idx" ON "MemoriaCalculo"("organizacionId");

-- CreateIndex
CREATE UNIQUE INDEX "MemoriaCalculo_usuarioId_idLocal_key" ON "MemoriaCalculo"("usuarioId", "idLocal");

-- AddForeignKey
ALTER TABLE "MiembroOrganizacion" ADD CONSTRAINT "MiembroOrganizacion_organizacionId_fkey" FOREIGN KEY ("organizacionId") REFERENCES "Organizacion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MiembroOrganizacion" ADD CONSTRAINT "MiembroOrganizacion_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MemoriaCalculo" ADD CONSTRAINT "MemoriaCalculo_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MemoriaCalculo" ADD CONSTRAINT "MemoriaCalculo_organizacionId_fkey" FOREIGN KEY ("organizacionId") REFERENCES "Organizacion"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MemoriaCalculo" ADD CONSTRAINT "MemoriaCalculo_proyectoId_fkey" FOREIGN KEY ("proyectoId") REFERENCES "Proyecto"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ListadoUsuario" ADD CONSTRAINT "ListadoUsuario_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
