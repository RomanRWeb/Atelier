import type { Metadata } from "next";
import { DeskSpecSheet } from "@/components/desk/DeskSpecSheet";

export const metadata: Metadata = {
  title: "Atelier 19 — спецификация стола",
  description:
    "Спецификация изделия и предварительная смета по конфигурации стола.",
  alternates: {
    canonical: "/desk/spec",
  },
  openGraph: {
    type: "website",
    locale: "ru_RU",
    siteName: "Atelier 19",
    url: "/desk/spec",
    title: "Atelier 19 — спецификация стола",
    description:
      "Печатная A4-спецификация и предварительная смета по конфигурации стола.",
  },
};

export default function DeskSpecPage() {
  return <DeskSpecSheet />;
}
