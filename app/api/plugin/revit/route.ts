import fs from 'fs';
import path from 'path';
import JSZip from 'jszip';
import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

function addDirToZip(zip: JSZip, absDir: string, zipPrefix: string) {
  const entries = fs.readdirSync(absDir, { withFileTypes: true });
  for (const entry of entries) {
    if (entry.name === 'bin' || entry.name === 'obj' || entry.name === '.vs') continue;
    const fullPath = path.join(absDir, entry.name);
    const relZipPath = zipPrefix ? `${zipPrefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) {
      const sub = zip.folder(entry.name);
      if (sub) addDirToZip(sub, fullPath, '');
    } else if (entry.isFile()) {
      zip.file(relZipPath, fs.readFileSync(fullPath));
    }
  }
}

export async function GET() {
  try {
    const pluginRoot = path.join(process.cwd(), 'plugins', 'RuBIM.RevitPlugin');
    if (!fs.existsSync(pluginRoot)) {
      return NextResponse.json(
        { error: 'Исходники плагина RuBIM.RevitPlugin не найдены' },
        { status: 404 }
      );
    }

    const zip = new JSZip();
    addDirToZip(zip, pluginRoot, '');
    const buf = await zip.generateAsync({
      type: 'nodebuffer',
      compression: 'DEFLATE',
      compressionOptions: { level: 6 },
    });

    return new NextResponse(new Uint8Array(buf), {
      status: 200,
      headers: {
        'Content-Type': 'application/zip',
        'Content-Disposition': 'attachment; filename="RuBIM.RevitPlugin-Nice3point.zip"',
        'Content-Length': String(buf.length),
        'Cache-Control': 'no-store',
      },
    });
  } catch (err) {
    console.error('Ошибка упаковки плагина Revit:', err);
    return NextResponse.json(
      { error: 'Не удалось упаковать исходники плагина' },
      { status: 500 }
    );
  }
}
