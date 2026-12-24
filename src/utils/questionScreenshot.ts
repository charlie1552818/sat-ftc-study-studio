import { toBlob } from 'html-to-image';

const blobToDataUrlCache = new Map<string, string>();

async function blobUrlToDataUrl(blobUrl: string): Promise<string> {
  const cached = blobToDataUrlCache.get(blobUrl);
  if (cached) return cached;
  const res = await fetch(blobUrl);
  const blob = await res.blob();
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Failed to read image blob'));
    reader.readAsDataURL(blob);
  });
  blobToDataUrlCache.set(blobUrl, dataUrl);
  return dataUrl;
}

async function renderNodeToPngBlob(node: HTMLElement): Promise<Blob> {
  const imgs = Array.from(node.querySelectorAll('img'));
  const originals: Array<{ img: HTMLImageElement; src: string }> = [];

  for (const img of imgs) {
    const src = img.getAttribute('src') || '';
    if (src.startsWith('blob:')) {
      try {
        const dataUrl = await blobUrlToDataUrl(src);
        originals.push({ img, src });
        img.setAttribute('src', dataUrl);
      } catch {
        // leave original src if conversion fails
      }
    }
  }

  const rootStyle = getComputedStyle(document.documentElement);
  const bg = rootStyle.getPropertyValue('--color-canvas').trim() || '#FAF6EC';

  try {
    const blob = await toBlob(node, {
      cacheBust: false,
      pixelRatio: Math.min(2.5, Math.max(2, window.devicePixelRatio || 2)),
      backgroundColor: bg,
      filter: (el) => {
        if (el instanceof HTMLElement && el.dataset.captureIgnore === 'true') {
          return false;
        }
        return true;
      },
    });
    if (!blob) throw new Error('未能生成 PNG 图片数据');
    return blob;
  } finally {
    for (const { img, src } of originals) {
      img.setAttribute('src', src);
    }
  }
}

function downloadBlobFallback(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 6000);
}

export async function copyElementScreenshotToClipboard(
  prepareAndGetNode: () => Promise<HTMLElement | null>,
  cleanup: () => void,
  fallbackFileName: string,
): Promise<'copied' | 'downloaded'> {
  const buildBlobPromise = (async () => {
    try {
      const node = await prepareAndGetNode();
      if (!node) throw new Error('未找到题目截图区域');
      return await renderNodeToPngBlob(node);
    } finally {
      cleanup();
    }
  })();

  const supportsClipboardImage =
    typeof navigator !== 'undefined' &&
    Boolean(navigator.clipboard?.write) &&
    typeof ClipboardItem !== 'undefined';

  if (supportsClipboardImage) {
    try {
      // Pass Promise<Blob> directly inside user click gesture so Chrome/Safari/Edge preserve activation
      const item = new ClipboardItem({ 'image/png': buildBlobPromise });
      await navigator.clipboard.write([item]);
      return 'copied';
    } catch {
      // Fallback: wait for blob and try direct Blob write or download
      const blob = await buildBlobPromise;
      try {
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
        return 'copied';
      } catch {
        downloadBlobFallback(blob, fallbackFileName);
        return 'downloaded';
      }
    }
  }

  const blob = await buildBlobPromise;
  downloadBlobFallback(blob, fallbackFileName);
  return 'downloaded';
}
