importScripts('/occt/occt-import-js.js');

function rgbArrayToHex(rgb) {
  if (!Array.isArray(rgb) || rgb.length < 3) return '#94a3b8';
  const toHex = (n) => {
    const scaled = n <= 1.001 ? Math.round(n * 255) : Math.round(n);
    const clamped = Math.max(0, Math.min(255, Number.isFinite(scaled) ? scaled : 148));
    return clamped.toString(16).padStart(2, '0');
  };
  return `#${toHex(rgb[0])}${toHex(rgb[1])}${toHex(rgb[2])}`;
}

self.onmessage = async function (ev) {
  const { format, buffer, filename } = ev.data || {};
  try {
    const arr = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
    const mb = arr.byteLength / (1024 * 1024);

    self.postMessage({
      type: 'progress',
      text: `Инициализация OpenCASCADE WASM в браузере (${mb.toFixed(1)} МБ)...`,
    });

    const occt = await occtimportjs({
      locateFile: function (path) {
        return '/occt/' + path;
      },
    });

    const linearDeflection =
      mb > 100 ? 0.08 : mb > 40 ? 0.045 : mb > 15 ? 0.018 : mb > 5 ? 0.008 : 0.0025;
    const angularDeflection =
      mb > 100 ? 1.0 : mb > 40 ? 0.9 : mb > 15 ? 0.75 : mb > 5 ? 0.65 : 0.5;

    const params = {
      linearUnit: 'millimeter',
      linearDeflectionType: 'bounding_box_ratio',
      linearDeflection,
      angularDeflection,
    };

    self.postMessage({
      type: 'progress',
      text: `Чтение и триангуляция ${String(format || 'STEP').toUpperCase()} на вашем ПК (без нагрузки на сервер)...`,
    });

    const res =
      format === 'iges'
        ? occt.ReadIgesFile(arr, params)
        : format === 'brep'
        ? occt.ReadBrepFile(arr, params)
        : occt.ReadStepFile(arr, params);

    if (!res || !res.success || !Array.isArray(res.meshes) || res.meshes.length === 0) {
      throw new Error(
        `OpenCASCADE не смог извлечь геометрию из файла "${filename || format}".`
      );
    }

    self.postMessage({
      type: 'progress',
      text: `Упаковка деталей сборки (${res.meshes.length} тел)...`,
    });

    const meshes = [];
    const transferables = [];

    for (let i = 0; i < res.meshes.length; i++) {
      const m = res.meshes[i];
      const rawPos = m.attributes && m.attributes.position ? m.attributes.position.array : null;
      if (!rawPos || rawPos.length < 9) continue;

      const pos = new Float32Array(rawPos);
      const rawIdx = m.index && m.index.array ? m.index.array : null;
      let idx;
      if (rawIdx && rawIdx.length >= 3) {
        idx = new Uint32Array(rawIdx);
      } else {
        const vertCount = Math.floor(pos.length / 3);
        idx = new Uint32Array(vertCount);
        for (let k = 0; k < vertCount; k++) idx[k] = k;
      }

      meshes.push({
        name: (m.name && String(m.name).trim()) || `${String(format || 'STEP').toUpperCase()}_Solid_${i + 1}`,
        colorHex: rgbArrayToHex(m.color),
        positions: pos,
        indices: idx,
      });
      transferables.push(pos.buffer, idx.buffer);
    }

    if (meshes.length === 0) {
      throw new Error('В CAD-файле не найдено полигональных деталей.');
    }

    self.postMessage(
      {
        type: 'result',
        meshes,
        linearDeflection,
        angularDeflection,
        fileSizeMb: mb,
      },
      transferables
    );
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : String(err || 'Ошибка OpenCASCADE WebAssembly');
    const isOom = /memory|oom|out of bounds|enlarge|alloc/i.test(msg);
    self.postMessage({
      type: 'error',
      error: isOom
        ? `Сборка слишком тяжёлая для 32-битного WebAssembly OpenCASCADE (${msg}). Удалите лишний крепёж/резьбы или экспортируйте её по частям / в GLB или OBJ.`
        : msg,
    });
  }
};
