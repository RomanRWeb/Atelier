"use client";

import { useEffect, useState } from "react";
import { useScreenshot } from "@/store/useScreenshot";
import styles from "./Workspace.module.css";

function fallbackCopy(text: string): boolean {
  const textarea = document.createElement("textarea");
  textarea.value = text;
  textarea.setAttribute("readonly", "");
  textarea.style.position = "fixed";
  textarea.style.top = "-1000px";
  textarea.style.opacity = "0";
  document.body.appendChild(textarea);
  textarea.select();

  const copied = document.execCommand("copy");
  document.body.removeChild(textarea);
  return copied;
}

type ActionsProps = {
  onOpenSpec?: () => void;
  compactBar?: boolean;
};

export function Actions({ onOpenSpec, compactBar = false }: ActionsProps = {}) {
  const captureStatus = useScreenshot((state) => state.status);
  const modelReady = useScreenshot((state) => state.modelReady);
  const requestCapture = useScreenshot((state) => state.request);
  const resetCapture = useScreenshot((state) => state.reset);

  const [copyState, setCopyState] = useState<"idle" | "copied" | "error">(
    "idle",
  );

  useEffect(() => {
    if (captureStatus !== "done" && captureStatus !== "error") return;
    const timer = window.setTimeout(resetCapture, 2200);
    return () => window.clearTimeout(timer);
  }, [captureStatus, resetCapture]);

  useEffect(() => {
    if (copyState === "idle") return;
    const timer = window.setTimeout(() => setCopyState("idle"), 2000);
    return () => window.clearTimeout(timer);
  }, [copyState]);

  useEffect(() => () => useScreenshot.getState().reset(), []);

  async function copyLink() {
    const url = window.location.href;

    try {
      await navigator.clipboard.writeText(url);
      setCopyState("copied");
      return;
    } catch {
      // Clipboard API can be blocked by permissions; fall back to a
      // temporary textarea so the action still works.
    }

    setCopyState(fallbackCopy(url) ? "copied" : "error");
  }

  return (
    <div
      className={`${styles.actions} ${compactBar ? styles.actionsBar : ""}`}
    >
      <button
        type="button"
        className={styles.downloadButton}
        onClick={requestCapture}
        disabled={!modelReady || captureStatus === "working"}
        data-state={captureStatus}
      >
        {captureStatus === "working"
          ? "Готовим изображение…"
          : captureStatus === "done"
            ? "Изображение сохранено"
            : captureStatus === "error"
              ? "Не удалось сохранить"
              : modelReady
                ? "Скачать изображение"
                : "Загружаем модель…"}
      </button>
      {onOpenSpec ? (
        <button
          type="button"
          className={styles.specButton}
          onClick={onOpenSpec}
        >
          Спецификация и смета
        </button>
      ) : null}
      <button
        type="button"
        className={styles.shareButton}
        onClick={copyLink}
        data-state={copyState}
        aria-live="polite"
      >
        {copyState === "copied"
          ? "Ссылка скопирована"
          : copyState === "error"
            ? "Не удалось скопировать"
            : "Скопировать ссылку"}
      </button>
    </div>
  );
}
