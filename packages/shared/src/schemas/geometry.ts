import { z } from "zod";

export const NormalizedBoundingBoxSchema = z
  .object({
    ymin: z.number().min(0).max(1000),
    xmin: z.number().min(0).max(1000),
    ymax: z.number().min(0).max(1000),
    xmax: z.number().min(0).max(1000)
  })
  .refine((box) => box.ymin < box.ymax && box.xmin < box.xmax, {
    message: "NormalizedBoundingBox requires ymin < ymax and xmin < xmax within 0..1000"
  });
export type NormalizedBoundingBox = z.infer<typeof NormalizedBoundingBoxSchema>;

export const NormalizedRectSchema = z
  .object({
    x: z.number().min(0).max(1),
    y: z.number().min(0).max(1),
    width: z.number().gt(0).max(1),
    height: z.number().gt(0).max(1)
  })
  .refine(
    (rect) => rect.x + rect.width <= 1.0001 && rect.y + rect.height <= 1.0001,
    {
      message: "NormalizedRect bounds (x + width, y + height) must fit within normalized canvas [0, 1]"
    }
  );
export type NormalizedRect = z.infer<typeof NormalizedRectSchema>;

export const PixelDimensionsSchema = z.object({
  width: z.number().int().positive(),
  height: z.number().int().positive()
});
export type PixelDimensions = z.infer<typeof PixelDimensionsSchema>;
