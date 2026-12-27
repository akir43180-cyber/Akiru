import { MAX_LOGO_LENGTH } from '../types/paper';

/**
 * Resizes an uploaded institution logo so it looks crisp in A4 print headers
 * while staying safely within Firestore document size limits (< 140 KB data URL).
 */
export async function resizeLogoFile(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please choose a valid image file (PNG, JPG, WebP, or SVG).');
  }

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Could not read the selected image file.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('The selected image could not be decoded.'));
    el.src = dataUrl;
  });

  const maxSide = 240;
  let width = img.naturalWidth || 200;
  let height = img.naturalHeight || 200;

  if (width > maxSide || height > maxSide) {
    const ratio = Math.min(maxSide / width, maxSide / height);
    width = Math.max(1, Math.round(width * ratio));
    height = Math.max(1, Math.round(height * ratio));
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas context unavailable.');
  ctx.clearRect(0, 0, width, height);
  ctx.drawImage(img, 0, 0, width, height);

  let output = canvas.toDataURL('image/png');
  if (output.length > MAX_LOGO_LENGTH) {
    output = canvas.toDataURL('image/webp', 0.85);
  }
  if (output.length > MAX_LOGO_LENGTH) {
    output = canvas.toDataURL('image/jpeg', 0.82);
  }
  if (output.length > MAX_LOGO_LENGTH) {
    // Downscale further as a safety fallback
    const smaller = document.createElement('canvas');
    smaller.width = Math.round(width * 0.65);
    smaller.height = Math.round(height * 0.65);
    const sCtx = smaller.getContext('2d');
    if (sCtx) {
      sCtx.drawImage(img, 0, 0, smaller.width, smaller.height);
      output = smaller.toDataURL('image/jpeg', 0.72);
    }
  }
  if (output.length > MAX_LOGO_LENGTH) {
    throw new Error('Logo image is too large. Please upload a simpler image.');
  }
  return output;
}

/**
 * Enhances a scanned textbook photo (optional grayscale + contrast boost)
 * to improve Tesseract OCR accuracy on Tamil and English printed text.
 */
export async function preprocessPageForOcr(
  sourceDataUrl: string,
  enhanceContrast: boolean
): Promise<string> {
  if (!enhanceContrast) return sourceDataUrl;

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Could not load scanned page image.'));
    el.src = sourceDataUrl;
  });

  const maxDim = 2000;
  let width = img.naturalWidth;
  let height = img.naturalHeight;
  if (width > maxDim || height > maxDim) {
    const ratio = Math.min(maxDim / width, maxDim / height);
    width = Math.round(width * ratio);
    height = Math.round(height * ratio);
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return sourceDataUrl;

  ctx.drawImage(img, 0, 0, width, height);
  const imageData = ctx.getImageData(0, 0, width, height);
  const data = imageData.data;

  // Grayscale + mild contrast stretch without destroying thin Tamil strokes
  for (let i = 0; i < data.length; i += 4) {
    const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
    const stretched = Math.max(0, Math.min(255, (lum - 128) * 1.42 + 136));
    data[i] = stretched;
    data[i + 1] = stretched;
    data[i + 2] = stretched;
  }

  ctx.putImageData(imageData, 0, 0);
  return canvas.toDataURL('image/png');
}
