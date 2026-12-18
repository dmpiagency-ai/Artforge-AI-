import type {
  CreativeDirectionId,
  DirectionImageKey,
  ShowcasePresetImageKey
} from "@artforge/shared";
import { DIRECTION_VISUAL_THEMES } from "@artforge/shared";

export const WEB_STUDIO_IMAGES: Readonly<
  Record<DirectionImageKey | ShowcasePresetImageKey | "hero-camera" | "avatar-ana", string>
> = {
  "hero-camera": "/images/hero-camera.jpg",
  "avatar-ana": "/images/avatar-ana.jpg",
  "dir-cinematic-film": "/images/dir-cinematic-film.jpg",
  "dir-corporate-ads": "/images/dir-corporate-ads.jpg",
  "dir-performance-marketing": "/images/dir-performance-marketing.jpg",
  "dir-micro-drama": "/images/dir-micro-drama.jpg",
  "dir-graphic-design": "/images/dir-graphic-design.jpg",
  "preset-serum": "/images/preset-serum.jpg",
  "preset-sneaker": "/images/preset-sneaker.jpg",
  "preset-can": "/images/preset-can.jpg"
};

export function getDirectionCoverImage(directionId: CreativeDirectionId): string {
  const key = DIRECTION_VISUAL_THEMES[directionId].imageKey;
  return WEB_STUDIO_IMAGES[key];
}
