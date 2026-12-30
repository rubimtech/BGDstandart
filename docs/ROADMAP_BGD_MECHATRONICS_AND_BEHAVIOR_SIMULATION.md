# BGD Mechatronics and Behavior Simulation Extension
Status: proposed roadmap, not implemented.

## X01 — Audit and RFC
Audit BGD signals, behavior, FSM, flows, kinematics, connectors, assembly and performance contracts. Establish shared identity, units, timebase and state semantics across mechanical and electronics extensions. Separate design, runtime state, commands, measurements and results.

## X02 — Multidomain system graph
Mechanical, electrical, hydraulic, pneumatic, thermal and information ports; typed connections, direction, conservation constraints, causality, power/energy quantities and reference frames. Bind sensors and actuators to physical entities and electronic pins/nets without duplicating identity.

## X03 — Control and behavior
State machines, transitions, guards, timers, events, interlocks, alarms, control blocks, PID parameters, saturation, fault states and operating modes. Declarative bounded expressions, explicit scheduling and deterministic semantics. Distinguish simulated controls from deployable firmware/PLC logic; no automatic live actuation.

## X04 — Hybrid and co-simulation specialization
Prerequisite: [shared solver contract](ROADMAP_BGD_SIMULATION_AND_SOLVER_CONTRACTS.md), BGD-SIM-01/02. Only hybrid timing, event and co-simulation extensions belong here.
Continuous/discrete/hybrid state, initial/boundary conditions, solver configuration, timestep, tolerances, event ordering, co-simulation synchronization and rollback. Reference FMI/FMU, Modelica, SPICE and mechanical solver adapters where feasible; isolate executable artifacts and document unsupported features. Preserve units, assumptions, uncertainty and provenance.

## X05 — Signal and replay specialization
Reuse [asset lifecycle and telemetry](ROADMAP_BGD_ASSET_LIFECYCLE_AND_MAINTENANCE.md); no separate asset registry or telemetry storage.
Timestamped signals, quality flags, calibration, sampling, clock synchronization, missing data, replay, scenario comparison and measured versus predicted state. Versioned device mappings, offline storage and access controls. Read-only by default; commands require separate authorization and safety architecture.

## X06 — SDK and visualization
ApexCAD synchronized mechanism pose, schematic/PCB selection, signal plots, state-machine inspection, flow visualization and replay. SiteAPP equipment lifecycle and revision-bound reports. MCP tools expose validated inputs/results; BGD Lite uses references to large datasets. Browser runtime sandbox, resource limits and no arbitrary code.

## X07 — Integration and validation
Fixtures: motor with encoder and controller, hydraulic actuator with valve and sensor, robotic arm with controller board, construction machine simulated interlock. Test cross-domain identity, unit conversions, event ordering, deterministic replay, solver failure, stale telemetry, fault scenarios and round-trip persistence. No functional safety certification inferred.

## Execution
X01 may follow shared audit; implementation depends on stable mechanical/electronics contracts. Each stage independent with acceptance evidence, atomic commits, reviewed RFC, compatibility tests and capability matrix. Coordinate with performance, storage and AI-native SDK roadmaps.