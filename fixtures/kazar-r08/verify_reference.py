#!/usr/bin/env python3
"""Independent regression assertions for the KAZAR R08 reference spike, stdlib."""
import argparse
import hashlib
import json
from pathlib import Path
import struct


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("out", type=Path)
    p.add_argument("source", type=Path)
    a = p.parse_args()
    inventory = json.loads((a.out / "reference.inventory.json").read_bytes())
    report = json.loads((a.out / "reference.report.json").read_bytes())
    rows = inventory["objects"]
    names = {r["sourceName"]: r for r in rows}
    assert inventory["sourceSha256"] == hashlib.sha256(a.source.read_bytes()).hexdigest() == "f9bd6cef646b012dcc8078f10a29da6cee3eb14741c6fc7be5aafe53ec4d79ba"
    assert len(rows) == len(names) == len({r["referenceId"] for r in rows}) == 1684
    shapes = [r for r in rows if "geometry" in r]
    leaves = [r for r in shapes if r["geometry"]["kind"] == "evaluated-brep"]
    assert len(shapes) == 695 and len(leaves) == 680
    assert len([r for r in leaves if r["category"] == "space"]) == 28
    bars = [r for r in leaves if r["category"] == "rebar"]
    assert len(bars) == 186 and sum(r["properties"]["Count"]["value"] for r in bars) == 5623
    assert len([r for r in rows if r["sourceName"].startswith("Boundary") and r["typeId"] == "App::FeaturePython"]) == 917
    for r in rows:
        for q in r["properties"].values():
            if q["freecadType"] == "App::PropertyLink":
                assert q["value"] is None or q["value"] in names
            elif q["freecadType"] == "App::PropertyLinkList":
                assert all(n in names for n in q["value"])
    glb = (a.out / "preview.glb").read_bytes()
    magic, version, length = struct.unpack_from("<4sII", glb)
    assert (magic, version, length) == (b"glTF", 2, len(glb))
    jsize, jtype = struct.unpack_from("<I4s", glb, 12)
    assert jtype == b"JSON" and jsize % 4 == 0
    g = json.loads(glb[20:20+jsize])
    bsize, btype = struct.unpack_from("<I4s", glb, 20+jsize)
    binary = glb[28+jsize:]
    assert btype == b"BIN\0" and len(binary) == bsize == g["buffers"][0]["byteLength"]
    assert len(g["nodes"]) == len(g["scenes"][0]["nodes"]) == 313
    assert len({n["name"] for n in g["nodes"]}) == 313
    assert {n["name"] for n in g["nodes"]} == {r["sourceName"] for r in leaves if r["sourceVisibility"]}
    max_error_mm = 0.0
    triangles = 0
    for n in g["nodes"]:
        source = names[n["name"]]
        assert n["extras"]["stableId"] == source["referenceId"]
        prim = g["meshes"][n["mesh"]]["primitives"][0]
        acc = g["accessors"][prim["attributes"]["POSITION"]]
        view = g["bufferViews"][acc["bufferView"]]
        assert acc["componentType"] == 5126 and acc["type"] == "VEC3"
        offset = view["byteOffset"]
        assert offset % 4 == 0 and view["byteLength"] == acc["count"] * 12
        pos = list(struct.iter_unpack("<3f", binary[offset:offset+view["byteLength"]]))
        mins = [min(v[i] for v in pos) for i in range(3)]
        maxs = [max(v[i] for v in pos) for i in range(3)]
        assert mins == acc["min"] and maxs == acc["max"]
        x, y, z, X, Y, Z = source["geometry"]["boundsMm"]
        expected = [x, z, -Y, X, Z, -y]
        errors = [abs(1000*v - e) for v,e in zip(mins+maxs,expected)]
        max_error_mm = max(max_error_mm, *errors)
        iacc = g["accessors"][prim["indices"]]
        iview = g["bufferViews"][iacc["bufferView"]]
        assert iacc["componentType"] == 5125 and iacc["count"] % 3 == 0
        start = iview["byteOffset"]
        assert start % 4 == 0 and iview["byteLength"] == iacc["count"]*4
        indices = [v[0] for v in struct.iter_unpack("<I", binary[start:start+iview["byteLength"]])]
        assert all(0 <= i < len(pos) for i in indices)
        triangles += len(indices)//3
    assert triangles == report["previewTriangles"] == 51976
    # Source BRep bound vs tessellated vertex bound; not a surface-distance proof.
    assert max_error_mm <= report["previewDeflectionMm"] + 0.01, max_error_mm
    print(json.dumps({"referenceChecks":"pass","nodes":len(g["nodes"]),"triangles":triangles,
                      "maxAxisAlignedBoundsDifferenceMm":max_error_mm,"danglingLinks":0,
                      "scope":"stdlib GLB structure/index/bounds and inventory; not Khronos validator or ApexCAD E2E"},indent=2))


if __name__ == "__main__":
    main()
