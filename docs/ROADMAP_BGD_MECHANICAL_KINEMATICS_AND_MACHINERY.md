# BGD Mechanical, Kinematics and Machinery Extension
Status: proposed roadmap, not implemented.

## M01 — Audit and RFC
Audit BGD geometry, assembly, anchors, kinematics, flows, behavior and performance data. Reuse existing definitions; propose versioned extensions, capability matrix and migration. Separate definition, instance, state and simulation results.

## M02 — Mechanical assemblies
Parts, subassemblies, BOM, materials, tolerances, fits, GD&T, fasteners, bearings, shafts, gears, belts, chains, springs, seals, lubrication and service interfaces. Stable local frames, mass, center of mass, inertia tensor, collision geometry and manufacturing metadata. Distinguish nominal geometry from as-built measurements.

## M03 — Kinematics
Rigid links, revolute/prismatic/spherical/planar/fixed joints, limits, mimic and coupled joints, closed loops, gear ratios, backlash and constraints. Define coordinate conventions, degrees of freedom, initial state, forward/inverse kinematics contracts, singularity and infeasibility diagnostics. Separate render animation from physical state.

## M04 — Dynamics and actuators
Forces, torques, gravity, contact, friction, damping, compliance, hydraulic/pneumatic/electric drives, transmission efficiency, duty cycle and operating envelopes. Reference performance datasets and external solver results; preserve units, assumptions and uncertainty.

## M05 — Construction machinery
Excavators, loaders, cranes, lifts, drilling rigs and mobile platforms. Configurable booms, outriggers, attachments, terrain contact, work envelopes, payload, manufacturer load charts, stability constraints, transport configurations and maintenance. Bind charts to exact configuration, radius, boom length, support state, wind and ground conditions. Unknown data must not imply safe operation; no certification from viewer or generic simulation.

## M06 — Robotics
Serial and parallel manipulators, end effectors, tool frames, sensors, trajectories, joint limits, collision checks, workspace and reachability. Support URDF/SDF adapters with explicit loss reports; trajectory planning and dynamics remain solver responsibilities.

## M07 — Exchange and SDK
FreeCAD, STEP and URDF/SDF mappings, GLB derived representations, procedural geometry, TypeScript SDK and server APIs. Preserve identities and revisions; ApexCAD joint inspector, pose controls, exploded views and envelopes. SiteAPP equipment records and documentation. Storage profiles and portable packages reuse BGD persistence.

## M08 — Verification
Fixtures: gear pair, four-bar closed loop, hydraulic excavator, configurable crane with synthetic load chart clearly labeled, robotic arm. Test transforms, units, limits, constraints, collisions, mass properties, adapter loss, serialization and deterministic replay. Independent reference results; no claim of operational safety.

## Execution
M01 first; each stage independent, with reviewed RFC, acceptance evidence, atomic commits and compatibility tests. Coordinate with electronics, mechatronics, performance data and SDK roadmaps. Names are provisional.