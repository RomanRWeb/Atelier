"use client";

import dynamic from "next/dynamic";
import { Actions } from "@/components/workspace/Actions";
import { PriceBlock } from "@/components/workspace/PriceBlock";
import { Swatches } from "@/components/workspace/Swatches";
import { Workspace } from "@/components/workspace/Workspace";
import workspaceStyles from "@/components/workspace/Workspace.module.css";
import { useUrlSync } from "@/hooks/use-url-sync";
import {
  FRAMES,
  UPHOLSTERY,
  calcPrice,
  getFrame,
  getUpholstery,
} from "@/lib/config/options";
import { formatPrice } from "@/lib/format";
import { useConfig } from "@/store/useConfig";
import styles from "./Chair.module.css";

const Scene = dynamic(() => import("@/components/chair/ChairScene"), {
  ssr: false,
  loading: () => (
    <div className={workspaceStyles.loading}>Загружаем 3D-сцену…</div>
  ),
});

export function ChairConfigurator() {
  const frameId = useConfig((state) => state.frame);
  const upholsteryId = useConfig((state) => state.upholstery);
  const setFrame = useConfig((state) => state.setFrame);
  const setUpholstery = useConfig((state) => state.setUpholstery);

  useUrlSync();

  const frame = getFrame(frameId);
  const upholstery = getUpholstery(upholsteryId);
  const price = calcPrice(frameId, upholsteryId);

  const frameCaption = `${frame.label}${
    frame.priceDelta > 0
      ? ` · +${formatPrice(frame.priceDelta)}`
      : " · базовая"
  }`;
  const upholsteryCaption = `${upholstery.label}${
    upholstery.priceDelta > 0
      ? ` · +${formatPrice(upholstery.priceDelta)}`
      : " · базовая"
  }`;

  return (
    <Workspace
      active="chair"
      title="Кресло No.4 — конфигуратор"
      hint="Перетащите, чтобы вращать · Колесо мыши — масштаб"
      canvas={<Scene />}
      panelWithBar
      panel={
        <div className={styles.panelInner}>
          <PriceBlock
            className={styles.priceArea}
            eyebrow="Конфигурация"
            price={formatPrice(price)}
            summary={`${frame.label} · ${upholstery.label}`}
          />

          <Swatches
            className={styles.frameGroup}
            label="Каркас"
            options={FRAMES}
            activeId={frameId}
            onSelect={setFrame}
            caption={frameCaption}
          />

          <Swatches
            className={styles.upholsteryGroup}
            label="Обивка"
            options={UPHOLSTERY}
            activeId={upholsteryId}
            onSelect={setUpholstery}
            caption={upholsteryCaption}
          />

          <Actions compactBar />

          <div className={styles.footer}>
            <p>Модель — Poly Haven, CC0 · glTF + Draco</p>
          </div>
        </div>
      }
    />
  );
}
