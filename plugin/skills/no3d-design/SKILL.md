---
name: no3d-design
description: Create or revise an editable NO3D enclosure, display stand or drawer bin layout when a user describes a device, provides drawer measurements or shares a NO3D design link.
---

# NO3D design

Return a clickable NO3D design link with its entire `#no3d=1` fragment. Use the tools available in this chat. A phone user can open the model directly. Avoid operating the graphical editor on a second computer.

## New designs

Use existing measurements first. Convert lengths to mm and tilt to degrees. Ask for an exact model or missing usable dimensions when they change the result.

- For a case, use `list_boards` to confirm the board revision. Use `create_enclosure` with relevant parameters. For a desktop display, check the tilt, stand and bottom cable gap. Enclosure `depth` measures PCB underside height. A custom PCB uses example connectors and mounts.
- For additional hardware, use `search_components` and `get_component`. Match exact variants, check the returned assembly match and disclose missing parts. Avoid substituting unverified hardware. Public sourcing, corrections and assembly operations can contribute to the shared library. Keep personal details out of metadata. Use `share:false` for private work on operations that support it.
- For drawers, use `create_bins` with inside `width`, inside `depth` and desired bin wall `height`. Keep `wall` for thickness.

If the tools are disconnected, use the [direct link reference](https://no3d.app/agents/setup.md) to adapt the relevant example. Leave unrecognized fields out of new links. Explain unsupported requests.

- [CrowPanel 5-inch stand](https://no3d.app/enclosures/#no3d=1&board=hud&back=lattice&front=bezel&placement=desk&stand=true&lean=25.5&footGap=22&ribRadius=2.3&depth=26&seed=27)
- [336 × 210 mm drawer](https://no3d.app/bins/#no3d=1&width=336&depth=210&height=36&gap=1&seed=24)

## Revisions

Use the latest supplied design. For manual edits, the user can choose **File → Copy for chat → Copy message**. The address bar can still contain the starting design. Preserve any file-only warnings. Keep the editable file for manual splits, wiring or placement details that a link omits.

Use `inspect_design` and `update_design` with just the requested changes. For private enclosure revisions, set `share:false` inside `changes`. Without tools, change only the requested link fields and preserve encoded parameters and seed. Return both links with a brief change summary.

Report adjustments and fit checks still needed. A valid link cannot verify clearance or printability. The user can export files in the editor. Bin STL exports are preview meshes.
