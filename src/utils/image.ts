/**
 * Resizes and compresses a user-selected image file to JPEG base64 (without data URL prefix)
 * so Gemini multimodal requests stay fast and lightweight on mobile connections.
 */
export async function compressImageToBase64(
  file: File,
  maxDimension = 1024,
  quality = 0.82,
): Promise<{ base64: string; mimeType: string; previewUrl: string }> {
  const dataUrl = await readFileAsDataUrl(file);
  const img = await loadImage(dataUrl);

  const scale = Math.min(
    1,
    maxDimension / Math.max(img.width || 1, img.height || 1),
  );
  const targetW = Math.max(1, Math.round(img.width * scale));
  const targetH = Math.max(1, Math.round(img.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    const [, rawBase64 = ''] = dataUrl.split(',');
    return { base64: rawBase64, mimeType: file.type || 'image/jpeg', previewUrl: dataUrl };
  }

  ctx.drawImage(img, 0, 0, targetW, targetH);
  const compressedUrl = canvas.toDataURL('image/jpeg', quality);
  const [, base64 = ''] = compressedUrl.split(',');
  return { base64, mimeType: 'image/jpeg', previewUrl: compressedUrl };
}

export function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error ?? new Error('Failed to read image'));
    reader.readAsDataURL(file);
  });
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Invalid image'));
    img.src = src;
  });
}
