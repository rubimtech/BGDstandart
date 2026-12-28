'use client';

import React, { useMemo, useRef } from 'react';

export interface BgdLightweightJsonEditorProps {
  value: string;
  onChange: (nextValue: string) => void;
  readOnly?: boolean;
  errorLine?: number | null;
  ariaLabel?: string;
}

interface JsonToken {
  text: string;
  className?: string;
}

function tokenizeJsonLine(line: string): JsonToken[] {
  const tokens: JsonToken[] = [];
  const pattern = /"(?:\\.|[^"\\])*"(\s*:)?|\b(?:true|false|null)\b|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = pattern.exec(line)) !== null) {
    if (match.index > lastIndex) {
      tokens.push({ text: line.slice(lastIndex, match.index) });
    }
    const raw = match[0];
    if (match[1]) {
      tokens.push({ text: raw, className: 'font-medium text-sky-700' });
    } else if (raw.startsWith('"')) {
      tokens.push({ text: raw, className: 'text-emerald-700' });
    } else if (raw === 'true' || raw === 'false' || raw === 'null') {
      tokens.push({ text: raw, className: 'font-medium text-violet-700' });
    } else {
      tokens.push({ text: raw, className: 'text-amber-700' });
    }
    lastIndex = match.index + raw.length;
  }

  if (lastIndex < line.length) {
    tokens.push({ text: line.slice(lastIndex) });
  }
  return tokens;
}

/**
 * Lightweight zero-Monaco JSON editor using safe React JSX token rendering (no innerHTML).
 * Exported as an optional module so compact embedded viewers stay lightweight.
 */
export function BgdLightweightJsonEditor({
  value,
  onChange,
  readOnly = false,
  errorLine = null,
  ariaLabel = 'Редактор BGD JSON',
}: BgdLightweightJsonEditorProps) {
  const preRef = useRef<HTMLPreElement | null>(null);
  const gutterRef = useRef<HTMLDivElement | null>(null);

  const lines = useMemo(() => value.split('\n'), [value]);
  const tokenizedLines = useMemo(() => lines.map(tokenizeJsonLine), [lines]);

  const handleScroll = (e: React.UIEvent<HTMLTextAreaElement>): void => {
    const { scrollTop, scrollLeft } = e.currentTarget;
    if (preRef.current) {
      preRef.current.scrollTop = scrollTop;
      preRef.current.scrollLeft = scrollLeft;
    }
    if (gutterRef.current) {
      gutterRef.current.scrollTop = scrollTop;
    }
  };

  return (
    <div className="relative flex h-full w-full overflow-hidden rounded-md border border-slate-200 bg-white font-mono text-[12px] leading-[1.55]">
      <div
        ref={gutterRef}
        aria-hidden="true"
        className="w-11 shrink-0 select-none overflow-hidden border-r border-slate-200 bg-slate-50 py-2.5 pr-2 text-right tabular-nums text-slate-400"
      >
        {lines.map((_, idx) => {
          const lineNum = idx + 1;
          const isErr = errorLine === lineNum;
          return (
            <div key={lineNum} className={isErr ? '-mr-1 bg-red-100 pr-1 font-semibold text-red-700' : ''}>
              {lineNum}
            </div>
          );
        })}
      </div>

      <div className="relative flex-1 overflow-hidden">
        <pre
          ref={preRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 m-0 overflow-hidden whitespace-pre p-2.5 text-slate-800"
        >
          {tokenizedLines.map((tokens, lineIdx) => {
            const isErr = errorLine === lineIdx + 1;
            return (
              <div key={lineIdx} className={isErr ? 'bg-red-50/90' : ''}>
                {tokens.length === 0
                  ? ' '
                  : tokens.map((tok, tIdx) => (
                      <span key={tIdx} className={tok.className}>
                        {tok.text}
                      </span>
                    ))}
              </div>
            );
          })}
        </pre>

        <textarea
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onScroll={handleScroll}
          readOnly={readOnly}
          spellCheck={false}
          autoCapitalize="off"
          autoCorrect="off"
          aria-label={ariaLabel}
          className="relative z-10 h-full w-full resize-none overflow-auto whitespace-pre bg-transparent p-2.5 font-mono text-[12px] leading-[1.55] text-transparent caret-slate-900 selection:bg-blue-200/60 focus:outline-none"
        />
      </div>
    </div>
  );
}
