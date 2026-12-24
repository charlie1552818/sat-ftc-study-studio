import { useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { Check, ChevronDown, ChevronLeft, ChevronRight, HelpCircle, Search, X } from 'lucide-react';
import type { StudyPaper } from '../types/study';

export function ProgressRing({
  value,
  max,
  size = 22,
  strokeWidth = 2.6,
  ariaLabel,
}: {
  value: number;
  max: number;
  size?: number;
  strokeWidth?: number;
  ariaLabel?: string;
}) {
  const pct = max > 0 ? Math.max(0, Math.min(1, value / max)) : 0;
  const r = (size - strokeWidth) / 2;
  const c = 2 * Math.PI * r;
  const offset = c * (1 - pct);
  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      className="progress-ring"
      aria-label={ariaLabel}
      role={ariaLabel ? 'img' : undefined}
      aria-hidden={ariaLabel ? undefined : true}
    >
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        stroke="var(--color-border-strong)"
        strokeWidth={strokeWidth}
      />
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        stroke="var(--color-accent)"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeDasharray={c}
        strokeDashoffset={offset}
        transform={`rotate(-90 ${size / 2} ${size / 2})`}
      />
    </svg>
  );
}

export function UsageTipPopover({
  label = '使用说明',
  summary,
  meta,
}: {
  label?: string;
  summary: string;
  meta?: string;
}) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div className="tip-popover-wrap" ref={wrapRef}>
      <button
        type="button"
        className="btn btn--ghost btn--sm"
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={() => setOpen((v) => !v)}
      >
        <HelpCircle size={15} aria-hidden="true" />
        <span>{label}</span>
      </button>

      {open && (
        <div className="tip-popover" role="dialog" aria-label={label}>
          <div className="tip-popover__head">
            <strong>快速上手</strong>
            <button
              type="button"
              className="icon-btn icon-btn--xs"
              aria-label="关闭使用说明"
              onClick={() => setOpen(false)}
            >
              <X size={14} aria-hidden="true" />
            </button>
          </div>
          <p className="tip-popover__body">{summary}</p>
          {meta && <div className="tip-popover__meta num">{meta}</div>}
        </div>
      )}
    </div>
  );
}

export function ScrollStrip({
  children,
  className = '',
  role,
  ariaLabel,
}: {
  children: ReactNode;
  className?: string;
  role?: string;
  ariaLabel?: string;
}) {
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const [fadeLeft, setFadeLeft] = useState(false);
  const [fadeRight, setFadeRight] = useState(false);

  useEffect(() => {
    const el = scrollerRef.current;
    if (!el) return;
    const update = () => {
      setFadeLeft(el.scrollLeft > 4);
      setFadeRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
    };
    update();
    const raf = window.requestAnimationFrame(update);
    el.addEventListener('scroll', update, { passive: true });
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => {
      window.cancelAnimationFrame(raf);
      el.removeEventListener('scroll', update);
      ro.disconnect();
    };
  }, [children]);

  const scrollByStep = (dir: number) => {
    const el = scrollerRef.current;
    if (!el) return;
    const step = Math.max(200, Math.round(el.clientWidth * 0.65));
    el.scrollBy({ left: dir * step, behavior: 'smooth' });
  };

  return (
    <div className={`scroll-strip ${className}`}>
      {fadeLeft && (
        <button
          type="button"
          className="scroll-strip__arrow scroll-strip__arrow--left"
          aria-label="向左滚动"
          onClick={() => scrollByStep(-1)}
        >
          <ChevronLeft size={15} aria-hidden="true" />
        </button>
      )}
      <div ref={scrollerRef} className="scroll-strip__inner" role={role} aria-label={ariaLabel}>
        {children}
      </div>
      {fadeRight && (
        <button
          type="button"
          className="scroll-strip__arrow scroll-strip__arrow--right"
          aria-label="向右滚动"
          onClick={() => scrollByStep(1)}
        >
          <ChevronRight size={15} aria-hidden="true" />
        </button>
      )}
    </div>
  );
}

