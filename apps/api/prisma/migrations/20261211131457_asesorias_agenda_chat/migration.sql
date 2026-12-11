-- CreateEnum
CREATE TYPE "Modalidad" AS ENUM ('VIDEOLLAMADA', 'PRESENCIAL');

-- CreateEnum
CREATE TYPE "EstadoSolicitudAsesoria" AS ENUM ('ENVIADA', 'ACEPTADA', 'RECHAZADA');

-- CreateEnum
CREATE TYPE "EstadoReunion" AS ENUM ('AGENDADA', 'FINALIZADA', 'CANCELADA');

-- CreateTable
CREATE TABLE "Asesor" (
    "id" TEXT NOT NULL,
    "usuarioId" TEXT,
    "nombre" TEXT NOT NULL,
    "titulo" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "bio" TEXT NOT NULL,
    "especialidades" TEXT[],
    "tiposTE" TEXT[],
    "aniosExperiencia" INTEGER NOT NULL,
    "region" TEXT NOT NULL,
    "comuna" TEXT NOT NULL,
    "modalidades" "Modalidad"[],
    "tarifaHora" INTEGER NOT NULL,
    "horario" JSONB NOT NULL,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Asesor_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Resena" (
    "id" TEXT NOT NULL,
    "asesorId" TEXT NOT NULL,
    "usuarioId" TEXT,
    "autorNombre" TEXT NOT NULL,
    "reunionId" TEXT,
    "calificacion" INTEGER NOT NULL,
    "comentario" TEXT NOT NULL,
    "aspectos" TEXT[],
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Resena_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SolicitudAsesoria" (
    "id" TEXT NOT NULL,
    "usuarioId" TEXT NOT NULL,
    "asesorId" TEXT NOT NULL,
    "proyectoId" TEXT,
    "asunto" TEXT NOT NULL,
    "descripcion" TEXT NOT NULL,
    "modalidadPreferida" "Modalidad" NOT NULL,
    "estado" "EstadoSolicitudAsesoria" NOT NULL DEFAULT 'ENVIADA',
    "conversacionId" TEXT NOT NULL,
    "mensajeId" TEXT,
    "respondidaAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SolicitudAsesoria_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Reunion" (
    "id" TEXT NOT NULL,
    "usuarioId" TEXT NOT NULL,
    "asesorId" TEXT NOT NULL,
    "proyectoId" TEXT,
    "tema" TEXT NOT NULL,
    "fechaInicio" TIMESTAMP(3) NOT NULL,
    "duracionMin" INTEGER NOT NULL,
    "modalidad" "Modalidad" NOT NULL,
    "direccion" TEXT,
    "estado" "EstadoReunion" NOT NULL DEFAULT 'AGENDADA',
    "canceladaPorAsesor" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Reunion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Conversacion" (
    "id" TEXT NOT NULL,
    "usuarioId" TEXT NOT NULL,
    "asesorId" TEXT NOT NULL,
    "proyectoId" TEXT,
    "asunto" TEXT NOT NULL,
    "noLeidosUsuario" INTEGER NOT NULL DEFAULT 0,
    "noLeidosAsesor" INTEGER NOT NULL DEFAULT 0,
    "actualizadaAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Conversacion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Mensaje" (
    "id" TEXT NOT NULL,
    "conversacionId" TEXT NOT NULL,
    "autorId" TEXT,
    "deAsesor" BOOLEAN NOT NULL,
    "texto" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Mensaje_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AdjuntoMensaje" (
    "id" TEXT NOT NULL,
    "mensajeId" TEXT NOT NULL,
    "objectKey" TEXT NOT NULL,
    "nombreOriginal" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "tamano" INTEGER NOT NULL,
    "sha256" TEXT NOT NULL,

    CONSTRAINT "AdjuntoMensaje_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Asesor_usuarioId_key" ON "Asesor"("usuarioId");

-- CreateIndex
CREATE UNIQUE INDEX "Asesor_email_key" ON "Asesor"("email");

-- CreateIndex
CREATE INDEX "Asesor_activo_idx" ON "Asesor"("activo");

-- CreateIndex
CREATE UNIQUE INDEX "Resena_reunionId_key" ON "Resena"("reunionId");

-- CreateIndex
CREATE INDEX "Resena_asesorId_createdAt_idx" ON "Resena"("asesorId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "SolicitudAsesoria_conversacionId_key" ON "SolicitudAsesoria"("conversacionId");

-- CreateIndex
CREATE UNIQUE INDEX "SolicitudAsesoria_mensajeId_key" ON "SolicitudAsesoria"("mensajeId");

-- CreateIndex
CREATE INDEX "SolicitudAsesoria_usuarioId_idx" ON "SolicitudAsesoria"("usuarioId");

-- CreateIndex
CREATE INDEX "SolicitudAsesoria_asesorId_estado_idx" ON "SolicitudAsesoria"("asesorId", "estado");

-- CreateIndex
CREATE INDEX "Reunion_usuarioId_fechaInicio_idx" ON "Reunion"("usuarioId", "fechaInicio");

-- CreateIndex
CREATE INDEX "Reunion_asesorId_estado_fechaInicio_idx" ON "Reunion"("asesorId", "estado", "fechaInicio");

-- CreateIndex
CREATE INDEX "Conversacion_usuarioId_actualizadaAt_idx" ON "Conversacion"("usuarioId", "actualizadaAt");

-- CreateIndex
CREATE INDEX "Conversacion_asesorId_actualizadaAt_idx" ON "Conversacion"("asesorId", "actualizadaAt");

-- CreateIndex
CREATE INDEX "Mensaje_conversacionId_createdAt_idx" ON "Mensaje"("conversacionId", "createdAt");

-- CreateIndex
CREATE INDEX "AdjuntoMensaje_mensajeId_idx" ON "AdjuntoMensaje"("mensajeId");

-- AddForeignKey
ALTER TABLE "Asesor" ADD CONSTRAINT "Asesor_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Resena" ADD CONSTRAINT "Resena_asesorId_fkey" FOREIGN KEY ("asesorId") REFERENCES "Asesor"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Resena" ADD CONSTRAINT "Resena_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Resena" ADD CONSTRAINT "Resena_reunionId_fkey" FOREIGN KEY ("reunionId") REFERENCES "Reunion"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SolicitudAsesoria" ADD CONSTRAINT "SolicitudAsesoria_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SolicitudAsesoria" ADD CONSTRAINT "SolicitudAsesoria_asesorId_fkey" FOREIGN KEY ("asesorId") REFERENCES "Asesor"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SolicitudAsesoria" ADD CONSTRAINT "SolicitudAsesoria_proyectoId_fkey" FOREIGN KEY ("proyectoId") REFERENCES "Proyecto"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SolicitudAsesoria" ADD CONSTRAINT "SolicitudAsesoria_conversacionId_fkey" FOREIGN KEY ("conversacionId") REFERENCES "Conversacion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SolicitudAsesoria" ADD CONSTRAINT "SolicitudAsesoria_mensajeId_fkey" FOREIGN KEY ("mensajeId") REFERENCES "Mensaje"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Reunion" ADD CONSTRAINT "Reunion_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Reunion" ADD CONSTRAINT "Reunion_asesorId_fkey" FOREIGN KEY ("asesorId") REFERENCES "Asesor"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Reunion" ADD CONSTRAINT "Reunion_proyectoId_fkey" FOREIGN KEY ("proyectoId") REFERENCES "Proyecto"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Conversacion" ADD CONSTRAINT "Conversacion_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Conversacion" ADD CONSTRAINT "Conversacion_asesorId_fkey" FOREIGN KEY ("asesorId") REFERENCES "Asesor"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Conversacion" ADD CONSTRAINT "Conversacion_proyectoId_fkey" FOREIGN KEY ("proyectoId") REFERENCES "Proyecto"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Mensaje" ADD CONSTRAINT "Mensaje_conversacionId_fkey" FOREIGN KEY ("conversacionId") REFERENCES "Conversacion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Mensaje" ADD CONSTRAINT "Mensaje_autorId_fkey" FOREIGN KEY ("autorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AdjuntoMensaje" ADD CONSTRAINT "AdjuntoMensaje_mensajeId_fkey" FOREIGN KEY ("mensajeId") REFERENCES "Mensaje"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Un asesor no puede tener dos reuniones agendadas en el mismo bloque (evita dobles reservas concurrentes)
CREATE UNIQUE INDEX "Reunion_asesor_bloque_agendado_key" ON "Reunion"("asesorId", "fechaInicio") WHERE "estado" = 'AGENDADA';
