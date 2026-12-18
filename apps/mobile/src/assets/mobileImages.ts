/* eslint-disable @typescript-eslint/no-require-imports */
import type { ImageSourcePropType } from "react-native";
import {
  type CreativeDirectionId,
  DIRECTION_VISUAL_THEMES,
  type DirectionImageKey,
  type ShowcasePresetImageKey
} from "@artforge/shared";

export const MOBILE_STUDIO_IMAGES: Readonly<
  Record<
    DirectionImageKey | ShowcasePresetImageKey | "avatar-ana",
    ImageSourcePropType
  >
> = {
  "avatar-ana": require("../../assets/images/avatar-ana.jpg") as ImageSourcePropType,
  "dir-cinematic-film": require("../../assets/images/dir-cinematic-film.jpg") as ImageSourcePropType,
  "dir-corporate-ads": require("../../assets/images/dir-corporate-ads.jpg") as ImageSourcePropType,
  "dir-performance-marketing": require("../../assets/images/dir-performance-marketing.jpg") as ImageSourcePropType,
  "dir-micro-drama": require("../../assets/images/dir-micro-drama.jpg") as ImageSourcePropType,
  "dir-graphic-design": require("../../assets/images/dir-graphic-design.jpg") as ImageSourcePropType,
  "preset-serum": require("../../assets/images/preset-serum.jpg") as ImageSourcePropType,
  "preset-sneaker": require("../../assets/images/preset-sneaker.jpg") as ImageSourcePropType,
  "preset-can": require("../../assets/images/preset-can.jpg") as ImageSourcePropType
};

export function getMobileDirectionImage(
  directionId: CreativeDirectionId
): ImageSourcePropType {
  const key = DIRECTION_VISUAL_THEMES[directionId].imageKey;
  return MOBILE_STUDIO_IMAGES[key];
}
