# NO3D MCP

Ask your agent to design a case for a board or lay out bins for a drawer. It returns an editable [NO3Dfinity](https://no3d.app) link. Open the 3D model, check clearances, adjust the design and export from your browser.

**[Get started at no3d.app/agents](https://no3d.app/agents)** · [Plain-text setup](https://no3d.app/agents/setup.md) · [Component library](LIBRARY.md)

> Use NO3D to make a desktop stand for my 5-inch CrowPanel with a lattice back and a bezel. Give me an editable link. Then try a solid back and keep both versions.

## Connect an agent

The public MCP server uses Streamable HTTP at `https://no3d.app/mcp`. No API key is needed. Connect it once, then ask for a design. For desktop apps that support remote MCP, add the URL as a custom connector. [Setup by client](https://no3d.app/agents#connect).

### Codex

```sh
codex mcp add no3d-public --url https://no3d.app/mcp
```

### Claude Code

```sh
claude mcp add --transport http no3d-public https://no3d.app/mcp
```

### Local stdio with Node.js 24+

```sh
git clone https://github.com/node-dojo/no3d-mcp.git
cd no3d-mcp
npm ci
npm test
```

Set the client command to `node` and its single argument to the absolute path of `bin/no3d-mcp.js` in that checkout. The local server constructs links offline. Open them online to render and export. No npm registry release is required.

## Tools

| Tool | Result |
| --- | --- |
| `list_boards` | Supported enclosure IDs and PCB dimensions in mm |
| `create_enclosure` | Editable case link with board, front, back, mounting, clearance and lattice settings |
| `create_bins` | Editable bin layout from drawer dimensions, wall height, spacing and seed |
| `inspect_design` | Starting parameters encoded in a link |
| `update_design` | Another link with specific changes, preserving the original |
| `search_components` | Hardware records, dimensions and manufacturer STEP references and the data source |

Always share the full URL including the fragment. Later edits live in the browser. Download the design to preserve a complete copy. Tool results report adjustments to the editor's parameter ranges. Verify the board revision, connector openings and fit before printing.

## Component library

The [library](LIBRARY.md) supports the tools with manufacturer references, derived board models and versioned corrections. A catalog record alone does not add a fitted editor preset. Use `list_boards` for supported presets. See [component revisions](parts/README.md) for the correction format.

Hosted search refreshes the public [board](catalog.json) and [component](parts/index.json) indexes at five-minute intervals on demand. Searches run on the server. No query or design goes to GitHub. Check the returned source (`github`, `cached` or `bundled`) if a recent correction is missing. Local stdio uses the bundled snapshot. Pull the latest changes to update it.

The six public tools never publish a design or submit a library change. Shared additions use the [public contribution workflow](LIBRARY.md#request-a-board). Send only the parameters needed for the design to the hosted service. People with a link can see those parameters.
