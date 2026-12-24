import { Fragment, useRef, useState } from 'react';
import { CheckCircle2, Code2, Eye, HelpCircle, RotateCcw, XCircle } from 'lucide-react';
import type { CodeBlank, CodeSnippet } from '../types/study';
import type { BlankGradeResult } from '../utils/blankGrading';

interface CodeFillBlankBlockProps {
  questionId: string;
  snippet: CodeSnippet;
  blanks: CodeBlank[];
  values: Record<string, string>;
  grade: BlankGradeResult;
  submitted: boolean;
  showGraded: boolean;
  locked: boolean;
  capturing: boolean;
  mode: 'instant' | 'exam';
  onChangeBlank: (blankId: string, value: string) => void;
  onSubmit: () => void;
  onRedo: () => void;
  onRevealAnswer: () => void;
}

const LANG_LABELS: Record<CodeSnippet['language'], string> = {
  matlab: 'MATLAB',
  r: 'R',
  latex: 'LaTeX',
};

export function CodeFillBlankBlock({
  questionId,
  snippet,
  blanks,
  values,
  grade,
  submitted,
  showGraded,
  locked,
  capturing,
  mode,
  onChangeBlank,
  onSubmit,
  onRedo,
  onRevealAnswer,
}: CodeFillBlankBlockProps) {
  const [showHints, setShowHints] = useState(false);
  const inputRefs = useRef<Record<string, HTMLInputElement | null>>({});

  const lines = snippet.template.split(/\r?\n/);
  const blankByIndex = new Map<number, CodeBlank>();
  blanks.forEach((b, idx) => blankByIndex.set(idx + 1, b));

  const renderLineTokens = (line: string, lineIdx: number) => {
    const parts = line.split(/(___BLANK_\d+___)/g);
    return parts.map((part, pIdx) => {
      const m = part.match(/^___BLANK_(\d+)___$/);
      if (!m) {
        return <Fragment key={`${lineIdx}-${pIdx}`}>{part}</Fragment>;
      }
      const num = Number(m[1]);
      const blank = blankByIndex.get(num);
      if (!blank) {
        return <Fragment key={`${lineIdx}-${pIdx}`}>{part}</Fragment>;
      }
      const val = values[blank.id] || '';
      const isRight = grade.perBlank[blank.id];
      const visualGraded = showGraded && !capturing;

      if (capturing) {
        return (
          <span
            key={`${lineIdx}-${pIdx}`}
            className={
              val.trim()
                ? 'code-blank-capture code-blank-capture--filled mono'
                : 'code-blank-capture mono'
            }
          >
            {val.trim() ? val : `空 ${num}`}
          </span>
        );
      }

      const widthCh = Math.max(12, Math.min(44, Math.max(val.length, (blank.placeholder || '').length, 8) + 3));
      let inputCls = 'code-blank-input mono';
      if (visualGraded) {
        inputCls += isRight ? ' code-blank-input--ok' : ' code-blank-input--err';
      } else if (val.trim()) {
        inputCls += ' code-blank-input--filled';
      }

      return (
        <span key={`${lineIdx}-${pIdx}`} className="code-blank-slot">
          <span className="code-blank-tag mono">空{num}</span>
          <input
            ref={(el) => {
              inputRefs.current[blank.id] = el;
            }}
            type="text"
            className={inputCls}
            style={{ width: `${widthCh}ch` }}
            value={val}
            disabled={locked}
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="off"
            spellCheck={false}
            aria-label={blank.label || `空 ${num}`}
            placeholder={blank.placeholder || `填写空 ${num}`}
            onChange={(e) => onChangeBlank(blank.id, e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                const nextBlank = blankByIndex.get(num + 1);
                if (nextBlank && inputRefs.current[nextBlank.id]) {
                  inputRefs.current[nextBlank.id]?.focus();
                } else if (!locked && mode === 'instant' && grade.filled > 0) {
                  onSubmit();
                }
              }
            }}
          />
          {visualGraded &&
            (isRight ? (
              <CheckCircle2 size={14} className="code-blank-icon code-blank-icon--ok" aria-hidden="true" />
            ) : (
              <XCircle size={14} className="code-blank-icon code-blank-icon--err" aria-hidden="true" />
            ))}
        </span>
      );
    });
  };

  return (
    <div className="code-blank-wrap" data-question-id={questionId}>
      <div className="code-blank-card">
        <div className="code-blank-card__head">
          <div className="code-blank-card__file">
            <Code2 size={14} aria-hidden="true" />
            <span className="badge badge--ink mono">{LANG_LABELS[snippet.language]}</span>
            <span className="mono code-blank-card__path">{snippet.filePath}</span>
          </div>
          {!capturing && blanks.some((b) => b.hint) && (
            <button
              type="button"
              className="btn btn--ghost btn--xs"
              data-capture-ignore="true"
              onClick={() => setShowHints((v) => !v)}
            >
              <HelpCircle size={13} aria-hidden="true" />
              <span>{showHints ? '隐藏填空提示' : '查看填空提示'}</span>
            </button>
          )}
        </div>

        <div className="code-blank-card__body" role="region" aria-label="代码填空作答区">
          {lines.map((line, idx) => (
            <div key={idx} className="code-blank-line">
              <span className="code-blank-lno mono" aria-hidden="true">
                {idx + 1}
              </span>
              <span className="code-blank-code mono">{renderLineTokens(line, idx)}</span>
            </div>
          ))}
        </div>

        {capturing ? (
          <div className="capture-answer-strip">
            <strong>我的填空作答：</strong>
            {blanks.map((b, idx) => {
              const val = (values[b.id] || '').trim();
              return (
                <span key={b.id} className="capture-answer-chip mono">
                  空{idx + 1}: {val || '未填'}
                </span>
              );
            })}
          </div>
        ) : (
          <div className="code-blank-legend" data-capture-ignore="true">
            {blanks.map((b, idx) => (
              <div key={b.id} className="code-blank-legend__item">
                <span className="badge badge--xs mono">空 {idx + 1}</span>
                <span>{b.label}</span>
                {showHints && b.hint && <span className="code-blank-hint">提示：{b.hint}</span>}
              </div>
            ))}
          </div>
        )}
      </div>

      {!capturing && (
        <div className="code-blank-actions" data-capture-ignore="true">
          {mode === 'instant' && !submitted && (
            <button
              type="button"
              className="btn btn--primary btn--sm"
              disabled={grade.filled === 0}
              onClick={onSubmit}
            >
              提交代码填空判分（已填 {grade.filled}/{grade.total}）
            </button>
          )}

          {locked && (
            <div className="option-lock-bar" role="status">
              <span className={grade.allCorrect ? 'badge badge--success' : 'badge badge--error'}>
                {grade.allCorrect
                  ? `全部 ${grade.total} 空填写正确`
                  : `答对 ${grade.correctCount}/${grade.total} 空，已加入错题`}
              </span>
              <button type="button" className="btn btn--ghost btn--xs" onClick={onRedo}>
                <RotateCcw size={13} aria-hidden="true" />
                <span>清空重填</span>
              </button>
            </div>
          )}

          {!showGraded && (
            <button type="button" className="btn btn--ghost btn--sm" onClick={onRevealAnswer}>
              <Eye size={14} aria-hidden="true" />
              <span>提前查看标准填空与解析</span>
            </button>
          )}

          {showGraded && (
            <div className="code-blank-keys">
              {blanks.map((b, idx) => {
                const ok = grade.perBlank[b.id];
                return (
                  <div key={b.id} className="code-blank-keys__row">
                    <span className={`badge badge--xs mono ${ok ? 'badge--success' : 'badge--error'}`}>
                      空 {idx + 1} {ok ? '✓' : '✕'}
                    </span>
                    <span className="code-blank-keys__label">{b.label}</span>
                    <code className="inline-code mono">{b.acceptedAnswers[0]}</code>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
