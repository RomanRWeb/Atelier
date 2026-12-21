import type { Metadata } from "next";
import { DeskSpecSheet } from "@/components/desk/DeskSpecSheet";

export const metadata: Metadata = {
  title: "Atelier 19 — спецификация стола",
  description:
    "Спецификация изделия и предварительная смета по конфигурации стола.",
};

export default function DeskSpecPage() {
  return <DeskSpecSheet />;
}
