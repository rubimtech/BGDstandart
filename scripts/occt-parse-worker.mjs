import fs from 'node:fs/promises';
import occtimportjs from 'occt-import-js';

function rgbArrayToHex(rgb) {
  if (!Array.isArray(rgb) || rgb.length < 3) return '#94a3b8';
  const toByte = (v) => {
    const scaled =
      v <= 1.001
        ? Math.round(Math.max(0, Math.min(1, v)) * 255)
        : Math.round(Math.max(0, Math.min(255, v)));
    return scaled.toString(16).padStart(2, '0');
  };
  return `#${toByte(rgb[0])}${toByte(rgb[1])}${toByte(rgb[2])}`;
}

async function main() {
  const [, , inputPath, fmt, outputPath] = process.argv;
  if (!inputPath || !fmt || !outputPath) {
    throw new Error('Usage: occt-parse-worker.mjs <inputPath> <fmt> <outputPath>');
  }

  const buf = await fs.readFile(inputPath);
  const mb = buf.length / (1024 * 1024);

  const linearDeflection =
    mb > 100 ? 0.08 : mb > 40 ? 0.045 : mb > 15 ? 0.018 : mb > 5 ? 0.008 : 0.0025;
  const angularDeflection =
    mb > 100 ? 1.0 : mb > 40 ? 0.9 : mb > 15 ? 0.75 : mb > 5 ? 0.65 : 0.5;

  const occt = await occtimportjs();
  const params = {
    linearUnit: 'millimeter',
    linearDeflectionType: 'bounding_box_ratio',
    linearDeflection,
    angularDeflection,
  };

  const arr = new Uint8Array(buf);
  const res =
    fmt === 'step'
      ? occt.ReadStepFile(arr, params)
      : fmt === 'iges'
      ? occt.ReadIgesFile(arr, params)
      : occt.ReadBrepFile(arr, params);

  if (!res?.success || !Array.isArray(res.meshes) || res.meshes.length === 0) {
    throw new Error(`OpenCASCADE не смог импортировать геометрию из ${fmt.toUpperCase()} файла.`);
  }

  const meshes = res.meshes.map((m, idx) => ({
    name: m.name?.trim() || `${fmt.toUpperCase()}_Solid_${idx + 1}`,
    colorHex: rgbArrayToHex(m.color),
    positions: Array.from(m.attributes?.position?.array || []),
    indices: Array.from(m.index?.array || []),
  }));

  await fs.writeFile(
    outputPath,
    JSON.stringify({ meshes, linearDeflection, angularDeflection }),
    'utf8'
  );
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});
