import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'BGD Core — BIM Geometry Definition Viewer & Playground',
  description:
    'Декларативная спецификация параметрических CAD/BIM-объектов BGD (0.1 / 0.2): Viewer, Format Playground, канонический IR, Three.js CSG-адаптер и Embed SDK.',
  openGraph: {
    title: 'BGD Core — BIM Geometry Definition Viewer & Playground',
    description:
      'Декларативная спецификация параметрических CAD/BIM-объектов BGD (0.1 / 0.2): Viewer, Format Playground, канонический IR, Three.js CSG-адаптер и Embed SDK.',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'BGD Core — BIM Geometry Definition Viewer & Playground',
    description:
      'Декларативная спецификация параметрических CAD/BIM-объектов BGD (0.1 / 0.2): Viewer, Format Playground, канонический IR, Three.js CSG-адаптер и Embed SDK.',
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ru">
      <body
        suppressHydrationWarning
        className="font-sans antialiased bg-slate-50 text-slate-900 selection:bg-blue-100 selection:text-blue-900"
      >
        {children}
      </body>
    </html>
  );
}
