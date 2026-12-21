import { create } from "zustand";

export type ScreenshotStatus = "idle" | "working" | "done" | "error";

type ScreenshotState = {
  /** Number of mounted scenes that reported readiness. */
  readyScenes: number;
  modelReady: boolean;
  requestId: number;
  status: ScreenshotStatus;
  /**
   * Registers a scene and returns the cleanup. A counter (not a boolean)
   * prevents a late unmount of the previous product from clearing the
   * readiness of the product that is already mounted.
   */
  registerScene: () => () => void;
  request: () => void;
  resolve: (status: Extract<ScreenshotStatus, "done" | "error">) => void;
  reset: () => void;
};

export const useScreenshot = create<ScreenshotState>()((set) => ({
  readyScenes: 0,
  modelReady: false,
  requestId: 0,
  status: "idle",
  registerScene: () => {
    set((state) => ({
      readyScenes: state.readyScenes + 1,
      modelReady: true,
    }));

    return () => {
      set((state) => {
        const readyScenes = Math.max(0, state.readyScenes - 1);

        return { readyScenes, modelReady: readyScenes > 0 };
      });
    };
  },
  request: () =>
    set((state) => ({ requestId: state.requestId + 1, status: "working" })),
  resolve: (status) => set({ status }),
  reset: () => set({ status: "idle" }),
}));
