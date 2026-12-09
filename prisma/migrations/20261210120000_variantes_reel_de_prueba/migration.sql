-- CreateEnum
CREATE TYPE "TipoVideo" AS ENUM ('edicion', 'variantes', 'variante');

-- AlterTable
ALTER TABLE "VideoEdicion" ADD COLUMN     "tipo" "TipoVideo" NOT NULL DEFAULT 'edicion';

-- AlterTable
ALTER TABLE "Idea" ADD COLUMN     "reelDePrueba" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "Publicacion" ADD COLUMN     "reelDePrueba" BOOLEAN NOT NULL DEFAULT false;