export function PaperCombobox({
  papers,
  selectedPaperId,
  paperRounds,
  onSelectPaper,
}: {
  papers: StudyPaper[];
  selectedPaperId: number;
  paperRounds?: Record<number, number>;
  onSelectPaper: (id: number) => void;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const selectedPaper = papers.find((p) => p.id === selectedPaperId) || papers[0];
  const selectedRound = selectedPaper ? paperRounds?.[selectedPaper.id] || 1 : 1;

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    window.addEventListener('keydown', onKey);
    window.setTimeout(() => inputRef.current?.focus(), 20);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const grouped = useMemo(() => {
    const kw = query.trim().toLowerCase();
    const groups: Array<{ label: string; items: StudyPaper[] }> = [
      { label: '主论文分章与全九图 M01–M08', items: [] },
      { label: '术语与符号出处图 T01–T04, S01–S03', items: [] },
      { label: 'MATLAB 仿真与 R 绘图代码 C01–C08', items: [] },
      { label: '参考文献逐篇卷 R01–R44', items: [] },
    ];
    for (const p of papers) {
      if (
        kw &&
        !`${p.code} ${p.title} ${p.subtitle} ${p.authors} ${p.venue} ${p.themeTag || ''}`
          .toLowerCase()
          .includes(kw)
      ) {
        continue;
      }
      if (p.group === 'manuscript') groups[0].items.push(p);
      else if (p.group === 'terminology') groups[1].items.push(p);
      else if (p.group === 'code') groups[2].items.push(p);
      else groups[3].items.push(p);
    }
    return groups.filter((g) => g.items.length > 0);
  }, [papers, query]);

  return (
    <div className="combobox" ref={wrapRef}>
      <button
        type="button"
        className="combobox__trigger"
        role="combobox"
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-label="选择套卷"
        onClick={() => setOpen((v) => !v)}
      >
        <div className="combobox__value">
          <span className="combobox__title">
            {selectedPaper ? `${selectedPaper.code} · ${selectedPaper.title}` : '选择论文套卷'}
          </span>
          {selectedPaper && (
            <span className="combobox__meta num">
              {selectedPaper.authors} · {selectedPaper.questionCount} 题 · 选择 {selectedPaper.mcqCount}
              {(selectedPaper.blankCount || 0) > 0 ? ` + 填空 ${selectedPaper.blankCount}` : ''}
              {selectedPaper.openCount > 0 ? ` + 解答 ${selectedPaper.openCount}` : ''} · 第 {selectedRound} 轮
            </span>
          )}
        </div>
        <ChevronDown
          size={16}
          aria-hidden="true"
          className={open ? 'combobox__chev combobox__chev--open' : 'combobox__chev'}
        />
      </button>

      {open && (
        <div className="combobox__panel" role="listbox" aria-label={`全部 ${papers.length} 套论文与文献题库`}>
          <div className="combobox__search">
            <Search size={14} aria-hidden="true" />
            <input
              ref={inputRef}
              type="search"
              className="combobox__input"
              placeholder="搜索卷号、论文标题、作者或期刊..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            {query && (
              <button
                type="button"
                className="icon-btn icon-btn--xs"
                aria-label="清空搜索"
                onClick={() => setQuery('')}
              >
                <X size={13} aria-hidden="true" />
              </button>
            )}
          </div>
          <div className="combobox__list">
            {grouped.length === 0 ? (
              <div className="combobox__empty">未找到匹配的论文套卷</div>
            ) : (
              grouped.map((g) => (
                <div key={g.label} className="combobox__group">
                  <div className="combobox__group-label">
                    <span>{g.label}</span>
                    <span className="num">{g.items.length} 卷</span>
                  </div>
                  {g.items.map((p) => {
                    const active = p.id === selectedPaperId;
                    const round = paperRounds?.[p.id] || 1;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        role="option"
                        aria-selected={active}
                        className={active ? 'combobox__opt combobox__opt--active' : 'combobox__opt'}
                        onClick={() => {
                          onSelectPaper(p.id);
                          setOpen(false);
                          setQuery('');
                        }}
                      >
                        <div className="combobox__opt-main">
                          <span className="combobox__opt-title">
                            <span className="combobox__opt-id mono">{p.code}</span>
                            <span>{p.title}</span>
                          </span>
                          <span className="combobox__opt-sub num">
                            {p.authors} · {p.questionCount} 题 · 选择 {p.mcqCount}
                            {(p.blankCount || 0) > 0 ? ` + 填空 ${p.blankCount}` : ''}
                            {p.openCount > 0 ? ` + 解答 ${p.openCount}` : ''} · 第 {round} 轮
                          </span>
                        </div>
                        {active && <Check size={15} aria-hidden="true" />}
                      </button>
                    );
                  })}
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export function ToggleSwitch({
  checked,
  onChange,
  label,
  id,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  id?: string;
}) {
  return (
    <label className="switch-field" htmlFor={id}>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        className={checked ? 'switch switch--on' : 'switch'}
        onClick={() => onChange(!checked)}
      >
        <span className="switch__thumb" />
      </button>
      <span>{label}</span>
    </label>
  );
}

export function MobileSheet({
  open,
  title,
  onClose,
  children,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="sheet-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="sheet-panel">
        <header className="sheet-panel__head">
          <strong>{title}</strong>
          <button type="button" className="icon-btn" aria-label={`关闭${title}`} onClick={onClose}>
            <X size={18} aria-hidden="true" />
          </button>
        </header>
        <div className="sheet-panel__body">{children}</div>
      </div>
    </div>
  );
}

export function ToastNotice({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <div className="toast-notice" role="status" aria-live="polite">
      <Check size={15} aria-hidden="true" />
      <span>{message}</span>
    </div>
  );
}

/** ds-exam-studio style monochrome geometric satellite dynamics mark */
export function BrandMarkIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <g transform="rotate(-45 10 10)">
        <rect x="1.5" y="7.8" width="4.1" height="4.4" stroke="currentColor" strokeWidth="1.8" />
        <rect x="14.4" y="7.8" width="4.1" height="4.4" stroke="currentColor" strokeWidth="1.8" />
        <path d="M5.6 10H7.7M12.3 10H14.4" stroke="currentColor" strokeWidth="1.8" />
        <rect x="7.5" y="7.5" width="5" height="5" fill="currentColor" />
        <polygon points="8.7,12 11.3,12 12.6,15.7 7.4,15.7" fill="currentColor" />
      </g>
      <path d="M8.5 20.5 A14 14 0 0 0 20.5 8.5" stroke="currentColor" strokeWidth="2" strokeLinecap="square" />
    </svg>
  );
}
