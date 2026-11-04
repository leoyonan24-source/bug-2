#!/usr/bin/env python3
"""Local Scratch editor; repository project and assets are served read-only."""
import argparse
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
from urllib.parse import unquote, urlsplit
import zipfile

TOOLS = Path(__file__).resolve().parent
PROJECT = TOOLS.parents[1] / 'dist' / 'Evolving-Ecosystem.sb3'


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(TOOLS), **kwargs)

    def do_GET(self):
        path = unquote(urlsplit(self.path).path)
        if path == '/favicon.ico':
            self.send_response(204)
            self.end_headers()
            return
        if path == '/healthz':
            return self.send_bytes(json.dumps({'editor': 'scratch-gui-15.3.0',
                                              'project': PROJECT.name}).encode(), 'application/json')
        if path == '/projects/1':
            with zipfile.ZipFile(PROJECT) as archive:
                return self.send_bytes(archive.read('project.json'), 'application/json')
        if path.startswith('/assets/internalapi/asset/') and path.endswith('/get/'):
            name = path[len('/assets/internalapi/asset/'):-len('/get/')]
            if '/' not in name:
                with zipfile.ZipFile(PROJECT) as archive:
                    if name in archive.namelist():
                        return self.send_bytes(archive.read(name), self.guess_type(name))
            return self.send_error(404, 'Asset is not included in this local project')
        # Scratch's media paths are relative to the editor page.
        if path.startswith(('/static/', '/chunks/', '/extension-worker.')):
            self.path = '/gui/package/dist' + path
        super().do_GET()

    def send_bytes(self, data, content_type):
        self.send_response(200)
        self.send_header('Content-Type', content_type)
        self.send_header('Content-Length', str(len(data)))
        self.send_header('Cache-Control', 'no-store')
        self.end_headers()
        self.wfile.write(data)


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--port', type=int, default=8601)
    parser.add_argument('--project', type=Path, default=PROJECT)
    args = parser.parse_args()
    PROJECT = args.project.resolve()
    # Refuse startup if the original project cannot be read.
    with zipfile.ZipFile(PROJECT) as archive:
        json.loads(archive.read('project.json'))
    print(f'Serving Scratch editor on loopback port {args.port}', flush=True)
    ThreadingHTTPServer(('127.0.0.1', args.port), Handler).serve_forever()
