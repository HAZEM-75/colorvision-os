/** Photo compression in the browser. Non-images pass through untouched. */
export const MAX_SIDE = 1600;
export const THUMB_SIDE = 320;
export const JPEG_QUALITY = 0.82;

/** Fit inside `maxSide` on the long side; never upscale. */
export function fitSize(w: number, h: number, maxSide: number) {
  const k = Math.min(1, maxSide / Math.max(w, h));
  return {
    width: Math.max(1, Math.round(w * k)),
    height: Math.max(1, Math.round(h * k)),
  };
}

async function toJpeg(bmp: ImageBitmap, side: number): Promise<Blob> {
  const { width, height } = fitSize(bmp.width, bmp.height, side);
  const c = document.createElement('canvas');
  c.width = width;
  c.height = height;
  c.getContext('2d')!.drawImage(bmp, 0, 0, width, height);
  return new Promise((res, rej) =>
    c.toBlob(
      (b) => (b ? res(b) : rej(new Error('compress'))),
      'image/jpeg',
      JPEG_QUALITY,
    ),
  );
}

export async function compressImage(
  file: File,
): Promise<{ main: Blob; thumb: Blob | null }> {
  if (!file.type.startsWith('image/') || file.type === 'image/svg+xml')
    return { main: file, thumb: null };
  const bmp = await createImageBitmap(file);
  try {
    return {
      main: await toJpeg(bmp, MAX_SIDE),
      thumb: await toJpeg(bmp, THUMB_SIDE),
    };
  } finally {
    bmp.close();
  }
}
