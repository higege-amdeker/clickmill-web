# UI Specification (Draft)

Single-page layout:
- Left column: tool and cutting conditions, including spindle command output.
- Center column: machining area inputs, including safe and retract heights, and NC generation controls.
- Right column: merged machining-area and toolpath preview.
- Columns stack vertically on narrow screens.

Interaction:
- Changes to toolpath inputs invalidate the path and NC; other NC inputs invalidate the NC.
- Generation requests report validation errors and do not produce output on failure.
- Rapid and feed motions use distinguishable styles and a legend.
- Download only the current validated generated NC, never stale output.
- All numeric fields display units.


## v0.4 coordinate UI
- Display XY origin marker at lower-left of stock preview, X+ right and Y+ up.
- Show stock top as Z0 and all cut depths as negative Z values.
- Proposed fields: safe height, retract height, total cutting depth, maximum stepdown; include explicit mm units.
- Label clearance defaults as examples requiring user verification, not guaranteed safe values.

## v0.5 facing fields and diagnostics
- Show `safeZ`, `retractZ`, `totalDepth`, `stepDown`, `stepOver`, `feedXY`, `feedZ`, stock W/L/T, tool diameter, and optional spindleRPM.
- Display the **external path envelope** including negative X/Y, plus a confirmation that fixture-free travel and entry are verified; without confirmation, block generation.
- Preview should display X/Y axis, stock rectangle, cutter-center path, rapid vs feed legend and depth-level list.
- Changing any input invalidates preview/NC until regeneration; report toolpath and NC validation errors.

## v0.7 facing screen
- Enter all facing parameters. Toolpath generation reports parameter validation errors when requested.
- The single preview shows the stock after dimensions are entered and overlays the tool-center path after generation; it is not a collision simulation. The displayed depths come from the generated path.
- A single checkbox controls whether spindle commands are included; when enabled, a valid RPM is required, with no additional spindle confirmation checkbox. Controller command compatibility, machine start position, the first move from that position, machine limits and clearances are not validated by the application.
- Parameter or planning changes discard the toolpath and NC; other NC input changes discard the NC. Changing a value back does not restore old output.
- Download uses only the current successful postprocessor result. Confirm controller compatibility and perform independent simulation and dry-run checks before machine use.
