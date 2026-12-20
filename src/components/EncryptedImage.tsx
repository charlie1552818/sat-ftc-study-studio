import { useEffect, useRef, useState } from 'react';
import { fetchAndDecryptImageUrl } from '../utils/cryptoVault';

interface EncryptedImageProps {
  src: string;
  alt: string;
  className?: string;
  width?: number;
  height?: number;
  eager?: boolean;
  fetchPriority?: 'high' | 'low' | 'auto';
}

export function EncryptedImage({
  src,
  alt,
  className,
  width,
  height,
  eager = false,
  fetchPriority,
}: EncryptedImageProps) {
  const hostRef = useRef<HTMLSpanElement | null>(null);
  const [shouldLoad, setShouldLoad] = useState(eager);
  const [blobUrl, setBlobUrl] = useState<string | null>(() => (src.endsWith('.enc') ? null : src));
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [retryCount, setRetryCount] = useState(0);

  useEffect(() => {
    if (eager) {
      setShouldLoad(true);
      return;
    }
    const el = hostRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setShouldLoad(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setShouldLoad(true);
          observer.disconnect();
        }
      },
      { rootMargin: '320px 0px' },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [eager, src]);

  useEffect(() => {
    if (!shouldLoad) return;
    let active = true;
    setErrorMsg(null);
    if (!src.endsWith('.enc')) {
      setBlobUrl(src);
      return;
    }
    setBlobUrl(null);
    fetchAndDecryptImageUrl(src)
      .then((url) => {
        if (active) setBlobUrl(url);
      })
      .catch((err) => {
        if (active) {
          setErrorMsg(err instanceof Error ? err.message : '加密截图解密失败');
        }
      });
    return () => {
      active = false;
    };
  }, [src, shouldLoad, retryCount]);

  if (blobUrl) {
    return (
      <img
        src={blobUrl}
        alt={alt}
        width={width}
        height={height}
        fetchPriority={fetchPriority}
        className={className}
      />
    );
  }

  return (
    <span ref={hostRef} className="enc-img-placeholder">
      {errorMsg ? (
        <span className="enc-img-placeholder__err">
          <span>{errorMsg}</span>
          <span
            role="button"
            tabIndex={0}
            className="enc-img-retry"
            onClick={(e) => {
              e.stopPropagation();
              setRetryCount((n) => n + 1);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                e.stopPropagation();
                setRetryCount((n) => n + 1);
              }
            }}
          >
            重试解密
          </span>
        </span>
      ) : (
        <span>正在本地解密原文高亮截图…</span>
      )}
    </span>
  );
}
