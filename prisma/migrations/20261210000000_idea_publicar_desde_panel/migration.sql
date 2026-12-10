-- AlterTable: publicar desde el panel es opt-in por Idea (ADR-0022); ninguna Idea existente cambia de comportamiento.
ALTER TABLE "Idea" ADD COLUMN     "publicarDesdePanel" BOOLEAN NOT NULL DEFAULT false;
