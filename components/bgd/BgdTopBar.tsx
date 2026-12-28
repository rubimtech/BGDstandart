'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Box } from 'lucide-react';

export interface BgdTopBarProps {
  rightSlot?: React.ReactNode;
}

const NAV_ITEMS = [
  { href: '/', label: 'Viewer' },
  { href: '/playground', label: 'Playground' },
  { href: '/compare', label: 'Compare' },
  { href: '/embed', label: 'Embed' },
  { href: '/integration-demo', label: 'Host Demo' },
] as const;

export function BgdTopBar({ rightSlot }: BgdTopBarProps) {
  const pathname = usePathname();

  return (
    <header className="flex h-12 shrink-0 items-center justify-between gap-4 border-b border-slate-200 bg-white px-4">
      {/* Left: Brand wordmark */}
      <Link
        href="/"
        className="flex shrink-0 items-center gap-2 whitespace-nowrap text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded"
      >
        <span className="flex h-6 w-6 items-center justify-center rounded bg-slate-900 text-white">
          <Box className="h-3.5 w-3.5" />
        </span>
        <span className="text-sm font-semibold tracking-tight">BGD</span>
        <span className="hidden font-mono text-[11px] text-slate-400 sm:inline">0.4</span>
      </Link>

      {/* Center: Primary route navigation */}
      <nav aria-label="Основная навигация" className="flex items-center gap-1 overflow-x-auto">
        {NAV_ITEMS.map((item) => {
          const isActive =
            item.href === '/'
              ? pathname === '/'
              : pathname === item.href || pathname.startsWith(`${item.href}/`);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`whitespace-nowrap shrink-0 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                isActive
                  ? 'bg-slate-100 text-slate-900'
                  : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
              }`}
            >
              {item.label}
            </Link>
          );
        })}
      </nav>

      {/* Right: Single contextual action slot */}
      <div className="flex shrink-0 items-center gap-2">{rightSlot}</div>
    </header>
  );
}
