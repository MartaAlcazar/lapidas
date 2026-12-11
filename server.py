#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""
Servidor local para "El Cementerio de la Fiesta" - Creador de Lápidas.
Compatible con Python 2.7 y Python 3.x sin dependencias externas.
"""

from __future__ import print_function
import base64
import io
import json
import mimetypes
import os
import re
import socket
import sys
import threading
import time
import uuid

try:
    from http.server import BaseHTTPRequestHandler, HTTPServer
    from socketserver import ThreadingMixIn
    from urllib.parse import urlparse, unquote
    PY3 = True
except ImportError:
    from BaseHTTPServer import BaseHTTPRequestHandler, HTTPServer
    from SocketServer import ThreadingMixIn
    from urlparse import urlparse
    from urllib import unquote
    PY3 = False

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
PUBLIC_DIR = os.path.join(BASE_DIR, "public")
DATA_DIR = os.path.join(BASE_DIR, "data")
IMAGES_DIR = os.path.join(DATA_DIR, "images")
DB_FILE = os.path.join(DATA_DIR, "lapidas.json")
SETTINGS_FILE = os.path.join(DATA_DIR, "settings.json")

DATA_LOCK = threading.Lock()
DEFAULT_PORT = 8080

DEFAULT_SETTINGS = {
    "partyTitle": u"El cementerio",
    "partySubtitle": u"Crea tu propia lápida",
    "partyDate": time.strftime("%Y"),
    "allowVoting": True,
    "preferredHostIp": ""
}


def ensure_dirs():
    for d in (DATA_DIR, IMAGES_DIR):
        if not os.path.exists(d):
            os.makedirs(d)


def read_json_file(path, default_value):
    if not os.path.exists(path):
        return default_value
    try:
        with io.open(path, "r", encoding="utf-8") as f:
            return json.load(f)
    except Exception:
        return default_value


def write_json_file(path, data):
    tmp_path = path + ".tmp"
    content = json.dumps(data, ensure_ascii=False, indent=2)
    if not PY3 and isinstance(content, str):
        content = content.decode("utf-8")
    with io.open(tmp_path, "w", encoding="utf-8") as f:
        f.write(content)
    if os.path.exists(path):
        try:
            os.remove(path)
        except Exception:
            pass
    os.rename(tmp_path, path)


def load_tombstones():
    data = read_json_file(DB_FILE, [])
    if not isinstance(data, list):
        return []
    return data


def save_tombstones(items):
    write_json_file(DB_FILE, items)


def load_settings():
    saved = read_json_file(SETTINGS_FILE, {})
    merged = dict(DEFAULT_SETTINGS)
    if isinstance(saved, dict):
        merged.update(saved)
    return merged


def save_settings(settings):
    write_json_file(SETTINGS_FILE, settings)


def get_lan_ips():
    ips = []
    # Primary route detection via UDP socket (no packets actually sent)
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.settimeout(0.5)
        s.connect(("8.8.8.8", 80))
        primary_ip = s.getsockname()[0]
        s.close()
        if primary_ip and not primary_ip.startswith("127."):
            ips.append(primary_ip)
    except Exception:
        pass

    # Fallback: enumerate host interface addresses
    try:
        hostname = socket.gethostname()
        _, _, addr_list = socket.gethostbyname_ex(hostname)
        for ip in addr_list:
            if ip and not ip.startswith("127.") and ip not in ips:
                ips.append(ip)
    except Exception:
        pass

    if not ips:
        ips.append("127.0.0.1")
    return ips


def decode_data_url(data_url):
    if not data_url or not isinstance(data_url, (str, type(u""))):
        return None
    match = re.match(r"^data:image/(png|jpeg|jpg|webp);base64,(.+)$", data_url, re.DOTALL)
    if not match:
        return None
    b64_data = match.group(2)
    return base64.b64decode(b64_data)


def sanitize_id(raw_id):
    return re.sub(r"[^a-zA-Z0-9_-]", "", raw_id or "")


class ThreadedHTTPServer(ThreadingMixIn, HTTPServer):
    daemon_threads = True
    allow_reuse_address = True


class LapidasHandler(BaseHTTPRequestHandler):
    server_version = "LapidasPartyServer/1.0"

    def log_message(self, format, *args):
        # Clean concise console log
        sys.stdout.write("[%s] %s - %s\n" % (
            time.strftime("%H:%M:%S"),
            self.client_address[0],
            format % args
        ))
        sys.stdout.flush()

    def send_json(self, obj, status=200):
        body = json.dumps(obj, ensure_ascii=False)
        if PY3:
            raw = body.encode("utf-8")
        else:
            raw = body.encode("utf-8") if isinstance(body, unicode) else body
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(raw)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(raw)

    def send_error_json(self, status, message):
        self.send_json({"error": message}, status=status)

    def read_json_body(self, max_bytes=12 * 1024 * 1024):
        try:
            length = int(self.headers.get("Content-Length", "0"))
        except ValueError:
            return None, "Invalid Content-Length"
        if length <= 0:
            return {}, None
        if length > max_bytes:
            return None, "Payload too large"
        raw = self.rfile.read(length)
        try:
            text = raw.decode("utf-8")
            return json.loads(text), None
        except Exception as e:
            return None, "Invalid JSON: %s" % str(e)

    def serve_file(self, file_path, cache_control="no-cache"):
        if not os.path.isfile(file_path):
            self.send_error(404, "Not found")
            return
        ctype, _ = mimetypes.guess_type(file_path)
        if not ctype:
            if file_path.endswith(".js"):
                ctype = "application/javascript"
            elif file_path.endswith(".css"):
                ctype = "text/css"
            elif file_path.endswith(".svg"):
                ctype = "image/svg+xml"
            else:
                ctype = "application/octet-stream"
        if ctype.startswith("text/") or ctype in ("application/javascript", "application/json"):
            ctype += "; charset=utf-8"

        try:
            with open(file_path, "rb") as f:
                data = f.read()
            self.send_response(200)
            self.send_header("Content-Type", ctype)
            self.send_header("Content-Length", str(len(data)))
            self.send_header("Cache-Control", cache_control)
            self.end_headers()
            self.wfile.write(data)
        except Exception:
            self.send_error(500, "Failed to read file")

    def do_GET(self):
        parsed = urlparse(self.path)
        path = unquote(parsed.path)

        # API routes
        if path == "/api/info":
            with DATA_LOCK:
                settings = load_settings()
                items = load_tombstones()
            ips = get_lan_ips()
            port = self.server.server_address[1]
            active_ip = settings.get("preferredHostIp") or ""
            if active_ip not in ips:
                active_ip = ips[0]
            self.send_json({
                "mode": "local",
                "ips": ips,
                "activeIp": active_ip,
                "port": port,
                "joinUrl": "http://%s:%d" % (active_ip, port),
                "settings": settings,
                "stats": {
                    "total": len(items),
                    "printed": sum(1 for x in items if x.get("printed")),
                    "pending": sum(1 for x in items if not x.get("printed"))
                }
            })
            return

        if path == "/api/tombstones":
            with DATA_LOCK:
                items = load_tombstones()
            # Newest first
            items_sorted = sorted(items, key=lambda x: x.get("createdAt", 0), reverse=True)
            self.send_json({"tombstones": items_sorted})
            return

        if path.startswith("/images/"):
            filename = os.path.basename(path[len("/images/"):])
            safe = re.sub(r"[^a-zA-Z0-9._-]", "", filename)
            img_path = os.path.join(IMAGES_DIR, safe)
            self.serve_file(img_path, cache_control="public, max-age=3600")
            return

        # SPA routes -> serve index.html
        if path in ("/", "/cementerio", "/imprimir", "/proyector", "/taller"):
            self.serve_file(os.path.join(PUBLIC_DIR, "index.html"))
            return

        # Static files under public/
        rel_path = path.lstrip("/")
        norm = os.path.normpath(os.path.join(PUBLIC_DIR, rel_path))
        if not norm.startswith(os.path.normpath(PUBLIC_DIR)):
            self.send_error(403, "Forbidden")
            return
        if os.path.isfile(norm):
            self.serve_file(norm)
            return

        # Fallback to SPA index
        self.serve_file(os.path.join(PUBLIC_DIR, "index.html"))

    def do_POST(self):
        parsed = urlparse(self.path)
        path = unquote(parsed.path)

        if path == "/api/tombstones":
            payload, err = self.read_json_body()
            if err:
                self.send_error_json(400, err)
                return

            design = payload.get("design") or {}
            image_data_url = payload.get("imageDataUrl")
            img_bytes = decode_data_url(image_data_url)
            if not img_bytes:
                self.send_error_json(400, "Missing or invalid tombstone image")
                return

            tid = uuid.uuid4().hex[:10]
            img_filename = "%s.png" % tid
            img_path = os.path.join(IMAGES_DIR, img_filename)
            with open(img_path, "wb") as f:
                f.write(img_bytes)

            with DATA_LOCK:
                items = load_tombstones()
                next_num = 1
                if items:
                    next_num = max(x.get("number", 0) for x in items) + 1

                entry = {
                    "id": tid,
                    "number": next_num,
                    "createdAt": int(time.time() * 1000),
                    "imageUrl": "/images/%s" % img_filename,
                    "author": (payload.get("author") or design.get("name") or u"Anónimo")[:60],
                    "design": {
                        "header": (design.get("header") or "")[:40],
                        "name": (design.get("name") or "")[:60],
                        "dates": (design.get("dates") or "")[:40],
                        "epitaph": (design.get("epitaph") or "")[:240],
                        "cause": (design.get("cause") or "")[:140],
                        "shape": design.get("shape", "arch"),
                        "stone": design.get("stone", "carrara"),
                        "font": design.get("font", "ibarra"),
                        "hierarchy": design.get("hierarchy", "monumental"),
                        "nameSize": design.get("nameSize", "md"),
                        "epitaphSize": design.get("epitaphSize", "md"),
                        "caseMode": design.get("caseMode", "auto"),
                        "ornament": design.get("ornament", "laurel"),
                        "decorations": list(design.get("decorations") or [])[:6],
                        "border": design.get("border", "double"),
                        "engraving": design.get("engraving", "chiseled"),
                        "moss": design.get("moss", 20),
                        "cracks": design.get("cracks", 15),
                        "hasPhoto": bool(design.get("hasPhoto", False))
                    },
                    "reactions": {
                        "candles": 0,
                        "flowers": 0,
                        "cry": 0,
                        "laugh": 0
                    },
                    "votes": {
                        "graciosa": 0,
                        "dramatica": 0,
                        "poetica": 0
                    },
                    "printed": False,
                    "printedCount": 0
                }
                items.append(entry)
                save_tombstones(items)

            self.send_json({"tombstone": entry}, status=201)
            return

        # Reactions / votes: /api/tombstones/<id>/react
        m_react = re.match(r"^/api/tombstones/([a-zA-Z0-9_-]+)/react$", path)
        if m_react:
            tid = sanitize_id(m_react.group(1))
            payload, err = self.read_json_body(max_bytes=64 * 1024)
            if err:
                self.send_error_json(400, err)
                return

            kind = payload.get("kind")
            delta = 1 if payload.get("delta", 1) >= 0 else -1

            with DATA_LOCK:
                items = load_tombstones()
                target = None
                for item in items:
                    if item.get("id") == tid:
                        target = item
                        break
                if not target:
                    self.send_error_json(404, "Tombstone not found")
                    return

                if kind in ("candles", "flowers", "cry", "laugh"):
                    cur = target.setdefault("reactions", {}).get(kind, 0)
                    target["reactions"][kind] = max(0, cur + delta)
                elif kind in ("graciosa", "dramatica", "poetica"):
                    cur = target.setdefault("votes", {}).get(kind, 0)
                    target["votes"][kind] = max(0, cur + delta)
                else:
                    self.send_error_json(400, "Unknown reaction kind")
                    return

                save_tombstones(items)

            self.send_json({"tombstone": target})
            return

        # Mark printed: /api/tombstones/<id>/printed
        m_print = re.match(r"^/api/tombstones/([a-zA-Z0-9_-]+)/printed$", path)
        if m_print:
            tid = sanitize_id(m_print.group(1))
            payload, err = self.read_json_body(max_bytes=64 * 1024)
            if err:
                self.send_error_json(400, err)
                return

            with DATA_LOCK:
                items = load_tombstones()
                target = None
                for item in items:
                    if item.get("id") == tid:
                        target = item
                        break
                if not target:
                    self.send_error_json(404, "Tombstone not found")
                    return

                printed_val = payload.get("printed")
                if printed_val is None:
                    target["printed"] = not bool(target.get("printed"))
                else:
                    target["printed"] = bool(printed_val)
                if target["printed"] and payload.get("increment", True):
                    target["printedCount"] = int(target.get("printedCount", 0)) + 1
                save_tombstones(items)

            self.send_json({"tombstone": target})
            return

        # Batch mark printed
        if path == "/api/tombstones/batch-printed":
            payload, err = self.read_json_body(max_bytes=64 * 1024)
            if err:
                self.send_error_json(400, err)
                return
            ids = set(payload.get("ids") or [])
            with DATA_LOCK:
                items = load_tombstones()
                for item in items:
                    if item.get("id") in ids:
                        item["printed"] = True
                        item["printedCount"] = int(item.get("printedCount", 0)) + 1
                save_tombstones(items)
            self.send_json({"ok": True, "count": len(ids)})
            return

        # Update settings
        if path == "/api/settings":
            payload, err = self.read_json_body(max_bytes=64 * 1024)
            if err:
                self.send_error_json(400, err)
                return
            with DATA_LOCK:
                settings = load_settings()
                for key in ("partyTitle", "partySubtitle", "partyDate", "preferredHostIp"):
                    if key in payload and isinstance(payload[key], (str, type(u""))):
                        settings[key] = payload[key][:100]
                if "allowVoting" in payload:
                    settings["allowVoting"] = bool(payload["allowVoting"])
                save_settings(settings)
            self.send_json({"settings": settings})
            return

        self.send_error_json(404, "Endpoint not found")

    def do_DELETE(self):
        parsed = urlparse(self.path)
        path = unquote(parsed.path)
        m_del = re.match(r"^/api/tombstones/([a-zA-Z0-9_-]+)$", path)
        if not m_del:
            self.send_error_json(404, "Endpoint not found")
            return
        tid = sanitize_id(m_del.group(1))
        with DATA_LOCK:
            items = load_tombstones()
            remaining = [x for x in items if x.get("id") != tid]
            if len(remaining) == len(items):
                self.send_error_json(404, "Tombstone not found")
                return
            save_tombstones(remaining)
        img_path = os.path.join(IMAGES_DIR, "%s.png" % tid)
        if os.path.isfile(img_path):
            try:
                os.remove(img_path)
            except Exception:
                pass
        self.send_json({"ok": True, "id": tid})


def main():
    ensure_dirs()
    port = DEFAULT_PORT
    if len(sys.argv) > 1:
        try:
            port = int(sys.argv[1])
        except ValueError:
            pass
    elif os.environ.get("PORT"):
        try:
            port = int(os.environ.get("PORT"))
        except ValueError:
            pass

    server = ThreadedHTTPServer(("0.0.0.0", port), LapidasHandler)
    ips = get_lan_ips()
    print("=" * 60)
    print("  EL CEMENTERIO DE LA FIESTA - Taller de Lapidas")
    print("=" * 60)
    print("  En este ordenador:")
    print("    Taller:      http://localhost:%d/" % port)
    print("    Cementerio:  http://localhost:%d/cementerio" % port)
    print("    Impresion:   http://localhost:%d/imprimir" % port)
    print("")
    print("  Para invitados en el mismo Wi-Fi (escaneando QR):")
    for ip in ips:
        print("    -> http://%s:%d/" % (ip, port))
    print("=" * 60)
    print("  Pulsa Ctrl+C para detener el servidor.")
    sys.stdout.flush()

    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nServidor detenido.")
        server.server_close()


if __name__ == "__main__":
    main()
