#!/bin/python3
# like `python3 -m http.server` but with cache turned off
from http.server import test, SimpleHTTPRequestHandler

class NoCacheHandler(SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header('Cache-Control', 'no-cache, no-store, must-revalidate')
        self.send_header('Pragma', 'no-cache')
        self.send_header('Expires', '0')
        super().end_headers()

test(NoCacheHandler, port=8088, bind="0.0.0.0")
