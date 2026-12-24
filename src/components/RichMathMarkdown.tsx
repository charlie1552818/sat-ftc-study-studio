import katex from 'katex';
import { Fragment, useMemo } from 'react';

function renderKatexHtml(tex: string, displayMode: boolean): string {
  try {
    return katex.renderToString(tex, {
      displayMode,
      throwOnError: false,
      strict: 'ignore',
    });
  } catch {
    return tex;
  }
}

interface InlinePart {
  kind: 'text' | 'math' | 'bold' | 'code';
  value: string;
}

function tokenizeInline(line: string): InlinePart[] {
  const parts: InlinePart[] = [];
  const re = /(`[^`\n]+?`|\$[^$\n]+?\$|\*\*[^*\n]+?\*\*)/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(line)) !== null) {
    if (m.index > last) {
      parts.push({ kind: 'text', value: line.slice(last, m.index) });
    }
    const tok = m[0];
    if (tok.startsWith('$') && tok.endsWith('$')) {
      parts.push({ kind: 'math', value: tok.slice(1, -1) });
    } else if (tok.startsWith('**') && tok.endsWith('**')) {
      parts.push({ kind: 'bold', value: tok.slice(2, -2) });
    } else if (tok.startsWith('`') && tok.endsWith('`')) {
      parts.push({ kind: 'code', value: tok.slice(1, -1) });
    }
    last = m.index + tok.length;
  }
  if (last < line.length) {
    parts.push({ kind: 'text', value: line.slice(last) });
  }
  return parts;
}

function renderInlineNodes(text: string) {
  return tokenizeInline(text).map((part, idx) => {
    if (part.kind === 'math') {
      return (
        <span
          key={idx}
          className="math-inline"
          dangerouslySetInnerHTML={{ __html: renderKatexHtml(part.value, false) }}
        />
      );
    }
    if (part.kind === 'bold') {
      return <strong key={idx}>{renderInlineNodes(part.value)}</strong>;
    }
    if (part.kind === 'code') {
      return (
        <code key={idx} className="inline-code">
          {part.value}
        </code>
      );
    }
    return <Fragment key={idx}>{part.value}</Fragment>;
  });
}

type BlockNode =
  | { kind: 'code-block'; lang: string; code: string }
  | { kind: 'display-math'; tex: string }
  | { kind: 'heading'; text: string }
  | { kind: 'ol'; items: string[] }
  | { kind: 'ul'; items: string[] }
  | { kind: 'p'; text: string };

function parseNonCodeBlocks(chunk: string, blocks: BlockNode[]): void {
  const segments = chunk.split(/(\$\$[\s\S]*?\$\$)/g);

  for (const seg of segments) {
    if (!seg) continue;
    if (seg.startsWith('$$') && seg.endsWith('$$')) {
      blocks.push({ kind: 'display-math', tex: seg.slice(2, -2).trim() });
      continue;
    }

    const lines = seg.split(/\r?\n/);
    let i = 0;
    while (i < lines.length) {
      const raw = lines[i];
      const trimmed = raw.trim();
      if (!trimmed) {
        i++;
        continue;
      }

      if (/^#{1,4}\s+/.test(trimmed)) {
        blocks.push({ kind: 'heading', text: trimmed.replace(/^#{1,4}\s+/, '') });
        i++;
        continue;
      }

      if (/^\d+\.\s+/.test(trimmed)) {
        const items: string[] = [];
        while (i < lines.length) {
          const t = lines[i].trim();
          if (/^\d+\.\s+/.test(t)) {
            items.push(t.replace(/^\d+\.\s+/, ''));
            i++;
          } else if (
            t &&
            !/^#{1,4}\s+/.test(t) &&
            !/^\s*[-*]\s+/.test(t) &&
            items.length > 0 &&
            /^\s{2,}/.test(lines[i])
          ) {
            items[items.length - 1] += ' ' + t;
            i++;
          } else {
            break;
          }
        }
        blocks.push({ kind: 'ol', items });
        continue;
      }

      if (/^[-*]\s+/.test(trimmed)) {
        const items: string[] = [];
        while (i < lines.length) {
          const t = lines[i].trim();
          if (/^[-*]\s+/.test(t)) {
            items.push(t.replace(/^[-*]\s+/, ''));
            i++;
          } else {
            break;
          }
        }
        blocks.push({ kind: 'ul', items });
        continue;
      }

      const paraLines: string[] = [];
      while (i < lines.length) {
        const t = lines[i].trim();
        if (!t || /^#{1,4}\s+/.test(t) || /^\d+\.\s+/.test(t) || /^[-*]\s+/.test(t)) break;
        paraLines.push(t);
        i++;
      }
      if (paraLines.length > 0) {
        blocks.push({ kind: 'p', text: paraLines.join(' ') });
      }
    }
  }
}

function parseBlocks(markdown: string): BlockNode[] {
  const blocks: BlockNode[] = [];
  const safeMd = typeof markdown === 'string' ? markdown : '';
  const fenceRe = /```([a-zA-Z0-9_-]*)\r?\n([\s\S]*?)```/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = fenceRe.exec(safeMd)) !== null) {
    if (m.index > last) {
      parseNonCodeBlocks(safeMd.slice(last, m.index), blocks);
    }
    blocks.push({ kind: 'code-block', lang: m[1] || 'code', code: m[2].replace(/\r?\n$/, '') });
    last = m.index + m[0].length;
  }
  if (last < safeMd.length) {
    parseNonCodeBlocks(safeMd.slice(last), blocks);
  }
  return blocks;
}

interface RichMathMarkdownProps {
  content: string;
  inline?: boolean;
  className?: string;
}

export function RichMathMarkdown({ content, inline = false, className = '' }: RichMathMarkdownProps) {
  const blocks = useMemo(() => (inline ? null : parseBlocks(content)), [content, inline]);

  if (inline) {
    return (
      <span className={`rich-math-inline ${className}`}>
        {renderInlineNodes(typeof content === 'string' ? content : '')}
      </span>
    );
  }

  return (
    <div className={`rich-math ${className}`}>
      {blocks?.map((b, idx) => {
        if (b.kind === 'code-block') {
          return (
            <pre key={idx} className="rich-code-block">
              <code className="mono">{b.code}</code>
            </pre>
          );
        }
        if (b.kind === 'display-math') {
          return (
            <div
              key={idx}
              className="math-display"
              dangerouslySetInnerHTML={{ __html: renderKatexHtml(b.tex, true) }}
            />
          );
        }
        if (b.kind === 'heading') {
          return (
            <h4 key={idx} className="rich-math__h">
              {renderInlineNodes(b.text)}
            </h4>
          );
        }
        if (b.kind === 'ol') {
          return (
            <ol key={idx} className="rich-math__ol">
              {b.items.map((item, j) => (
                <li key={j}>{renderInlineNodes(item)}</li>
              ))}
            </ol>
          );
        }
        if (b.kind === 'ul') {
          return (
            <ul key={idx} className="rich-math__ul">
              {b.items.map((item, j) => (
                <li key={j}>{renderInlineNodes(item)}</li>
              ))}
            </ul>
          );
        }
        return (
          <p key={idx} className="rich-math__p">
            {renderInlineNodes(b.text)}
          </p>
        );
      })}
    </div>
  );
}
