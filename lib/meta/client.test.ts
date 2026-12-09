import { TipoMedia, TipoPublicacion } from "@prisma/client";
import { describe, expect, it } from "vitest";
import { buildContainerParams } from "./client";

const video = { tipo: TipoMedia.video, url: "https://x/v.mp4" };

describe("buildContainerParams", () => {
  it("un reel normal no lleva trial_params", () => {
    const p = buildContainerParams({ tipoPublicacion: TipoPublicacion.reel, media: video, caption: "hola" });
    expect(p).toMatchObject({ media_type: "REELS", video_url: "https://x/v.mp4", caption: "hola" });
    expect(p.trial_params).toBeUndefined();
  });

  it("un reel de prueba lleva trial_params con graduación manual", () => {
    const p = buildContainerParams({ tipoPublicacion: TipoPublicacion.reel, media: video, reelDePrueba: true });
    expect(JSON.parse(p.trial_params)).toEqual({ graduation_strategy: "MANUAL" });
  });

  it("la marca de prueba se ignora si no es un reel", () => {
    const p = buildContainerParams({ tipoPublicacion: TipoPublicacion.historia, media: video, reelDePrueba: true });
    expect(p.trial_params).toBeUndefined();
  });
});
