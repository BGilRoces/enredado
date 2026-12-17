-- La configuración de edición pasa de una carpeta madre (rutaLocal + driveRaizId)
-- a una ruta y un id de Drive por cada carpeta que usa el worker.

ALTER TABLE "ConfigEdicion"
  ADD COLUMN "rutaParaEditar" TEXT,
  ADD COLUMN "driveParaEditar" TEXT,
  ADD COLUMN "rutaConIndicaciones" TEXT,
  ADD COLUMN "driveConIndicaciones" TEXT,
  ADD COLUMN "rutaSubidos" TEXT,
  ADD COLUMN "driveSubidos" TEXT,
  ADD COLUMN "rutaParaRevisar" TEXT,
  ADD COLUMN "driveParaRevisar" TEXT,
  ADD COLUMN "rutaListos" TEXT,
  ADD COLUMN "driveListos" TEXT,
  ADD COLUMN "rutaParaVariantes" TEXT,
  ADD COLUMN "driveParaVariantes" TEXT,
  ADD COLUMN "rutaProcesados" TEXT,
  ADD COLUMN "driveProcesados" TEXT;

-- Lo que ya estaba configurado conserva sus rutas (la carpeta madre + el nombre de cada subcarpeta).
-- Los ids de Drive no se pueden deducir del id de la madre: hay que cargarlos de nuevo.
UPDATE "ConfigEdicion" SET
  "rutaParaEditar" = "rutaLocal" || '\Crudos\Para editar',
  "rutaConIndicaciones" = "rutaLocal" || '\Crudos\Con indicaciones',
  "rutaSubidos" = "rutaLocal" || '\Crudos\Subidos',
  "rutaParaRevisar" = "rutaLocal" || '\Exports\Para revisar',
  "rutaListos" = "rutaLocal" || '\Exports\Listos',
  "rutaParaVariantes" = "rutaLocal" || '\Terminados\Para variantes',
  "rutaProcesados" = "rutaLocal" || '\Terminados\Procesados';

ALTER TABLE "ConfigEdicion"
  ALTER COLUMN "rutaParaEditar" SET NOT NULL,
  ALTER COLUMN "rutaConIndicaciones" SET NOT NULL,
  ALTER COLUMN "rutaSubidos" SET NOT NULL,
  ALTER COLUMN "rutaParaRevisar" SET NOT NULL,
  ALTER COLUMN "rutaListos" SET NOT NULL,
  DROP COLUMN "rutaLocal",
  DROP COLUMN "driveRaizId";
