import { LIMITS } from '../domain/limits';
import { isIconData } from '../domain/parse';

export class ImageError extends Error {}

/** Confere a assinatura real do arquivo; extensão e MIME podem mentir. */
export function sniffImage(bytes: Uint8Array): 'png' | 'jpeg' | 'webp' | null {
  const starts = (signature: number[], offset = 0) =>
    signature.every((byte, index) => bytes[offset + index] === byte);
  if (starts([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'png';
  if (starts([0xff, 0xd8, 0xff])) return 'jpeg';
  if (starts([0x52, 0x49, 0x46, 0x46]) && starts([0x57, 0x45, 0x42, 0x50], 8)) return 'webp';
  return null;
}

export async function validateImage(file: Blob): Promise<void> {
  if (file.size === 0) throw new ImageError('O arquivo está vazio.');
  if (file.size > LIMITS.imageBytes) throw new ImageError('A imagem passa do limite de 10 MB.');
  const bytes = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  if (!sniffImage(bytes)) throw new ImageError('Formato não aceito. Use PNG, JPG ou WEBP.');
}

/** Menor lado mantido em memória: sobra nitidez para o zoom máximo em 256 px. */
const WORK_SIDE = 1024;

export async function decodeImage(file: Blob): Promise<ImageBitmap> {
  await validateImage(file);
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new ImageError('Não foi possível abrir a imagem. O arquivo pode estar corrompido.');
  }
  if (bitmap.width * bitmap.height > LIMITS.imagePixels) {
    bitmap.close();
    throw new ImageError('A imagem tem dimensões grandes demais. Use até 40 megapixels.');
  }
  const scale = WORK_SIDE / Math.min(bitmap.width, bitmap.height);
  if (scale >= 1) return bitmap;
  // Uma foto de celular ocupa dezenas de MB aberta; o recorte não precisa de tanto.
  try {
    return await createImageBitmap(bitmap, {
      resizeWidth: Math.round(bitmap.width * scale),
      resizeHeight: Math.round(bitmap.height * scale),
      resizeQuality: 'high',
    });
  } catch {
    throw new ImageError('Não foi possível abrir a imagem. Tente uma foto menor.');
  } finally {
    bitmap.close();
  }
}

export interface Crop {
  zoom: number;
  /** Centro do recorte, em fração da largura e da altura. */
  x: number;
  y: number;
}

export const INITIAL_CROP: Crop = { zoom: 1, x: 0.5, y: 0.5 };
export const MAX_ZOOM = 4;

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/** Mantém o quadrado sempre dentro da imagem. */
export function clampCrop(crop: Crop, width: number, height: number): Crop {
  const zoom = clamp(crop.zoom, 1, MAX_ZOOM);
  const side = Math.min(width, height) / zoom;
  const halfX = side / width / 2;
  const halfY = side / height / 2;
  return { zoom, x: clamp(crop.x, halfX, 1 - halfX), y: clamp(crop.y, halfY, 1 - halfY) };
}

export function cropRect(crop: Crop, width: number, height: number): { x: number; y: number; side: number } {
  const safe = clampCrop(crop, width, height);
  const side = Math.min(width, height) / safe.zoom;
  return { x: safe.x * width - side / 2, y: safe.y * height - side / 2, side };
}

export function drawCrop(canvas: HTMLCanvasElement, image: ImageBitmap, crop: Crop, background?: string): void {
  const context = canvas.getContext('2d');
  if (!context) throw new ImageError('Este navegador não conseguiu processar a imagem.');
  const { x, y, side } = cropRect(crop, image.width, image.height);
  context.clearRect(0, 0, canvas.width, canvas.height);
  if (background) {
    context.fillStyle = background;
    context.fillRect(0, 0, canvas.width, canvas.height);
  }
  context.imageSmoothingQuality = 'high';
  context.drawImage(image, x, y, side, side, 0, 0, canvas.width, canvas.height);
}

/** Exporta em 256×256, reduzindo a qualidade até caber no limite de armazenamento. */
export function exportIcon(image: ImageBitmap, crop: Crop): string {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = LIMITS.iconSize;
  drawCrop(canvas, image, crop);
  for (const quality of [0.9, 0.75, 0.6]) {
    const data = canvas.toDataURL('image/webp', quality);
    // Navegadores sem codificador WEBP (Safari) devolvem PNG em silêncio.
    if (isIconData(data)) return data;
  }
  drawCrop(canvas, image, crop, '#ffffff');
  for (const quality of [0.85, 0.7, 0.5]) {
    const data = canvas.toDataURL('image/jpeg', quality);
    if (isIconData(data)) return data;
  }
  throw new ImageError('Não foi possível comprimir a imagem.');
}
