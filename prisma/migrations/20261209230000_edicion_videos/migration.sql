-- CreateEnum
CREATE TYPE "EstadoVideo" AS ENUM ('pendienteIndicaciones', 'enCola', 'editando', 'paraRevisar', 'aprobado', 'listo', 'rehacer', 'error', 'descartado');

-- CreateTable
CREATE TABLE "ConfigEdicion" (
    "cuentaId" TEXT NOT NULL,
    "rutaLocal" TEXT NOT NULL,
    "driveRaizId" TEXT,
    "skill" TEXT NOT NULL,
    "recetaExtra" TEXT,
    "creadaEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizadaEn" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ConfigEdicion_pkey" PRIMARY KEY ("cuentaId")
);

-- CreateTable
CREATE TABLE "VideoEdicion" (
    "id" TEXT NOT NULL,
    "cuentaId" TEXT NOT NULL,
    "clave" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "esCarpeta" BOOLEAN NOT NULL DEFAULT false,
    "archivos" TEXT[],
    "estado" "EstadoVideo" NOT NULL DEFAULT 'enCola',
    "instrucciones" TEXT,
    "correccion" TEXT,
    "exportNombre" TEXT,
    "exportDriveFileId" TEXT,
    "error" TEXT,
    "intentos" INTEGER NOT NULL DEFAULT 0,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizadoEn" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "VideoEdicion_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "VideoEdicion_cuentaId_estado_idx" ON "VideoEdicion"("cuentaId", "estado");

-- AddForeignKey
ALTER TABLE "ConfigEdicion" ADD CONSTRAINT "ConfigEdicion_cuentaId_fkey" FOREIGN KEY ("cuentaId") REFERENCES "Cuenta"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VideoEdicion" ADD CONSTRAINT "VideoEdicion_cuentaId_fkey" FOREIGN KEY ("cuentaId") REFERENCES "Cuenta"("id") ON DELETE CASCADE ON UPDATE CASCADE;
