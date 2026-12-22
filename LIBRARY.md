# NO3D Components

[NO3D MCP](README.md) uses this library to look up hardware. The [component index](parts/index.json) tracks the highest numeric revision of each published part. A GitHub workflow refreshes it after a part changes on main. To rebuild it from the repository root, run `node scripts/parts-index.js`.

Public device models for enclosure design. Browse the [published catalog](catalog.json) or search the [available STEP files](sources.json). A device enters the catalog when someone requests it. The first source is [Adafruit CAD Parts](https://github.com/adafruit/Adafruit_CAD_Parts). Coverage currently focuses on microcontroller boards.

## Automatic contributions

Both the public server and its local stdio client support [source, placement and correction tools](docs/tools.md#add-hardware-and-share-corrections). The publisher appends numbered JSON files on GitHub and archives digest-verified originals from KiCad. [Other public STEP models](parts/README.md#step-models) retain a checked download reference. The [publish workflow](.github/workflows/contributions.yml) runs on a schedule. Existing records are immutable. Published dimensions are community contributions and may need verification.

## Request a board

Find its ID in the source list, then open an issue with the exact title `Add adafruit-4884`, substituting your product ID. Leave the body blank. The title and GitHub account are public. Keep designs, photos, local files and project details private.

A GitHub workflow fetches the published manufacturer model, derives the board dimensions and preview, then commits a device and catalog entry together. Duplicate requests keep the first record. Maintainers can also run the workflow with the `board` input. The importer accepts a known product ID. It does not read user attachments, custom URLs or a designer's enclosure.

## Use the files

Read `catalog.json` at a Git revision and fetch `devices/<id>.json` at the same revision. Pin the record with your design to reproduce it offline. Each record includes the upstream commit, source URL, SHA-256 digest, CAD notice and model.

- All distances are millimetres. The origin is at the centre of the rectangular PCB footprint on its underside. +Z points toward the component side.
- `w`, `d` and `t` describe the PCB. `h` is the maximum Z above its underside. `below` covers components behind it. Bounds are derived from the dominant PCB solid.
- Circular cutouts give candidate mounting positions and diameters. The smallest matching diameter supplies the common bore. Port tuples give label, edge, centre along edge, width, height, estimated clearance, connector type and bottom Z. USB and JST openings use estimates from named STEP bodies.
- The preview represents the actual tessellated CAD assembly. Decode `mesh.data` as base64 and inflate raw DEFLATE. Read signed little-endian 16-bit XYZ triangle vertices at 0.01 mm per unit. Each consecutive group gives RGB and vertex count.
- Profiles are drafts. Check the board revision, holes, component clearance, connector openings, cable paths and printed fit. Unrecognized connectors need manual placement.

## Local development

Use Node 24. `npm ci --ignore-scripts` installs the STEP reader. `npm test` includes one real download. Run `node scripts/import.js adafruit-4884` and `node scripts/catalog.js` to create an entry locally. `npm run refresh` refreshes the source index for review without modifying any published device.

Upstream Adafruit CAD data and derivatives retain the [Adafruit MIT notice](NOTICE). This repository contains the component importer and public model data. The enclosure application and users’ design files live separately.

## Reusable assemblies

[Examples](assemblies/catalog.json) · [Shared relative layouts](parts/assemblies/index.json) · [Tool guide](docs/tools.md#reuse-an-assembly)

Every contributed group references exact public part revisions. The publisher verifies them against Git before adding a layout. The identifier comes from the arrangement, so a repeated submission can reuse an existing record. The public copy preserves relative placement. Use the original design link or downloaded file to keep board-specific work.

## Components and hardware

[Component history](parts/) · [Searchable STEP sources](part-sources.json) · [Revision format](parts/README.md)

The broader component index covers all STEP files in the pinned upstream tree. Use `findParts("mini oval speaker")` to disambiguate variants. Use `buildPart("adafruit-3923")` to download a source model, measure the complete envelope and render a centred triangle mesh. In this format, divide coordinates by `mesh.scale` when present or by 100 otherwise. Use `build` for a primary PCB and `buildPart` for a placed accessory.

A supplier drawing can also describe an arbitrary component, connector or piece of hardware as a dimensioned envelope. Signed-in maintainers can publish records and corrections through the local component tools. Published dimensions describe the reusable item. Placement, print tolerances and design edits remain with the design. Use the separate numeric revision for each published part. The original [PCB catalog](catalog.json) remains readable by existing clients.

Use [find_step and source_component](docs/tools.md#find-a-missing-step-model) for public STEP models beyond the bundled index. In Node, import `findStep` and `loadStep` from `no3d-mcp/step`. Call `loadStep(id, cad, cad.sha256)` to load a published model and verify its identity.

For a STEP file obtained separately, call `measureStep(bytes)`. It returns a complete centred preview, source digest and bounding dimensions. The function reads bytes in memory. The caller controls local storage. Record a source URL and public dimensions separately from any private model.

## Examples

- [Mini oval speaker, revision 1](parts/adafruit-3923/1.json) records the full CAD envelope. [Revision 2](parts/adafruit-3923/2.json) adds body measurements, lead length, mass and connector pitch from the [manufacturer](https://www.adafruit.com/product/3923). Dimensions follow the model axes.
- [M3 × 8 socket head screw](parts/din-912-m3x8/1.json) records the head, shank and nominal pitch. The overall height includes the head.
