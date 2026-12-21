import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Atelier 19 — 3D-конфигуратор мебели",
    short_name: "Atelier 19",
    description:
      "Параметрический конфигуратор мебели: кресло и стол с видом сверху, ценой и печатной спецификацией.",
    start_url: "/",
    display: "standalone",
    background_color: "#0b0c0f",
    theme_color: "#0b0c0f",
    lang: "ru",
  };
}
