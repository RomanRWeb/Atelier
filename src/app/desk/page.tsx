import type { Metadata } from "next";
import { DeskConfigurator } from "@/components/desk/DeskConfigurator";

export const metadata: Metadata = {
  title: "Atelier 19 — конфигуратор стола",
  description:
    "Параметрический 3D-конфигуратор офисного стола: размеры, материал, опора и скругление кромки.",
  alternates: {
    canonical: "/desk",
  },
  openGraph: {
    type: "website",
    locale: "ru_RU",
    siteName: "Atelier 19",
    url: "/desk",
    title: "Atelier 19 — конфигуратор стола",
    description:
      "П-образный стол, скругления, тумбы, спецификация и печатная смета в браузере.",
  },
};

export default function DeskPage() {
  return <DeskConfigurator />;
}
