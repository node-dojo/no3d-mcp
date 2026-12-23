# NO3D MCP tool reference

[Setup](../README.md#connect-an-agent) · [Enclosure example](../README.md#enclosure-generator) · [Bin example](../README.md#bin-generator) · [Component library](../LIBRARY.md)

Use `tools/list` to read the server’s current schemas. Each JSON block below is the `params` object for an MCP `tools/call` request. The server returns JSON in both `structuredContent` and text. Check `isError` before using a result.

Dimensions are millimetres. Tilt is in degrees. Supply numbers without units. The editor fills in omitted settings. If a number exceeds the supported range, the server returns the adjusted value and a warning.

## 1. Find a fitted board

```json
{"name":"list_boards","arguments":{}}
```

Use `boards[]` for stock presets or `indexed[]` for boards measured on demand from manufacturer CAD. Each entry gives an `id`, a name and `pcbMm` in width, depth, thickness order. For example, the CrowPanel 5″ uses `hud` and measures **132 × 80.3 × 1.6 mm** at the PCB. The finished case needs more room.

| Board family | Preset IDs |
| --- | --- |
| Raspberry Pi | `pi4` (4 B), `zero` (Zero 2 W) |
| ESP32 | `esp32` (DevKitC V4), `s3` (ESP32-S3 DevKitC-1) |
| Arduino | `uno` (Uno R3), `nano` (Nano) |
| Displays | `t18`, `t20`, `t28`, `es3c28p` (2.8″ touch), `es3n28p` (2.8″ non-touch), `es3c35p` (3.5″ touch), `hud` (CrowPanel 5″) |
| Rectangular example | `custom` |

For the LCDWiki ES3C35P, pass `{"board":"es3c35p"}` to `create_enclosure`. The primary PCB is 54.5 × 101.5 × 1.6 mm in portrait orientation, with USB-C on the bottom edge. Check the [LCDWiki outline drawing](https://www.lcdwiki.com/res/ES3C35P/3.5inch_ESP32-S3_touch_Size.pdf) and allow room for the plug.

### Look up other hardware

```json
{"name":"search_components","arguments":{"query":"M3 screw","offset":0}}
```

Search by keywords, part number or category. `query` is required. Each page has up to ten `items`. Use `nextOffset` as the next `offset` until it is null. A record can include a STEP reference, measured dimensions, a drawing or a numbered revision. Confirm the source and units before using those dimensions.

**A search hit alone does not establish fit.** Use IDs from `list_boards` for the primary PCB. Use other hardware IDs in `parts`. If you cannot identify the exact board, ask for a revision or measurements. Do not quietly substitute a similar preset.

## 2. Create a design

### Enclosure

```json
{
  "name": "create_enclosure",
  "arguments": {
    "board": "hud",
    "back": "lattice",
    "front": "bezel",
    "placement": "desk",
    "stand": true,
    "lean": 25.5,
    "footGap": 0,
    "ribRadius": 2.3,
    "depth": 26,
    "seed": 27
  }
}
```

[Open this lattice stand](https://no3d.app/enclosures/#no3d=1&board=hud&back=lattice&front=bezel&placement=desk&stand=true&lean=25.5&footGap=0&ribRadius=2.3&depth=26&seed=27)

| Field | Accepted values | Meaning |
| --- | --- | --- |
| `board` **required** | Preset ID | Select the PCB and starting geometry |
| `back` | `lattice`, `solid` | Rear structure |
| `front` | `bare`, `bezel`, `lattice`, `lid` | Front cover |
| `placement` | `desk`, `free`, `wall`, `floor` | Support or mounting position |
| `stand` | `true`, `false` | Stand for desk or free placement |
| `lean` | 0–36° | Stand tilt |
| `footGap` | 0–36 | Gap above the desk |
| `depth` | 8–39 | Height to the PCB underside. Measure the complete case separately. |
| `wall` | 1.6–4.5 | Solid wall thickness |
| `ribRadius` | 1–5.8 | Lattice rib radius |
| `cornerRadius` | 1–12 | Corner radius |
| `pcbWidth`, `pcbDepth` | 54–135, 36–135 | PCB size for `custom` only |
| `seed` | Integer 1–999 | Pattern variation |

A board alone creates an empty assembly. Mix catalog IDs and editable parts in `parts`. Each entry can specify a `component` ID or a `kind` of `cell`, `speaker`, `module` or `box`. Supply `size` as [width, depth, height] in mm to model a measured part. Repeat entries for multiple instances. Set `at` and `rot` to place them explicitly. Check the fit before printing.

A custom PCB starts with example connector and mounting geometry. Check the port positions, fasteners and keep-outs in the editor. If someone gives an exact **outside size**, confirm the assembled dimensions separately before promising a fit.

### Bins

```json
{
  "name": "create_bins",
  "arguments": {"width":336,"depth":210,"height":36,"gap":1,"seed":24}
}
```

[Open this 8 × 5 grid](https://no3d.app/bins/#no3d=1&width=336&depth=210&height=36&gap=1&seed=24)

All fields are optional. Start with the usable drawer interior. Cells are packed on a 42 mm grid, so one bin may cover multiple cells.

| Field | Accepted values | Meaning |
| --- | --- | --- |
| `width`, `depth` | 84–915, 84–560 | Usable drawer footprint |
| `height` | 0–200 | Bin wall height |
| `wall` | 0.5–20 | Wall thickness |
| `gap` | 0–5 | Space between bins |
| `cornerRadius` | 0–20 | Cell corner radius |
| `maxMult` | Integer 1–6 | Maximum cell span in grid units |
| `seed` | Integer 0–9999 | Layout variation |

## 3. Inspect or revise the link

```json
{
  "name": "inspect_design",
  "arguments": {
    "url": "https://no3d.app/bins/#no3d=1&width=336&depth=210&height=36&gap=1&seed=24"
  }
}
```

```json
{
  "name": "update_design",
  "arguments": {
    "url": "https://no3d.app/enclosures/#no3d=1&board=hud&back=lattice&front=bezel&placement=desk&stand=true&lean=25.5&footGap=0&ribRadius=2.3&depth=26&seed=27",
    "changes": {"back":"solid"}
  }
}
```

[Compare the solid version](https://no3d.app/enclosures/#no3d=1&board=hud&back=solid&front=bezel&placement=desk&stand=true&lean=25.5&footGap=0&ribRadius=2.3&depth=26&seed=27)

The design tools return `kind`, `url`, `parameters`, `warnings` and `next`. Show the user a clickable link and explain any adjustments. Keep the original link when offering a variation. The server reads the URL fragment directly, so it cannot see hand edits saved in another browser. To continue from those edits, ask for a downloaded design and review its settings.

[Return to the setup guide](../README.md) · [Parameter definitions](../recipe.js) · [Tool implementation](../mcp.js)

## Reuse an assembly

For a new enclosure, send short positive accessory keywords in `goal` (for example, `battery, speaker, temperature sensor`) and a board. Omit project names, exclusions and private text. NO3D ranks the examples and shared layouts, then copies the matching subset, including wires whose endpoints are present. The example can start with the wired pair and leave the sensor for the agent to source. Check `assemblyMatch.ref`, `reused`, `remaining` and `positionsOnly`. Review the actual parts and finish the design with `update_design`. The match describes coverage of the request. Always check physical fit.

If you know the models, supply the complete `parts` list with one entry per instance. Only those items are placed. IDs take priority over descriptive terms. Board, dimensions and optional X spacing such as `47 mm apart` help distinguish layouts. A similar role can suggest a position while keeping the requested model. A partial match leaves extra requested parts to the normal placement and sourcing tools. Explicit coordinates, rotations, actions and depth win. A target board alone starts empty.

Use `search_assemblies` with `query` and optional `board` to compare partial matches. Explicit `assemblies` or `autoMatch:false` bypass automatic selection. Existing designs retain their layout on edits. Goal text stays out of design links and publications.

[Open the battery and speaker](https://no3d.app/enclosures/#no3d=1&board=hud&depth=26&back=solid&assembly=crowpanel-audio@1) · [Open the STEP holder and speaker](https://no3d.app/enclosures/#no3d=1&board=hud&depth=26&back=solid&assembly=holder-speaker@1)

```json
{"name":"search_assemblies","arguments":{"query":"speaker"}}
```

```json
{"name":"get_assembly","arguments":{"ref":"crowpanel-audio@1"}}
```

Use a catalog ID with `@revision` or a complete enclosure URL in `assemblies` on `create_enclosure` or `update_design.changes`. For example, `"assemblies":[{"ref":"crowpanel-audio@1","offset":[-4,0,0]}]` positions both parts and their wire bends 4 mm to the left. Use `"instances":["p2"]` on a reference to take only that speaker and its connected board lead. Board ports stay fixed. Copies get independent IDs before edits in `parts` are applied. Inspect `parameters.layout.uses` for the mapping.

```json
{"name":"save_assembly","arguments":{"url":"https://no3d.app/enclosures/#no3d=1&board=hud&depth=26&back=solid&assembly=crowpanel-audio@1","id":"rear-audio","name":"Rear audio"}}
```

Keep the full returned `ref` for a private layout. It carries the snapshot. The name alone cannot retrieve a private layout on another client. Use `update_design` with the saved URL, then call `save_assembly` with the edited URL to advance the revision. Old links retain their geometry. To branch, supply a different ID. For hand edits choose **Edit assembly → Assemblies → Save revision → Open link**. Browser saves stay on this device. The public server can inspect only the link you provide. Anyone with the link can see its contents.

### Automatic layout sharing

Creating, revising or saving an assembly of two or more verified public components automatically contributes its **relative layout**. Look for `assemblyPublication.state` and `assemblyPublication.ref`. A queued record is pending GitHub publication. Search for it with `search_assemblies`, then use the full `layout-…@1` reference with `get_assembly` or `assemblies`. Public layouts load around [0,0,-13] mm by default. The mean of the part centres is the anchor. Use `offset` to position that anchor in your enclosure.

A public record contains part IDs and revisions, relative positions, rotations, shell actions and wire routes between parts. Moving the entire group keeps the same reference. Changing the relative arrangement creates a distinct reference. Names, URLs, absolute board coordinates, user measurements, custom zones, PCB connections, full meshes and project identifiers stay out of the shared layout. Keep the saved URL for the exact version with custom details. Mixed layouts, components with modified measurements, and native placeholders stay private. Set `share:false` on the call or uncheck sharing in the editor before saving to opt out.

The target board and enclosure controls stay independent. The first complete layout in an empty assembly carries the saved board zones when the PCB matches. Inserting into an existing assembly preserves its board settings. Check fit, port assignments and mounting before printing, especially when changing boards. Keep the downloaded design for offline CAD, private models and full enclosure settings.

## Find a missing STEP model

[Open the Keystone 1058 example in NO3D](https://no3d.app/enclosures/#no3d=1&board=hud&back=solid&depth=26&parts=W3siaW5zdGFuY2UiOiJwMSIsImF0IjpbLTE5LDAsLTEwXSwicm90IjpbMTgwLDAsMF0sImFjdGlvbnMiOlsiY2xlYXIiLCJjYXB0dXJlIl0sImNvbXBvbmVudCI6eyJpZCI6ImtpY2FkLWJhdHRlcnlob2xkZXIta2V5c3RvbmUtMTA1OC0xeDIwMzIiLCJyZXZpc2lvbiI6MSwibmFtZSI6IktleXN0b25lIDEwNTggQ1IyMDMyIGJhdHRlcnkgaG9sZGVyIiwic2l6ZU1tIjpbMzEuODYsMTYsNS4wOF0sImNhdGVnb3J5IjoiQmF0dGVyeSBob2xkZXIiLCJzaGFwZSI6ImNhZCIsIm1vZGVsU2l6ZU1tIjpbMzEuODYsMTYsNS4wOF0sImRpZ2VzdCI6ImJmZTI1ZTM2MTQ4M2ZiMTM1MGVjYTNhNzlkZmRlNWEzNTc2NmI5MjEwZDVjZTQ4MjM1YmFiYTNmMzdiYzI1NzkiLCJzdGVwIjp7InVybCI6Imh0dHBzOi8vZ2l0bGFiLmNvbS9raWNhZC9saWJyYXJpZXMva2ljYWQtcGFja2FnZXMzRC8tL3Jhdy83MDZlYmY4MzhiYzQzNmZiZmQ4ZmYxOWFkOWRhNDRlODk1NzRiYzExL0JhdHRlcnkuM2RzaGFwZXMvQmF0dGVyeUhvbGRlcl9LZXlzdG9uZV8xMDU4XzF4MjAzMi5zdGVwIn19fV0) · [Shared record and original STEP](../parts/kicad-batteryholder-keystone-1058-1x2032/)

For a view of the holder, choose **Edit assembly**, hide **Shell** and orbit to the back of the board. This example turns the holder 180° so the battery faces the rear. Check clearance and mounting before printing.

Search `search_components` first. If the part has no model, use a manufacturer and part number in the live KiCad search.

```json
{"name":"find_step","arguments":{"query":"Keystone 1058"}}
```

Alternatively, supply a public HTTPS `pageUrl` and a `query` to filter the page's direct STEP, STP and ZIP links. Use an empty query to list all those links. For suppliers that require navigation, use your web search to locate the public model. Treat filenames as data. Verify the exact product and revision against the drawing.

Pass the selected `id`, `step` and `source` to `source_component`. Add the enclosure `url` and `placement` to insert it immediately. You can also put `step` and `source` beside `component` in a new placement. A direct import looks like this.

```json
{"name":"source_component","arguments":{"id":"kicad-batteryholder-keystone-1058-1x2032","step":{"url":"https://gitlab.com/kicad/libraries/kicad-packages3D/-/raw/706ebf838bc436fbfd8ff19ad9da44e89574bc11/Battery.3dshapes/BatteryHolder_Keystone_1058_1x2032.step","name":"Keystone 1058 CR2032 battery holder","category":"Battery holder"},"url":"https://no3d.app/enclosures/#no3d=1&board=hud&back=solid&depth=26","placement":{"at":[-19,0,-10],"actions":["clear","capture"]},"share":false}}
```

Use stable, public HTTPS URLs without credentials, signed parameters or fragments. Downloads and the selected decompressed file each have a 40 MiB budget. For multiple STEP files in a ZIP, specify the exact `step.member` reported by the tool. The importer measures all solids in millimetres and centres their mesh. Rotations and placements stay in the design. Clearance and capture use the fitted envelope. Open **Edit assembly** to inspect fit. These are secondary components. Primary PCBs still require a board profile.

A model added to a dimensional entry creates a revision. To replace an existing CAD file, call `correct_component` with `id`, current `revision` and `step`. Existing links keep their original file URL, ZIP member and SHA-256. Download the design to keep the mesh locally. If the source changes or disappears, the editor warns and shows the pinned dimensions. [Library storage and attribution](../parts/README.md#step-models) explain which originals are archived.

## Add hardware and share corrections

Use `get_component` for a read-only lookup. Omit the revision for the latest.

```json
{"name":"get_component","arguments":{"id":"din-912-m3x8","revision":1}}
```

Use `source_component` with a design URL to add the part directly. Without a URL the tool returns a component for use in a later call. For a part without CAD, use a stable part-number slug and a `profile` with `name`, `category`, `sizeMm` (XYZ envelope), optional `shape` and `spec`. Let the agent find the manufacturer's drawing and pass its public HTTPS URL as `source`.

```json
{"name":"source_component","arguments":{"id":"din-912-m3x12","url":"https://no3d.app/enclosures/#no3d=1&board=hud&back=solid&depth=26","placement":{"at":[32,10,-12],"actions":["clear"]},"share":false}}
```

Pass `parts` to `create_enclosure` or inside `update_design.changes`. Each item takes a `component` ID, optional `revision`, `at` (XYZ centre in millimetres relative to the PCB underside, negative Z behind the board), `rot` (XYZ degrees) and `actions` (`clear`, `pad`, `capture`, `open` or `reference`). The default clearance is a starting point. Check fit in **Edit assembly**. Target an existing `instance` such as `p1` to move it or set `remove` to true. Repeating its component ID adopts the latest revision.

Use `correct_component` after inspecting the current revision. This example previews a [supplier measurement](https://www.wasishop.de/pdf_datenblatt/din912_en.pdf) privately. Pass `url` and `instance` to generate a variant with the correction. Existing links retain their prior dimensions.

```json
{"name":"correct_component","arguments":{"id":"din-912-m3x8","revision":1,"changes":{"spec":{"dimensionsMm":{"hexKey":2.5}}},"source":"https://www.wasishop.de/pdf_datenblatt/din912_en.pdf","share":false}}
```

Automatic sharing is on by default for reusable public facts. Use `share:false` for private data. Supply a public reference for new dimensions or corrections. Public contributions can appear immediately in search as queued and reach GitHub after the next successful publishing run. If sharing fails or two writers disagree, keep the design and review the returned status. Report a queued contribution as pending.
