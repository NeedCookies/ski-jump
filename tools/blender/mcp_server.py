"""Local stdio MCP for the ski-jump Blender asset. Python 3, no dependencies."""
import base64
import json
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile

HERE = Path(__file__).resolve().parent
TOOLS = {
    'scene_info': ('Inspect the saved ski jumper in Blender. Report meshes, dimensions and triangles.', {}),
    'build_jumper': ('Generate the base ski jumper .blend from the project design. Overwrite only with explicit permission.',
                     {'overwrite': {'type': 'boolean', 'default': False}}),
    'render_jumper': ('Render the saved jumper in Blender and return a PNG.',
                      {'view': {'type': 'string', 'enum': ['hero', 'front', 'side', 'back', 'detail', 'boots', 'skis', 'wire', 'base',
                                                             'takeoff', 'flight', 'telemark']}}),
    'export_jumper': ('Export the saved Blender jumper to models/jumper.glb for Three.js.', {}),
}
VERSIONS = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05']


def call(name, args):
    if name not in TOOLS or not isinstance(args, dict):
        raise ValueError('Unknown tool or invalid arguments')
    for key, value in args.items():
        spec = TOOLS[name][1].get(key)
        if not spec or ('enum' in spec and value not in spec['enum']):
            raise ValueError(f'Unsupported argument: {key}')
        if spec['type'] == 'boolean' and not isinstance(value, bool):
            raise ValueError('Expected boolean')
    blender = shutil.which('blender')
    if not blender:
        raise RuntimeError('Blender not found on PATH')
    # Only the bundled worker and predefined operations are callable. No
    # paths, Python expressions, network ports or shell commands from MCP.
    with tempfile.TemporaryDirectory(prefix='ski-jump-') as tmp:
        cmd = [blender, '-b', '--factory-startup', '--offline-mode', '--disable-autoexec',
               '--python-exit-code', '1', '--python', str(HERE / 'worker.py'),
               '--', name, json.dumps(args), tmp]
        result = subprocess.run(cmd, capture_output=True, timeout=110, cwd=HERE)
        if result.returncode:
            raise RuntimeError((result.stdout + result.stderr).decode(errors='replace')[-2000:])
        content = [{'type': 'text', 'text': (Path(tmp) / 'response.json').read_text()}]
        if name == 'render_jumper':
            png = (Path(tmp) / 'render.png').read_bytes()
            content.append({'type': 'image', 'mimeType': 'image/png',
                            'data': base64.b64encode(png).decode('ascii')})
        return content


def handle(msg):
    method = msg['method']
    params = msg.get('params', {})
    if method == 'initialize':
        v = params.get('protocolVersion')
        return {'protocolVersion': v if v in VERSIONS else VERSIONS[0],
                'capabilities': {'tools': {}},
                'serverInfo': {'name': 'ski-jump-blender', 'version': '1.0.0'}}
    if method == 'ping':
        return {}
    if method == 'tools/list':
        return {'tools': [
            {'name': name, 'description': desc,
             'inputSchema': {'type': 'object', 'properties': props, 'additionalProperties': False},
             'annotations': {'readOnlyHint': name in ('scene_info', 'render_jumper'),
                             'openWorldHint': False}}
            for name, (desc, props) in TOOLS.items()]}
    if method == 'tools/call':
        try:
            return {'content': call(params['name'], params.get('arguments', {}))}
        except Exception as exc:
            return {'isError': True, 'content': [{'type': 'text', 'text': str(exc)}]}
    raise LookupError(method)


if __name__ == '__main__':
    for line in sys.stdin:
        reply = {'jsonrpc': '2.0', 'id': None}
        try:
            request = json.loads(line)
            if 'id' not in request:
                continue
            reply['id'] = request['id']
            reply['result'] = handle(request)
        except json.JSONDecodeError:
            reply['error'] = {'code': -32700, 'message': 'Invalid JSON'}
        except LookupError as exc:
            reply['error'] = {'code': -32601, 'message': str(exc)}
        except Exception as exc:
            reply['error'] = {'code': -32600, 'message': str(exc)}
        print(json.dumps(reply), flush=True)
