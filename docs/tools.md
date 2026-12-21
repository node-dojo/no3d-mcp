# NO3D MCP tool reference

[Setup](../README.md#connect-an-agent) · [Enclosure example](../README.md#enclosure-generator) · [Bin example](../README.md#bin-generator) · [Component library](../LIBRARY.md)

Use `tools/list` to read the server’s current schemas. Each JSON block below is the `params` object for an MCP `tools/call` request. The server returns JSON in both `structuredContent` and text. Check `isError` before using a result.

Dimensions are millimetres. Tilt is in degrees. Supply numbers without units. The editor fills in omitted settings. If a number exceeds the supported range, the server returns the adjusted value and a warning.

## 1. Find a fitted board

```json
{"name":"list_boards","arguments":{}}
```

Match the hardware revision to a returned `boards[]` entry. Each entry gives an `id`, a name and `pcbMm` in width, depth, thickness order. For example, the CrowPanel 5″ uses `hud` and measures **132 × 80.3 × 1.6 mm** at the PCB. The finished case needs more room.

| Board family | Preset IDs |
| --- | --- |
| Raspberry Pi | `pi4` (4 B), `zero` (Zero 2 W) |
| ESP32 | `esp32` (DevKitC V4), `s3` (ESP32-S3 DevKitC-1) |
| Arduino | `uno` (Uno R3), `nano` (Nano) |
| Displays | `t18`, `t20`, `t28`, `es3c28p` (touch), `es3n28p` (non-touch), `hud` (CrowPanel 5″) |
| Rectangular example | `custom` |

### Look up other hardware

```json
{"name":"search_components","arguments":{"query":"M3 screw","offset":0}}
```

Search by keywords, part number or category. `query` is required. Each page has up to ten `items`. Use `nextOffset` as the next `offset` until it is null. A record can include a STEP reference, measured dimensions, a drawing or a numbered revision. Confirm the source and units before using those dimensions.

**A search hit alone does not establish fit.** Only IDs from `list_boards` are accepted by `create_enclosure`. If you cannot identify the exact board, ask for a revision or measurements. Do not quietly substitute a similar preset.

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
| `front` | `bare`, `bezel`, `lattice` | Front cover |
| `placement` | `desk`, `free`, `wall`, `floor` | Support or mounting position |
| `stand` | `true`, `false` | Stand for desk or free placement |
| `lean` | 0–36° | Stand tilt |
| `footGap` | 0–36 | Gap above the desk |
| `depth` | 8–39 | Height to the PCB underside. Measure the complete case separately. |
| `wall` | 1.6–4.5 | Solid wall thickness |
| `ribRadius` | 1–5.8 | Lattice rib radius |
| `cornerRadius` | 1–12 | Corner radius |
| `pcbWidth`, `pcbDepth` | 54–74, 36–52 | PCB size for `custom` only |
| `seed` | Integer 1–999 | Pattern variation |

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
