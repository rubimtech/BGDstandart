"""Measure exact BReps for the supported Stage 02.7 reference cases."""

try:
    import FreeCAD
    import Part
except ImportError as error:
    import json

    print(json.dumps({"blocker": f"FreeCAD Part is unavailable in the configured Python: {error}"}))
    raise SystemExit(0)

# FreeCAD's embedded initializer replaces globals in __main__ when imported.
import json
import math
import sys


def revolve(case):
    vector = FreeCAD.Vector
    wire = Part.makePolygon([vector(radius, 0, height) for radius, height in case["contour"]])
    return Part.Face(wire).revolve(vector(0, 0, 0), vector(0, 0, 1), 360)


def loft(case):
    vector = FreeCAD.Vector

    def solid(radius):
        wires = [
            Part.Wire(Part.makeCircle(section[radius], vector(0, 0, section["z"]), vector(0, 0, 1)))
            for section in case["sections"]
        ]
        return Part.makeLoft(wires, True, True)

    return solid("outerRadius").cut(solid("innerRadius"))


def flange(case):
    vector = FreeCAD.Vector
    disc = case["disc"]
    ring = Part.makeCylinder(disc["radius"], disc["height"]).cut(
        Part.makeCylinder(disc["boreRadius"], disc["height"])
    )
    bolt = case["boltHole"]
    x, y, z = bolt["offset"]
    cutters = []
    for index in range(bolt["count"]):
        angle = math.tau * index / bolt["count"]
        position = vector(x * math.cos(angle) - y * math.sin(angle), x * math.sin(angle) + y * math.cos(angle), z)
        cutters.append(Part.makeCylinder(bolt["radius"], bolt["height"], position))
    return ring.cut(Part.makeCompound(cutters))


def measure(case):
    vector = FreeCAD.Vector
    operations = {"revolve": revolve, "loft": loft, "flange": flange}
    shape = operations[case["operation"]](case)
    bounds = shape.BoundBox

    def intersection_length(x, y):
        axis = Part.makeLine(vector(x, y, -1), vector(x, y, case["heightMm"] + 1))
        return shape.common(axis).Length

    result = {
        "valid": shape.isValid(),
        "solids": len(shape.Solids),
        "boundsMm": [bounds.XLength, bounds.YLength, bounds.ZLength],
        "volumeMm3": shape.Volume,
        "axisIntersectionLengthMm": intersection_length(0, 0),
    }
    if "expectedBoltAxes" in case:
        result["boltAxisIntersectionLengthsMm"] = [intersection_length(*axis) for axis in case["expectedBoltAxes"]]
    return result


print(json.dumps({
    "runtime": {
        "freecad": ".".join(FreeCAD.Version()[:3]),
        "occt": Part.OCC_VERSION,
        "python": sys.version.split()[0],
    },
    "measurements": [measure(case) for case in json.load(sys.stdin)],
}, allow_nan=False))
