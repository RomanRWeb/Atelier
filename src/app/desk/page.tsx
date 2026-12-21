import type { Metadata } from "next";
import { DeskConfigurator } from "@/components/desk/DeskConfigurator";

export const metadata: Metadata = {
  title: "Atelier 19 — конфигуратор стола",
  description:
    "Параметрический 3D-конфигуратор офисного стола: размеры, материал, опора и скругление кромки.",
};

export default function DeskPage() {
  return <DeskConfigurator />;
}
