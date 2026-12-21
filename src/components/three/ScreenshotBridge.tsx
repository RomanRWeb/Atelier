"use client";

import { useThree } from "@react-three/fiber";
import { useEffect, useRef } from "react";
import { buildShareCard, type ShareCard } from "@/lib/share/card";
import { downloadBlob } from "@/lib/share/download";
import { useScreenshot } from "@/store/useScreenshot";

export type ShareCardBuild = {
  card: ShareCard;
  filename: string;
};

type ScreenshotBridgeProps = {
  /** Reads the current product state and describes the card. */
  build: (image: Blob) => ShareCardBuild | Promise<ShareCardBuild>;
};

/**
 * Lives inside <Canvas> so it can reach the renderer. Watches for capture
 * requests from the UI, grabs the current frame and saves a share card.
 */
export function ScreenshotBridge({ build }: ScreenshotBridgeProps) {
  const { gl, scene, camera } = useThree();
  const requestId = useScreenshot((state) => state.requestId);
  // Only handle requests issued after this scene mounted: navigating from
  // the other product must not replay an old capture request.
  const mountedRequestId = useRef(requestId);

  useEffect(() => {
    if (requestId === 0 || requestId <= mountedRequestId.current) return;

    const activeRequestId = requestId;
    let cancelled = false;

    async function capture() {
      try {
        gl.render(scene, camera);

        const image = await new Promise<Blob | null>((resolve) => {
          gl.domElement.toBlob(resolve, "image/png");
        });

        if (!image) throw new Error("Empty canvas capture");

        const { card, filename } = await build(image);
        const png = await buildShareCard(image, card);

        if (cancelled) return;

        downloadBlob(png, filename);
        useScreenshot.getState().resolve("done");
      } catch {
        if (!cancelled) useScreenshot.getState().resolve("error");
      }
    }

    void capture();

    return () => {
      cancelled = true;
      const state = useScreenshot.getState();
      if (state.requestId === activeRequestId && state.status === "working") {
        state.reset();
      }
    };
  }, [requestId, gl, scene, camera, build]);

  // Leaving the product cancels any visible capture feedback so the next
  // scene starts from a clean idle state.
  useEffect(() => () => useScreenshot.getState().reset(), []);

  return null;
}
