# UI Specification (Draft)

Single-page layout:
- Header: project name, import/export project, NC download.
- Left: operation picker and context-sensitive parameter form.
- Right: XY toolpath preview and Z-depth summary.
- Bottom or side panel: validation messages and read-only G-code preview.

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
- Changing any input invalidates preview/NC until regeneration; distinguish geometry errors from machine setup safety warnings.

## v0.7 facing screen
- Enter all facing parameters, a confirmed work-coordinate initial XYZ, and explicit resource limits. Toolpath generation reports validation errors when requested.
- The XY preview shows the stock, tool-center paths, and confirmed initial position; it is not a collision simulation. The displayed depths come from the generated path.
- Enter the work and rapid envelopes, machine limits, and the confirmed work-to-machine translation including tool compensation. Confirm the individual setup, clearance, controller, and spindle-operation conditions before requesting NC output.
- Only parallel, same-direction axes with a translation are supported. These inputs are user declarations, not measurements or proof of machine safety.
- Parameter or planning changes discard the toolpath and NC; other NC input changes discard the NC. Changing a value back does not restore old output.
- Download uses only the current successful postprocessor result. Confirm controller compatibility and perform independent simulation and dry-run checks before machine use.
