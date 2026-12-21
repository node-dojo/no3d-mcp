# Component revisions

Each public part has a stable ID and a directory. Files such as `1.json` and `2.json` are successive, complete records. Use the highest numeric revision for new placements. Keep the exact revision and its geometry with an existing design. A correction creates a new file and records the prior revision, changed fields and evidence URL. A second writer with a stale base should read the latest record and reconcile its evidence. Never force-push or overwrite a revision.

| Field | Meaning |
|---|---|
| `id`, `revision`, `previous` | Public identifier and ancestry |
| `category`, `name` | Part type and product identifier |
| `sizeMm` | Local XYZ envelope, or the substrate dimensions for a primary PCB |
| `shape` | CAD, box, cylinder, screw, washer, nut or PCB |
| `source` | Public reference for this revision |
| `cad` | Optional upstream model ID, source commit, license and STEP digest |
| `spec` | Optional numeric reference dimensions in millimetres, except `massG` in grams |
| `changed` | Fields updated in this revision |
| `board` | Optional PCB hole pattern, bore or connector data for assembly and enclosure clients |

[Available source models](../part-sources.json) are discovery candidates. The source index includes assemblies, cables and separate variants. A model's bounding box can include protruding leads or brackets. Keep published body measurements distinct from the CAD envelope. Check revision, orientation and physical fit.

The repository stores public part data. Keep private measurements, purchased files, quotes, local paths, messages, placement and enclosure-specific clearances outside the catalog. A public data-sheet link can support a dimensioned envelope without redistribution of a vendor file. Public write operations require repository permission. The PCB issue workflow remains available for listed primary boards.
