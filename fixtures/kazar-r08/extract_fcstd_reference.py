#!/usr/bin/env python3
"""Read-only, trusted-fixture FreeCAD reference extractor; NOT a BGD importer.

Produces an inventory and optional derived GLB preview, never a BGD document or
exchange-package manifest. Run with the Python matching the installed FreeCAD.
No recompute, macro execution, save, network, or import of project scripts.
Only use curated/trusted fixtures (native CAD loading is not a security sandbox).
"""
import argparse
import collections
import hashlib
import json
import math
import os
from pathlib import Path
import struct
import sys
import zipfile


def dump(value):
    return json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":"), allow_nan=False).encode("utf-8")


def sha(path):
    with path.open("rb") as f:
        return hashlib.file_digest(f, "sha256").hexdigest()


def xyz(v):
    return [float(v.x), float(v.y), float(v.z)]


def prop_value(value, kind):
    if kind == "App::PropertyLink":
        return value.Name if value is not None else None
    if kind == "App::PropertyLinkList":
        return [v.Name for v in value]
    if kind in {"App::PropertyString", "App::PropertyBool", "App::PropertyInteger", "App::PropertyFloat"}:
        return value
    if kind == "App::PropertyStringList":
        return list(value)
    if kind == "App::PropertyVector":
        return xyz(value)
    if kind == "App::PropertyPlacement":
        return {"translationMm": xyz(value.Base), "quaternionXyzw": list(value.Rotation.Q)}
    if kind in {"App::PropertyArea", "App::PropertyLength", "App::PropertyVolume", "App::PropertyQuantity"}:
        return {"valueInFreeCADBaseUnits": float(value.Value), "unit": str(value.Unit)}
    if kind == "App::PropertyExpressionEngine":
        return [{"property": k, "expression": v} for k, v in value]
    raise TypeError(kind)


class Preview:
    """Minimal glTF 2.0 binary; baked world positions, mm Z-up -> m Y-up."""
    def __init__(self):
        self.binary = bytearray()
        self.gltf = {"asset": {"version": "2.0", "generator": "FreeCAD reference spike"},
                     "scene": 0, "scenes": [{"nodes": []}], "nodes": [], "meshes": [],
                     "bufferViews": [], "accessors": [], "materials": [], "buffers": []}
        self.materials = {}
        self.triangles = 0

    def accessor(self, payload, component, count, kind, target, limits=None):
        self.binary.extend(b"\0" * (-len(self.binary) % 4))
        start = len(self.binary)
        self.binary.extend(payload)
        view = len(self.gltf["bufferViews"])
        self.gltf["bufferViews"].append({"buffer": 0, "byteOffset": start, "byteLength": len(payload), "target": target})
        a = {"bufferView": view, "componentType": component, "count": count, "type": kind}
        if limits:
            a.update({"min": limits[0], "max": limits[1]})
        i = len(self.gltf["accessors"])
        self.gltf["accessors"].append(a)
        return i

    def add(self, obj, shape, category, stable_id, tolerance):
        verts, faces = shape.tessellate(tolerance)
        if not verts or not faces:
            raise ValueError(f"{obj.Name}: no tessellation")
        p = [(v.x / 1000, v.z / 1000, -v.y / 1000) for v in verts]
        if not all(math.isfinite(x) for v in p for x in v):
            raise ValueError(f"{obj.Name}: nonfinite vertex")
        if any(len(f) != 3 or min(f) < 0 or max(f) >= len(p) for f in faces):
            raise ValueError(f"{obj.Name}: invalid indices")
        # Quantize to actual float32 before computing accessor bounds.
        packed = b"".join(struct.pack("<3f", *v) for v in p)
        quantized = list(struct.iter_unpack("<3f", packed))
        mins = [min(v[i] for v in quantized) for i in range(3)]
        maxs = [max(v[i] for v in quantized) for i in range(3)]
        a = self.accessor(packed, 5126, len(p), "VEC3", 34962, (mins, maxs))
        b = self.accessor(b"".join(struct.pack("<3I", *f) for f in faces), 5125, 3 * len(faces), "SCALAR", 34963)
        # Category palette only; not source appearance. All geometry is opaque
        # except explicit glass/water; no per-face materials in this spike.
        palette = {"glass": (.36,.68,.85,.30), "water": (.12,.50,.75,.35),
                   "rebar": (.38,.19,.12,1), "roof_framing": (.46,.30,.15,1),
                   "wall": (.83,.77,.67,1), "waterproof": (.30,.30,.35,1),
                   "space": (.12,.7,.5,.18)}
        if category not in self.materials:
            mat = {"name": category or "unclassified", "doubleSided": True,
                   "pbrMetallicRoughness": {"baseColorFactor": list(palette.get(category,(.72,.73,.75,1))),
                                            "metallicFactor": 0, "roughnessFactor": .8}}
            if mat["pbrMetallicRoughness"]["baseColorFactor"][3] < 1:
                mat["alphaMode"] = "BLEND"
            self.materials[category] = len(self.gltf["materials"])
            self.gltf["materials"].append(mat)
        mesh = len(self.gltf["meshes"])
        self.gltf["meshes"].append({"primitives": [{"attributes": {"POSITION": a}, "indices": b, "material": self.materials[category]}]})
        idx = len(self.gltf["nodes"])
        self.gltf["nodes"].append({"name": obj.Name, "mesh": mesh,
                                   "extras": {"sourceName": obj.Name, "stableId": stable_id, "category": category}})
        self.gltf["scenes"][0]["nodes"].append(idx)
        self.triangles += len(faces)
        return {"vertices": len(p), "triangles": len(faces), "nodeName": obj.Name}

    def write(self, path):
        self.binary.extend(b"\0" * (-len(self.binary) % 4))
        self.gltf["buffers"] = [{"byteLength": len(self.binary)}]
        payload = dump(self.gltf)
        payload += b" " * (-len(payload) % 4)
        total = 12 + 8 + len(payload) + 8 + len(self.binary)
        with path.open("wb") as f:
            f.write(struct.pack("<4sII", b"glTF", 2, total))
            f.write(struct.pack("<I4s", len(payload), b"JSON")); f.write(payload)
            f.write(struct.pack("<I4s", len(self.binary), b"BIN\0")); f.write(self.binary)


