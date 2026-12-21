import { create } from "zustand";
import { DEFAULT_FRAME, DEFAULT_UPHOLSTERY } from "@/lib/config/options";

type ConfigState = {
  frame: string;
  upholstery: string;
  setFrame: (id: string) => void;
  setUpholstery: (id: string) => void;
  setConfig: (config: { frame: string; upholstery: string }) => void;
};

export const useConfig = create<ConfigState>()((set) => ({
  frame: DEFAULT_FRAME,
  upholstery: DEFAULT_UPHOLSTERY,
  setFrame: (frame) => set({ frame }),
  setUpholstery: (upholstery) => set({ upholstery }),
  setConfig: (config) => set(config),
}));
