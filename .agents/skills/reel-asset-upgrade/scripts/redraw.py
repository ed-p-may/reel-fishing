"""Preview or request one reference edit or text-only material using Ed's installed Gemini review runner."""

import argparse
import os
from pathlib import Path
import sys
import tempfile

MODEL = 'gemini-4-neon-high'
RULES = (
    'Only invoke the built-in image-generator for this image request and optionally read_file '
    'on the supplied screenshot if present. No shell commands, other tasks, other agents, file edits, '
    'MCP or web. Leave the generated image in its default artifact location.'
)


def screenshot(path: Path) -> bytes:
    """Accept ordinary PNG screenshots without forwarding text, EXIF or attachments."""
    data = path.read_bytes()
    if not data.startswith(b'\x89PNG\r\n\x1a\n\0\0\0\rIHDR'):
        raise ValueError('Expected a PNG screenshot in before.png')
    offset = 8
    while offset + 12 <= len(data):
        size = int.from_bytes(data[offset:offset + 4], 'big')
        kind = data[offset + 4:offset + 8]
        offset += size + 12
        if kind == b'IEND':
            if not size and offset == len(data):
                return data
            break
        if kind not in (b'IHDR', b'PLTE', b'IDAT', b'tRNS', b'sRGB', b'gAMA', b'cHRM', b'pHYs'):
            raise ValueError(f'Unexpected PNG chunk {kind!r}. Capture a clean PNG screenshot.')
    raise ValueError('Incomplete PNG or extra data after the image')


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, allow_abbrev=False)
    parser.add_argument('study', type=Path, help='Study containing prompt.txt and, for a redraw, before.png')
    parser.add_argument('--generate', action='store_true', help='Send one request to Google Antigravity')
    parser.add_argument('--texture', action='store_true', help='Text-only material. Never attach a frame.')
    args = parser.parse_args()
    source = args.study / 'before.png'
    prompt = (args.study / 'prompt.txt').read_text(encoding='utf-8').strip()
    if not prompt:
        parser.error('Write the art direction in prompt.txt first')

    with tempfile.TemporaryDirectory(prefix='reel-redraw-') as tmp:
        work = Path(tmp).resolve() / 'input'
        logs = work.parent / 'logs'
        work.mkdir()
        logs.mkdir()
        if args.texture:
            source = args.study / 'prompt.txt'
            request = (
                'Generate one original material texture using Nano Banana via invoke_subagent '
                'with TypeName image-generator. Text only. No input images or reference files. '
            )
        else:
            ref = work / 'source.png'
            ref.write_bytes(screenshot(source))
            request = (
                'Perform a single Nano Banana image edit via invoke_subagent with TypeName '
                f'image-generator. Include the full path {ref} in the image-generator prompt '
                'and require that actual file as the input reference via ImagePaths. If reference '
                'editing is unavailable, stop and report the limitation. No text-only substitute. '
                'Return the reference used. '
            )
        request += (
            'Return the actual local output path and exact image model only if explicitly '
            'identified by the image tool. Use this art direction verbatim:\n\n' + prompt
        )
        if not args.generate:
            print(f'Preview only · {MODEL} · {source}\n{request}\n\n{RULES}')
            return 0

        if any(os.getenv(key) for key in ('GEMINI_API_KEY', 'GOOGLE_API_KEY', 'GOOGLE_GEMINI_BASE_URL')):
            parser.error('Check API key or endpoint overrides before using the subscription route')
        sys.path.insert(0, str(Path.home() / '.claude' / 'scripts'))
        import gemini_exec as runner

        # Limit this process to the pilot's single handoff. Keep plan mode and the MCP deny.
        if len(request) > runner.MAX_ARG_PROMPT_CHARS:
            parser.error('Shorten prompt.txt for a single inline handoff')
        runner.READ_COMMANDS = ()
        runner.TOOL_RULES = RULES
        print(f'Antigravity · {MODEL} · {source}', flush=True)
        result = runner.run_once(request, MODEL, work, logs, None, [], attempt=1)
        if not result.ok:
            print(f'{result.kind}: {result.reason}', file=sys.stderr)
            return 75 if result.kind == 'quota' else 1
        print(result.response)
        print('Check the returned image and its reference before accepting the result.')
        return 0


if __name__ == '__main__':
    try:
        sys.exit(main())
    except (OSError, ImportError, ValueError) as error:
        sys.exit(str(error))
