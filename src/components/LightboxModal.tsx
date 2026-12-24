import { useEffect, useState } from 'react';
import { BookOpen, Download, X } from 'lucide-react';
import type { EvidenceItem } from '../types/study';
import {
  buildEvidenceDownloadName,
  downloadDecryptedEvidenceImage,
} from '../utils/evidenceDownload';
import { EncryptedImage } from './EncryptedImage';
import { RichMathMarkdown } from './RichMathMarkdown';

interface LightboxModalProps {
  item: EvidenceItem | null;
  onClose: () => void;
}

export function LightboxModal({ item, onClose }: LightboxModalProps) {
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    if (!item) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [item, onClose]);

  if (!item) return null;

  const handleDownload = async () => {
    if (!item.imageUrl || downloading) return;
    setDownloading(true);
    try {
      const fname = buildEvidenceDownloadName(item.imageUrl, item.docCode, item.page);
      await downloadDecryptedEvidenceImage(item.imageUrl, fname);
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="modal-scrim" onClick={onClose}>
      <div
        className="panel panel--framed lightbox-card"
        role="dialog"
        aria-modal="true"
        aria-label={`${item.docTitle} 第 ${item.page} 页高清高亮截图`}
        onClick={(e) => e.stopPropagation()}
      >
        <header className="lightbox-card__head">
          <div className="lightbox-card__info">
            <BookOpen size={16} aria-hidden="true" />
            <strong>{item.docTitle}</strong>
            <span className="mono meta-chip">
              第 {item.page} / {item.totalPages} 页
            </span>
            {item.section && <span className="meta-chip">{item.section}</span>}
          </div>
          <div className="lightbox-card__actions">
            {item.imageUrl && (
              <button
                type="button"
                className="btn btn--secondary btn--xs"
                disabled={downloading}
                onClick={() => void handleDownload()}
              >
                <Download size={13} aria-hidden="true" />
                <span>{downloading ? '正在导出…' : '下载原图'}</span>
              </button>
            )}
            <button
              type="button"
              className="icon-btn icon-btn--sm"
              aria-label="关闭高清截图弹窗"
              onClick={onClose}
            >
              <X size={16} aria-hidden="true" />
            </button>
          </div>
        </header>

        <div className="lightbox-card__stage">
          <EncryptedImage
            src={item.imageUrl}
            alt={`${item.docTitle} 第 ${item.page} 页高亮截图`}
            className="lightbox-card__img"
            eager
          />
        </div>

        <footer className="lightbox-card__foot">
          <div className="lightbox-card__quote-label">引用原文</div>
          <p className="lightbox-card__quote">{item.quote}</p>
          {item.whyRelevant && (
            <p className="lightbox-card__why">
              <RichMathMarkdown content={item.whyRelevant} inline />
            </p>
          )}
        </footer>
      </div>
    </div>
  );
}
