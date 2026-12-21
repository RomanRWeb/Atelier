export type FrameOption = {
  id: string;
  label: string;
  hex: string;
  priceDelta: number;
  metalness: number;
  roughness: number;
};

export type UpholsteryOption = {
  id: string;
  label: string;
  hex: string;
  priceDelta: number;
};

export const BASE_PRICE = 24_900;

export const FRAMES: FrameOption[] = [
  {
    id: "oak",
    label: "Дуб",
    hex: "#b98a52",
    priceDelta: 0,
    metalness: 0,
    roughness: 0.62,
  },
  {
    id: "walnut",
    label: "Орех",
    hex: "#6b4226",
    priceDelta: 3_500,
    metalness: 0,
    roughness: 0.58,
  },
  {
    id: "graphite",
    label: "Графит",
    hex: "#26282c",
    priceDelta: 5_200,
    metalness: 0.86,
    roughness: 0.34,
  },
  {
    id: "steel",
    label: "Сталь",
    hex: "#c6cbd1",
    priceDelta: 6_100,
    metalness: 0.82,
    roughness: 0.3,
  },
];

export const UPHOLSTERY: UpholsteryOption[] = [
  { id: "graphite", label: "Графит", hex: "#34383d", priceDelta: 0 },
  { id: "sand", label: "Песок", hex: "#c9b79c", priceDelta: 1_800 },
  { id: "olive", label: "Олива", hex: "#6b7a5a", priceDelta: 2_400 },
  { id: "terracotta", label: "Терракота", hex: "#b4552d", priceDelta: 2_400 },
  { id: "ivory", label: "Слоновая кость", hex: "#e6e0d4", priceDelta: 3_200 },
];

export const DEFAULT_FRAME = FRAMES[0].id;
export const DEFAULT_UPHOLSTERY = UPHOLSTERY[0].id;

export function getFrame(id: string): FrameOption {
  return FRAMES.find((item) => item.id === id) ?? FRAMES[0];
}

export function getUpholstery(id: string): UpholsteryOption {
  return UPHOLSTERY.find((item) => item.id === id) ?? UPHOLSTERY[0];
}

export function calcPrice(frameId: string, upholsteryId: string): number {
  return (
    BASE_PRICE +
    getFrame(frameId).priceDelta +
    getUpholstery(upholsteryId).priceDelta
  );
}
