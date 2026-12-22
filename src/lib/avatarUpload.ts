import { CSM_PROFILE_LIMITS } from './csmProfileSchema';

const ALLOWED_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif']);
const MAX_SOURCE_BYTES = 10 * 1024 * 1024; // 10 MB raw file safety cap
const TARGET_SIZE = 160; // 160x160 square avatar
const MAX_DATA_URL_LENGTH = CSM_PROFILE_LIMITS.photoURLMax - 2000; // safe margin under schema limit

function readFileAsImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('画像の読み込みに失敗しました。別の画像をお試しください。'));
    };
    img.src = objectUrl;
  });
}

function encodeSquareCanvas(
  canvas: HTMLCanvasElement,
  mime: 'image/webp' | 'image/jpeg',
  quality: number
): string {
  const dataUrl = canvas.toDataURL(mime, quality);
  // Some browsers fall back to image/png when encoding image/webp is unsupported.
  if (mime === 'image/webp' && !dataUrl.startsWith('data:image/webp;base64,')) {
    return canvas.toDataURL('image/jpeg', quality);
  }
  return dataUrl;
}

/**
 * Validates, center-crops to a square, strips metadata via canvas re-encoding,
 * and compresses an uploaded image file into a compact base64 data URI.
 */
export async function processAvatarUpload(file: File): Promise<string> {
  if (!ALLOWED_TYPES.has(file.type)) {
    throw new Error('PNG・JPEG・WebP・GIF形式の画像を選択してください。');
  }

  if (file.size > MAX_SOURCE_BYTES) {
    throw new Error('画像サイズは10MB以下にしてください。');
  }

  const img = await readFileAsImage(file);
  const srcW = img.naturalWidth || img.width;
  const srcH = img.naturalHeight || img.height;
  if (srcW < 1 || srcH < 1) {
    throw new Error('有効な画像サイズを取得できませんでした。');
  }

  const canvas = document.createElement('canvas');
  canvas.width = TARGET_SIZE;
  canvas.height = TARGET_SIZE;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('画像の変換処理に失敗しました。');
  }

  // Fill background white so transparent PNG/WebP icons stay crisp.
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, TARGET_SIZE, TARGET_SIZE);

  // Center-crop to square
  const cropSide = Math.min(srcW, srcH);
  const sx = (srcW - cropSide) / 2;
  const sy = (srcH - cropSide) / 2;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, sx, sy, cropSide, cropSide, 0, 0, TARGET_SIZE, TARGET_SIZE);

  const qualities = [0.84, 0.72, 0.6, 0.48, 0.36];
  for (const q of qualities) {
    const webp = encodeSquareCanvas(canvas, 'image/webp', q);
    if (webp.length <= MAX_DATA_URL_LENGTH) {
      return webp;
    }
    const jpeg = encodeSquareCanvas(canvas, 'image/jpeg', q);
    if (jpeg.length <= MAX_DATA_URL_LENGTH) {
      return jpeg;
    }
  }

  throw new Error('画像を十分に圧縮できませんでした。別の画像をお試しください。');
}
