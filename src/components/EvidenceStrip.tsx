import { useState } from 'react';
import { BookOpen, Download, Maximize2, Quote } from 'lucide-react';
import type { EvidenceItem } from '../types/study';
import {
  buildEvidenceDownloadName,
  downloadDecryptedEvidenceImage,
} from '../utils/evidenceDownload';
import { EncryptedImage } from './EncryptedImage';
import { RichMathMarkdown } from './RichMathMarkdown';

interface EvidenceStripProps {
  questionId: string;
  evidence: EvidenceItem[];
  showImages: boolean;
  eagerFirst?: boolean;
  onZoomImage: (item: EvidenceItem) => void;
}

export function EvidenceStrip({
  questionId,
  evidence,
  showImages,
  eagerFirst = false,
  onZoomImage,
}: EvidenceStripProps) {
  const [downloadingIdx, setDownloadingIdx] = useState<number | null>(null);

  if (!evidence || evidence.length === 0) return null;

  const handleDownload = async (ev: EvidenceItem, idx: number) => {
    if (!ev.imageUrl || downloadingIdx !== null) return;
    setDownloadingIdx(idx);
    try {
      const fname = buildEvidenceDownloadName(ev.imageUrl, ev.docCode, ev.page);
      await downloadDecryptedEvidenceImage(ev.imageUrl, fname);
    } finally {
      setDownloadingIdx(null);
    }
  };

  return (
    <div className="evidence-band" aria-label="原文引用与高亮截图佐证">
      <div className="evidence-band__head">
        <div className="evidence-band__title">
          <BookOpen size={14} aria-hidden="true" />
          <span>原文引用与 PDF 高亮截图</span>
        </div>
        <span className="mono evidence-band__count">{evidence.length} 处原页佐证</span>
      </div>

      <div className="evidence-list">
        {evidence.map((ev, idx) => (
          <div key={`${questionId}-ev-${idx}`} className="evidence-entry">
            <div className="evidence-entry__meta">
              <span
                className={
                  ev.sourceKind === 'reference'
                    ? 'source-pill source-pill--ref'
                    : ev.sourceKind === 'terminology'
                      ? 'source-pill source-pill--term'
                      : 'source-pill source-pill--main'
                }
              >
                {ev.sourceKind === 'manuscript'
                  ? '重写主稿与报告'
                  : ev.sourceKind === 'terminology'
                    ? `术语与符号出处图 ${ev.docCode}`
                    : ev.sourceKind === 'code'
                      ? '源码与报告对照'
                      : `参考文献 ${ev.docCode}`}
              </span>
              <span className="evidence-entry__doc">{ev.docTitle}</span>
              <span className="mono evidence-entry__page">
                第 {ev.page} / {ev.totalPages} 页
              </span>
              {ev.section && <span className="meta-chip">{ev.section}</span>}
              {ev.imageUrl && (
                <button
                  type="button"
                  className="btn btn--secondary btn--xs evidence-download-btn"
                  disabled={downloadingIdx === idx}
                  onClick={() => void handleDownload(ev, idx)}
                >
                  <Download size={12} aria-hidden="true" />
                  <span>{downloadingIdx === idx ? '正在导出…' : '下载原图'}</span>
                </button>
              )}
            </div>

            <blockquote className="evidence-quote">
              <div className="evidence-quote__label">
                <Quote size={12} aria-hidden="true" />
                <span>引用原文</span>
              </div>
              <p className="evidence-quote__text">{ev.quote}</p>
            </blockquote>

            {ev.whyRelevant && (
              <div className="evidence-why">
                <strong>对应关系：</strong>
                <RichMathMarkdown content={ev.whyRelevant} inline />
              </div>
            )}

            {showImages && ev.imageUrl && (
              <div className="evidence-figure">
                <button
                  type="button"
                  className="evidence-figure__btn"
                  onClick={() => onZoomImage(ev)}
                  aria-label={`放大查看 ${ev.docTitle} 第 ${ev.page} 页高亮原文截图`}
                >
                  <EncryptedImage
                    src={ev.imageUrl}
                    alt={`${ev.docTitle} 第 ${ev.page} 页原文高亮截图`}
                    width={ev.imageWidth || undefined}
                    height={ev.imageHeight || undefined}
                    eager={eagerFirst && idx === 0}
                    fetchPriority={eagerFirst && idx === 0 ? 'high' : undefined}
                    className="evidence-figure__img"
                  />
                  <span className="evidence-figure__zoom">
                    <Maximize2 size={13} aria-hidden="true" />
                    <span>点击放大原页高亮截图</span>
                  </span>
                </button>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