def run(args):
    # Input check is an accident guard, not a general untrusted archive policy.
    if not args.trusted_fixture:
        raise ValueError("Explicit --trusted-fixture required; do not load untrusted CAD in-process")
    if args.input.suffix.lower() != ".fcstd":
        raise ValueError("Expected FCStd")
    if not math.isfinite(args.deflection_mm) or args.deflection_mm <= 0:
        raise ValueError("Deflection must be finite and positive")
    if args.freecad_lib:
        sys.path.insert(0, args.freecad_lib)
    import FreeCAD as App
    import Part  # noqa: F401 - register Shape types
    input_hash = sha(args.input)
    args.output.mkdir(parents=True, exist_ok=True)
    doc = App.openDocument(str(args.input.resolve()))
    rows, unsupported = [], collections.Counter()
    preview = Preview() if args.preview else None
    identities = set()
    try:
        for obj in sorted(doc.Objects, key=lambda x: x.Name):
            native_id = getattr(obj, "StableId", "") or None
            stable_id = native_id or "fcstd:" + input_hash + ":" + obj.Name
            if stable_id in identities:
                raise ValueError(f"duplicate stable identity: {stable_id}")
            identities.add(stable_id)
            r = {"sourceName": obj.Name, "sourceStableId": native_id, "referenceId": stable_id,
                 "label": obj.Label, "typeId": obj.TypeId, "category": getattr(obj,"Category",""),
                 "sourceVisibility": getattr(obj,"Visibility",None), "properties": {}, "omittedProperties": []}
            for p in sorted(obj.PropertiesList):
                t = obj.getTypeIdOfProperty(p)
                if p == "Shape":  # handled independently below
                    continue
                try:
                    v = prop_value(getattr(obj, p), t)
                    dump(v)  # strict finite JSON
                    r["properties"][p] = {"freecadType": t, "value": v}
                except (TypeError, ValueError, AttributeError) as e:
                    r["omittedProperties"].append({"name": p, "freecadType": t, "reason": type(e).__name__})
                    unsupported[t] += 1
            shape = getattr(obj, "Shape", None)
            if shape is not None and not shape.isNull():
                group_cache = obj.TypeId == "App::DocumentObjectGroup"
                bb = shape.BoundBox
                r["geometry"] = {"kind": "group-cache-not-independent" if group_cache else "evaluated-brep",
                                 "boundsMm": [bb.XMin, bb.YMin, bb.ZMin, bb.XMax, bb.YMax, bb.ZMax],
                                 "volumeMm3": shape.Volume, "areaMm2": shape.Area, "solidCount": len(shape.Solids),
                                 "exactAsset": "original FCStd only; no reconstructed feature history"}
                if preview is not None and not group_cache and r["sourceVisibility"]:
                    r["preview"] = preview.add(obj,shape,r["category"],stable_id,args.deflection_mm)
                else:
                    r["previewDisposition"] = "group-cache" if group_cache else ("not-requested" if preview is None else "source-hidden")
            rows.append(r)
        # Cross-reference integrity for every native link, including boundary objects.
        names = {r["sourceName"] for r in rows}
        dangling = []
        for r in rows:
            for p, q in r["properties"].items():
                refs = [q["value"]] if q["freecadType"] == "App::PropertyLink" else q["value"] if q["freecadType"] == "App::PropertyLinkList" else []
                dangling.extend([r["sourceName"],p,v] for v in refs if v is not None and v not in names)
        geom = [r for r in rows if "geometry" in r]
        leaf = [r for r in geom if r["geometry"]["kind"] == "evaluated-brep"]
        rebar = [r for r in leaf if r["category"] == "rebar"]
        boundaries = [r for r in rows if r["typeId"] == "App::FeaturePython" and r["sourceName"].startswith("Boundary")]
        report = {"artifactKind": "reference-only-not-bgd", "sourceSha256": input_hash,
                  "freecadVersion": list(App.Version())[:3], "occtVersion": Part.OCC_VERSION,
                  "objects":len(rows),"shapeAccessors":len(geom),"independentShapes":len(leaf),
                  "groupShapeCaches":len(geom)-len(leaf),"spaces":sum(r["category"]=="space" for r in leaf),
                  "rebarSets":len(rebar),"bars":sum(r["properties"]["Count"]["value"] for r in rebar),
                  "boundaryObjects":len(boundaries),"danglingLinks":dangling,
                  "unsupportedPropertyCounts":dict(unsupported),"previewNodes":len(preview.gltf["nodes"]) if preview else 0,
                  "previewTriangles":preview.triangles if preview else 0,
                  "previewDeflectionMm":args.deflection_mm if preview else None,
                  "limitations":["Native source exact geometry and unsupported fields remain only in FCStd",
                                 "No BGD schema/manifest, canonical IR, or editability claim",
                                 "GLB is source-visible leaf preview with category colors, no per-face materials, mm/Z -> m/Y",
                                 "Source R08 inherited room boundaries require recalculation; not solver-ready"]}
        (args.output/"reference.inventory.json").write_bytes(dump({"artifactKind":"reference-only-not-bgd",
                                     "sourceSha256":input_hash,"coordinateSystem":"right-handed Z-up mm",
                                     "objects":rows}))
        if preview is not None:
            preview.write(args.output/"preview.glb")
            report["previewSha256"] = sha(args.output/"preview.glb")
        report["inventorySha256"] = sha(args.output/"reference.inventory.json")
        (args.output/"reference.report.json").write_bytes(dump(report)+b"\n")
        if input_hash != sha(args.input) or dangling:
            raise ValueError("Input changed or dangling links detected")
        print(json.dumps(report,indent=2,ensure_ascii=False))
    finally:
        App.closeDocument(doc.Name)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("input",type=Path)
    parser.add_argument("--output",type=Path,required=True)
    parser.add_argument("--freecad-lib",default=os.getenv("FREECAD_LIB_DIR"))
    parser.add_argument("--trusted-fixture",action="store_true")
    parser.add_argument("--preview",action="store_true")
    parser.add_argument("--deflection-mm",type=float,default=5.0)
    run(parser.parse_args())
