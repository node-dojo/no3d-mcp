[![NO3D MCP — Design enclosures and bins with your agent. Exploded view of the CrowPanel stand.](docs/images/no3d-mcp.png)](https://no3d.app/agents)

<p align="center">
  <strong><a href="https://no3d.app/agents">Get started ↗</a></strong> ·
  <a href="#connect-an-agent">Connect an agent</a> ·
  <a href="#enclosure-generator">Enclosures</a> ·
  <a href="#bin-generator">Bins</a> ·
  <a href="#tools">Tools</a> ·
  <a href="#troubleshooting">Troubleshooting</a>
</p>

**NO3D MCP** turns a board name or drawer measurements into an editable 3D design. Tell your agent what needs to fit. It sends you a link to the [NO3Dfinity](https://no3d.app) editor, where you can compare variations, adjust the model and export STL files.

> Use NO3D to make a desk stand for my 5-inch CrowPanel. Give it a bezel, a lattice back and a 25.5° tilt. Show me a solid back too.

## Explore the finished designs

Choose a preview to open the interactive 3D model. Drag to rotate, scroll or pinch to zoom, and double-click to reset.

| [Stand in 3D&nbsp;↗](https://no3d.app/embed/enclosure/) | [Bins in 3D&nbsp;↗](https://no3d.app/embed/bins/) |
| :---: | :---: |
| [![Assembled CrowPanel stand rotating from its lattice back to its screen and bezel](docs/images/enclosure-orbit.webp)](https://no3d.app/embed/enclosure/) | [![All 14 white bins fitted together in the 336 × 210 mm drawer layout](docs/images/bins-orbit.webp)](https://no3d.app/embed/bins/) |
| Edit [lattice][lattice] · [solid][solid] | [Edit 14 bins][drawer] |

<details>
<summary>Embed these 3D models on your site</summary>

Copy either iframe into an HTML page. Each shows the same finished design as the [agents page](https://no3d.app/agents), with no editor controls. Browsers without WebGL display a still image.

```html
<iframe src="https://no3d.app/embed/enclosure/"
  title="CrowPanel 5-inch lattice desk stand in 3D"
  loading="lazy" style="display:block;width:100%;aspect-ratio:8/5;border:0"></iframe>
```

```html
<iframe src="https://no3d.app/embed/bins/"
  title="14-bin drawer organizer in 3D"
  loading="lazy" style="display:block;width:100%;aspect-ratio:8/5;border:0"></iframe>
```

</details>

## Connect an agent

**[Copy the setup prompt](https://no3d.app/agents)** and paste it into your agent, or add the server below. The hosted Model Context Protocol (MCP) server uses **Streamable HTTP**. You can connect without a local installation, NO3D account or API key.

```text
https://no3d.app/mcp
```

<details>
<summary><strong>Codex</strong> · terminal command</summary>

Run once, then start a new Codex thread.

```sh
codex mcp add no3d-public --url https://no3d.app/mcp
```

Run `codex mcp get no3d-public` to confirm the URL. [Codex MCP guide ↗](https://developers.openai.com/codex/mcp/)

</details>

<details>
<summary><strong>Claude Code</strong> · terminal command</summary>

Run in the project where you want to use NO3D.

```sh
claude mcp add --transport http no3d-public https://no3d.app/mcp
```

Open Claude Code and check the connection with `/mcp`. [Claude Code MCP guide ↗](https://code.claude.com/docs/en/mcp)

</details>

<details>
<summary><strong>Claude Desktop</strong> · custom connector</summary>

1. In Claude, go to **Settings → Connectors** and add a custom web connector.
2. Name it **NO3D**, enter `https://no3d.app/mcp` and choose no authentication.
3. Connect and enable NO3D in your conversation.

A workspace owner may need to add the connector for your team. [Claude connector guide ↗](https://support.claude.com/en/articles/11175166-getting-started-with-custom-connectors-using-remote-mcp)

</details>

<details>
<summary><strong>ChatGPT</strong> · custom MCP server on the web</summary>

1. In ChatGPT on the web, open **Plugins → + → Add custom MCP server**.
2. Use **NO3D** for the name and **Design editable enclosures and drawer organizers** for the description.
3. Enter `https://no3d.app/mcp` as the public endpoint and select no authentication.
4. Review the connection, create the plugin and check the tools below.

Custom servers depend on your account and workspace permissions. [ChatGPT connection guide ↗](https://developers.openai.com/apps-sdk/deploy/connect-chatgpt)

</details>

<details>
<summary><strong>GitHub Copilot in VS Code</strong> · HTTP configuration</summary>

For the Copilot harness, merge the `no3d-public` entry into the existing `mcpServers` object in `~/.copilot/mcp-config.json` or use the full file below for a new configuration.

```json
{
  "mcpServers": {
    "no3d-public": {
      "type": "http",
      "url": "https://no3d.app/mcp"
    }
  }
}
```

If you set `COPILOT_HOME`, use its `mcp-config.json`. [VS Code MCP configuration ↗](https://code.visualstudio.com/docs/agents/reference/mcp-configuration)

</details>

<details>
<summary><strong>Other clients</strong> · remote HTTP or local stdio</summary>

Choose a remote MCP server, select Streamable HTTP, enter `https://no3d.app/mcp` and leave authentication unset. For clients that launch a process, see [local stdio](#local-stdio-with-nodejs-24).

</details>

**Check the connection** by asking your agent to run `list_boards` and find the CrowPanel 5″. Look for ID `hud` and a **132 × 80.3 × 1.6 mm** PCB. Then try either design below.

[Plain-text setup for agents ↗](https://no3d.app/agents/setup.md) · [Local setup](#local-stdio-with-nodejs-24) · [Parameter reference](docs/tools.md)

## Enclosure Generator

> Make a desktop stand for my 5-inch CrowPanel with a bezel and a lattice back. Use a 2.3 mm rib radius, 26 mm back depth, 25.5° tilt, 0 mm desk gap and seed 27. Keep those settings and show me a solid version as well.

[![Exploded CrowPanel desktop stand showing the bezel, PCB, lattice back and mounting screws in the Enclosure Generator](docs/images/enclosure-generator.png)][lattice]

`create_enclosure` · **[Open the lattice stand ↗][lattice]** · [Compare the solid back ↗][solid] · [View exploded render](docs/images/enclosure-exploded.png)

Choose **Exploded** to separate the bezel, board and lattice back. Switch to **Assembled** to check the fit. Under **Plugged In → Connections**, select **USB-C → Removal** to see where the plug could catch on the cover.

**Check the bottom ports before printing.** With a 0 mm desk gap, the editor reports a 19.9 mm clearance shortfall. If you need those ports, try the suggested 22 mm gap and recheck your cables.

<p>
  <img src="docs/images/enclosure-assembled.png" width="49%" alt="Assembled CrowPanel stand with a 25.5° back tilt and the lattice resting on the desk">
  <img src="docs/images/enclosure-usb-c.png" width="49%" alt="The USB-C plug’s removal path overlaps the enclosure edge">
</p>

## Bin Generator

> Use NO3D to lay out bins for a 336 × 210 mm drawer. Make the walls 36 mm high, leave 1 mm between bins and use seed 24. Send me the editable link.

[![Bin Generator showing 14 bins and the drawer width, depth and wall height controls](docs/images/bin-generator.png)][drawer]

`create_bins` · **[Open the 14-bin layout ↗][drawer]**

The drawer fits 8 × 5 cells on a 42 mm grid. Select the 3 × 3 bin at the front and choose **Split**. It becomes two bins, 3 × 2 and 3 × 1. Expand **Parts** to see all 15 bins grouped by size.

<p>
  <img src="docs/images/bin-split.png" width="49%" alt="The 3 × 3 bin selected with Split above it">
  <img src="docs/images/bin-parts.png" width="49%" alt="Parts after the split, showing 15 bins in five sizes">
</p>

[drawer]: https://no3d.app/bins/#no3d=1&width=336&depth=210&height=36&gap=1&seed=24
[lattice]: https://no3d.app/enclosures/#no3d=1&board=hud&back=lattice&front=bezel&placement=desk&stand=true&lean=25.5&footGap=0&ribRadius=2.3&depth=26&seed=27
[solid]: https://no3d.app/enclosures/#no3d=1&board=hud&back=solid&front=bezel&placement=desk&stand=true&lean=25.5&footGap=0&ribRadius=2.3&depth=26&seed=27

## Tools

| Ask your agent to… | Tool | What you get |
| --- | --- | --- |
| Find a board the editor can fit | `list_boards` | Preset IDs and PCB dimensions in mm |
| Reuse a group of parts | `search_assemblies`, `get_assembly`, `save_assembly` | Inspect a layout, save a link or place independent copies |
| Look up a connector, board or fastener | `search_components` | Matching hardware, model references and published measurements where available |
| Inspect a part or a prior revision | `get_component` | Dimensions, source and publication status |
| Find a missing 3D model | `find_step` | KiCad matches or STEP and ZIP download links on a supplied product page |
| Add missing hardware | `source_component` | A measured STEP model, standard fastener or a part from a supplier drawing |
| Correct shared measurements | `correct_component` | A new revision and an optional revised design link |
| Make a case or stand | `create_enclosure` | An editable link with board, cover, placement and clearance settings |
| Organize a drawer | `create_bins` | A link with drawer dimensions, bin wall height, spacing and layout seed |
| Read an existing link | `inspect_design` | The starting parameters encoded in the URL |
| Try a change and keep the original | `update_design` | A new link that preserves the other parameters |

[Tool inputs, ranges and example calls →](docs/tools.md)

### Keep a design editable

- **For another variation**, give your agent the full URL including everything after `#`. Ask it to change just one setting with `update_design`. Keep both links for comparison.
- **For edits you make by hand**, download the design from the editor. The URL describes the starting settings. The agent cannot see later changes in your browser.
- **Before printing**, check the reported adjustments, board revision, mounting holes and cable clearances. The browser generates the export files.

## Reuse an assembly

[Battery and wired speaker](https://no3d.app/enclosures/#no3d=1&board=hud&depth=26&back=solid&assembly=crowpanel-audio@1) · [STEP holder and oval speaker](https://no3d.app/enclosures/#no3d=1&board=hud&depth=26&back=solid&assembly=holder-speaker@1) · [Assembly reference](docs/tools.md#reuse-an-assembly)

> Start with the CrowPanel audio assembly. Move the speaker 4 mm to the left, keep the original wiring, and give me the new assembly link for my next enclosure.

Use the catalog reference `crowpanel-audio@1` or any complete NO3D enclosure link. In **Edit assembly → Assemblies**, save a named revision and use **Insert copy** to reuse it. **Open link** gives your agent the revision with your manual edits. The named revision stays in this browser. Anyone with the full link can inspect the layout. When all parts match public component records, the reusable relative layout also gets a shared reference automatically. Use `share:false` or clear the sharing checkbox before saving to keep it private.

## Component library

Ask for a board from `list_boards`, then add hardware from the [library](LIBRARY.md). For unlisted parts, your agent can [find and import a STEP model](docs/tools.md#find-a-missing-step-model), measure it and place the actual mesh in the assembly. If no model is available, use the supplier drawing for a dimensional envelope.

> Find the Keystone 1058 CR2032 holder, import its STEP file and fit it behind a CrowPanel. Check the variant, share the part with the library and give me the editable enclosure link.

> Fit a 5-inch CrowPanel, add the Adafruit 3923 speaker behind the board, and make a rear sound opening. Check the fit and give me the link.

Open **Edit assembly** to arrange parts, check clearance and change openings. A design keeps the dimensions of the specific revisions you used. Ask for an updated link when you want a newer revision.

**Public contributions** · Sourcing or placing public hardware automatically contributes reusable facts. Corrections append a revision. The shared queue feeds GitHub in batches. Look for `queued`, `published`, or `design-only` in the tool result. Treat community measurements as unverified until you check the original drawing.

**Privacy** · Use `share: false` for private measurements. Keep private files, links, project names and credentials out of part fields. The hosted service receives your tool arguments. The queue and repository receive only public component data, including its source. Public layouts include the relative spacing of parts, rotations, shell actions and connections between parts. Exact enclosure positions, board wiring, custom dimensions and user labels stay in the design link, visible to anyone with that link.

## Local stdio with Node.js 24+

Use this when your agent launches a local program or you want to work on the server.

```sh
git clone https://github.com/node-dojo/no3d-mcp.git
cd no3d-mcp
npm ci
npm test
```

For Codex on macOS or Linux, run this from the checkout.

```sh
codex mcp add no3d-local -- node "$PWD/bin/no3d-mcp.js"
```

<details>
<summary><strong>Local JSON configuration</strong> for stdio clients</summary>

Replace the path with the absolute path to your checkout. If your client cannot find Node, give `command` the full path to the Node.js 24+ executable.

```json
{
  "mcpServers": {
    "no3d-local": {
      "command": "node",
      "args": ["/absolute/path/to/no3d-mcp/bin/no3d-mcp.js"]
    }
  }
}
```

</details>

The local tools can build preset links offline. Sourcing, shared records and publication use the network. You need internet access to open the editor and run the manufacturer CAD tests. To update a clean checkout, run `git pull --ff-only` and `npm ci`, then restart the server.

## Troubleshooting

| Symptom | What to check |
| --- | --- |
| The browser shows HTTP 405 at `/mcp` | Paste the address into your MCP client. For the website, open [no3d.app/agents](https://no3d.app/agents). |
| The agent sees no tools | Confirm the full URL ends in `/mcp`, enable the connector and open a fresh conversation. Check workspace permissions. |
| A component appears in search but cannot be selected | Compare the exact board revision with `list_boards`. Only listed IDs work with `create_enclosure`. |
| A revision opens with unexpected settings | Check that the full fragment survived copying and review `warnings`. Local edits can also reopen with the same link. |
| A published correction is missing | Check `source` in the search result. `cached` or `bundled` indicates a fallback on the hosted server. Refresh a local checkout separately. |

[Report an issue](https://github.com/node-dojo/no3d-mcp/issues) with the client, transport, tool name and a minimal public example. Keep credentials and private project details out of issues.
