-- CreateEnum
CREATE TYPE "ProveedorOAuth" AS ENUM ('GOOGLE', 'MICROSOFT');

-- CreateTable
CREATE TABLE "CuentaExterna" (
    "id" TEXT NOT NULL,
    "usuarioId" TEXT NOT NULL,
    "proveedor" "ProveedorOAuth" NOT NULL,
    "sub" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ultimoUso" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CuentaExterna_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "CuentaExterna_usuarioId_idx" ON "CuentaExterna"("usuarioId");

-- CreateIndex
CREATE UNIQUE INDEX "CuentaExterna_proveedor_sub_key" ON "CuentaExterna"("proveedor", "sub");

-- AddForeignKey
ALTER TABLE "CuentaExterna" ADD CONSTRAINT "CuentaExterna_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

