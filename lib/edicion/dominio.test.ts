import { describe, expect, it } from "vitest";
import { admiteInstrucciones, agruparCrudos, agruparTerminados, contar, reconciliar, siguienteEstado } from "./dominio";

describe("siguienteEstado", () => {
  it("recorre el camino feliz", () => {
    expect(siguienteEstado("pendienteIndicaciones", "mandarAEditar")).toBe("enCola");
    expect(siguienteEstado("enCola", "empezar")).toBe("editando");
    expect(siguienteEstado("editando", "terminar")).toBe("paraRevisar");
    expect(siguienteEstado("paraRevisar", "aprobar")).toBe("aprobado");
    expect(siguienteEstado("aprobado", "confirmarMovido")).toBe("listo");
  });
  it("rehacer vuelve a editar y un error se reintenta", () => {
    expect(siguienteEstado("paraRevisar", "rehacer")).toBe("rehacer");
    expect(siguienteEstado("rehacer", "empezar")).toBe("editando");
    expect(siguienteEstado("editando", "fallar")).toBe("error");
    expect(siguienteEstado("error", "reintentar")).toBe("enCola");
  });
  it("no permite saltos ni tocar lo ya terminado", () => {
    expect(siguienteEstado("enCola", "aprobar")).toBeNull();
    expect(siguienteEstado("editando", "aprobar")).toBeNull();
    expect(siguienteEstado("listo", "descartar")).toBeNull();
    expect(siguienteEstado("aprobado", "rehacer")).toBeNull();
  });
});

describe("admiteInstrucciones", () => {
  it("solo antes de editar o al revisar", () => {
    expect(admiteInstrucciones("enCola")).toBe(true);
    expect(admiteInstrucciones("paraRevisar")).toBe(true);
    expect(admiteInstrucciones("editando")).toBe(false);
    expect(admiteInstrucciones("listo")).toBe(false);
  });
});

describe("agruparCrudos", () => {
  it("una carpeta es un solo video, aunque tenga subcarpetas y orden natural", () => {
    const r = agruparCrudos([
      "Para editar/dia1/clip10.mp4",
      "Para editar/dia1/clip2.mp4",
      "Para editar/dia1/extra/clip3.mov",
    ]);
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({ clave: "Para editar/dia1", nombre: "dia1", esCarpeta: true, estadoInicial: "pendienteIndicaciones" });
    expect(r[0].archivos).toEqual([
      "Para editar/dia1/clip2.mp4",
      "Para editar/dia1/clip10.mp4",
      "Para editar/dia1/extra/clip3.mov",
    ]);
  });
  it("un archivo suelto es un video; ninguno se edita solo", () => {
    const r = agruparCrudos(["Para editar/a.mp4", "Con indicaciones\\b.MOV"]);
    expect(r.map((u) => [u.clave, u.estadoInicial, u.esCarpeta])).toEqual([
      ["Con indicaciones/b.MOV", "pendienteIndicaciones", false],
      ["Para editar/a.mp4", "pendienteIndicaciones", false],
    ]);
    expect(r[0].nombre).toBe("b");
  });
  it("ignora lo que no es video, los temporales y otras carpetas", () => {
    expect(
      agruparCrudos([
        "Para editar/notas.txt",
        "Para editar/.DS_Store",
        "Para editar/~$tmp.mp4",
        "Para editar/ok.mp4.crdownload",
        "Subidos/viejo.mp4",
        "suelto.mp4",
      ]),
    ).toEqual([]);
  });
});

describe("reconciliar", () => {
  const u = (clave: string) => agruparCrudos([`${clave}.mp4`])[0];
  it("crea solo lo nuevo y reconoce lo que ya está", () => {
    const { crear, desaparecidos } = reconciliar([{ clave: "Para editar/a.mp4", estado: "enCola" }], [u("Para editar/a"), u("Para editar/b")]);
    expect(crear.map((x) => x.clave)).toEqual(["Para editar/b.mp4"]);
    expect(desaparecidos).toEqual([]);
  });
  it("marca desaparecidos solo los que todavía no se editaron", () => {
    const { desaparecidos } = reconciliar(
      [
        { clave: "Para editar/x.mp4", estado: "enCola" },
        { clave: "Para editar/y.mp4", estado: "paraRevisar" },
        { clave: "Para editar/z.mp4", estado: "listo" },
      ],
      [],
    );
    expect(desaparecidos).toEqual(["Para editar/x.mp4"]);
  });
  it("un video listo con el mismo nombre no bloquea uno nuevo", () => {
    const { crear } = reconciliar([{ clave: "Para editar/a.mp4", estado: "listo" }], [u("Para editar/a")]);
    expect(crear).toHaveLength(1);
  });
});

describe("contar", () => {
  it("separa lo que falta de lo ya editado", () => {
    expect(contar(["enCola", "editando", "paraRevisar", "aprobado", "listo", "listo", "descartado", "error"])).toEqual({
      faltan: 3,
      editados: 4,
      paraRevisar: 1,
      listos: 2,
    });
  });
});

describe("variantes", () => {
  it("un video terminado pasa de editando a listo cuando se generan las versiones", () => {
    expect(siguienteEstado("editando", "variantesListas")).toBe("listo");
    expect(siguienteEstado("enCola", "variantesListas")).toBeNull();
  });
  it("agruparTerminados toma solo videos sueltos de Para variantes", () => {
    const r = agruparTerminados(["Para variantes/final.mp4", "Para variantes/sub/otro.mp4", "Otra/x.mp4", "Para variantes/nota.txt"]);
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({ clave: "Para variantes/final.mp4", nombre: "final", tipo: "variantes", estadoInicial: "enCola" });
  });
  it("los crudos quedan como tipo edicion", () => {
    expect(agruparCrudos(["Para editar/a.mp4"])[0].tipo).toBe("edicion");
  });
});
