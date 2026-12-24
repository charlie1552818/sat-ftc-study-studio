import { fetchAndDecryptImageUrl } from './cryptoVault';

function sanitizeFileSegment(raw: string): string {
  return raw
    .replace(/[^a-zA-Z0-9._-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 80);
}

export function buildEvidenceDownloadName(
  imageUrl: string,
  docCode?: string,
  page?: number,
): string {
  const rawBase = imageUrl.split('/').pop() || 'evidence';
  const stripped = rawBase.replace(/\.enc$/i, '').replace(/\.(webp|png|jpe?g)$/i, '');
  const parts = [stripped];
  if (docCode) parts.push(sanitizeFileSegment(docCode));
  if (page && page > 0) parts.push(`p${page}`);
  const stem = sanitizeFileSegment(parts.filter(Boolean).join('_')) || 'evidence';
  return `${stem}.png`;
}

export async function downloadDecryptedEvidenceImage(
  imageUrl: string,
  downloadFileName: string,
): Promise<void> {
  const blobUrl = await fetchAndDecryptImageUrl(imageUrl);

  let finalUrl = blobUrl;
  let shouldRevokeFinal = false;
  let finalName = downloadFileName;

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('图片解码失败'));
      el.src = blobUrl;
    });

    const w = img.naturalWidth || img.width;
    const h = img.naturalHeight || img.height;
    if (w > 0 && h > 0) {
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(img, 0, 0, w, h);
        const pngBlob = await new Promise<Blob | null>((resolve) =>
          canvas.toBlob((b) => resolve(b), 'image/png'),
        );
        if (pngBlob) {
          finalUrl = URL.createObjectURL(pngBlob);
          shouldRevokeFinal = true;
        }
      }
    }
  } catch {
    finalName = downloadFileName.replace(/\.png$/i, '.webp');
  }

  const a = document.createElement('a');
  a.href = finalUrl;
  a.download = finalName;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);

  if (shouldRevokeFinal) {
    window.setTimeout(() => URL.revokeObjectURL(finalUrl), 5000);
  }
}
