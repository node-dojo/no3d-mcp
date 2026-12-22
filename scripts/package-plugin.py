"""Build a local OpenAI submission draft from the portable NO3D plugin."""
import json
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile

source = Path(__file__).resolve().parents[1] / 'plugin'
manifest = json.loads((source / 'plugin.json').read_text())
config = json.loads((source / 'mcp.json').read_text())
# The portable 1.0.0 schema only allows transport fields on server entries.
# OpenAI submission also requires an explicit authentication declaration.
config['mcpServers']['no3d']['extensions'] = {'com.openai': {'auth': {'type': 'none'}}}
target = Path(f"no3d-plugin-{manifest['version']}.zip")
with ZipFile(target, 'w', compression=ZIP_DEFLATED) as archive:
    archive.write(source / 'plugin.json', 'plugin.json')
    archive.writestr('mcp.json', json.dumps(config, indent=2) + '\n')
    skill = 'skills/no3d-design/SKILL.md'
    archive.write(source / skill, skill)
print(target)
