"""Exercise offline installs and updates in Chromium against a local test origin."""
import os
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from urllib.parse import urlsplit

from playwright.sync_api import Error, expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
PREFIX = "/park/"
FILES = {"": "index.html", "index.html": "index.html", "style.css": "style.css",
         "app.js": "app.js", "sw.js": "sw.js"}
TYPES = {".html": "text/html", ".css": "text/css", ".js": "text/javascript"}
state = {"release": "v1", "break_css": False}


class Handler(BaseHTTPRequestHandler):
    def do_GET(self):
        path = urlsplit(self.path).path
        name = FILES.get(path[len(PREFIX):]) if path.startswith(PREFIX) else None
        if not name or (state["break_css"] and name == "style.css"):
            self.send_error(404)
            return
        file = ROOT / name
        body = file.read_text(encoding="utf-8")
        if name in {"index.html", "sw.js"}:
            body = body.replace(">v1<", f">{state['release']}<").replace(
                "'v1'", f"'{state['release']}'")
        encoded = body.encode()
        self.send_response(200)
        self.send_header("Content-Type", TYPES[file.suffix] + "; charset=utf-8")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(encoded)))
        self.end_headers()
        self.wfile.write(encoded)

    def log_message(self, *_):
        pass


def update(page):
    return page.evaluate("""async () => {
      const reg = await navigator.serviceWorker.ready;
      const found = new Promise(resolve => reg.addEventListener('updatefound', () => {
        const worker = reg.installing;
        const check = () => {
          if (['activated', 'redundant'].includes(worker.state)) resolve(worker.state);
        };
        worker.addEventListener('statechange', check);
        check();
      }, {once:true}));
      await reg.update();
      return Promise.race([found, new Promise((_, reject) =>
        setTimeout(() => reject(Error('worker update did not settle')), 10000))]);
    }""")


def main():
    with ThreadingHTTPServer(("127.0.0.1", 0), Handler) as server:
        Thread(target=server.serve_forever, daemon=True).start()
        url = f"http://127.0.0.1:{server.server_port}{PREFIX}"
        with sync_playwright() as playwright:
            options = {}
            if executable := os.environ.get("CHROMIUM_PATH"):
                options["executable_path"] = executable
            browser = playwright.chromium.launch(**options)

            cold = browser.new_context(offline=True)
            try:
                cold.new_page().goto(url)
            except Error as failure:
                assert "ERR_INTERNET_DISCONNECTED" in str(failure), failure
            else:
                raise AssertionError("A fresh offline context should not see the demo")
            cold.close()
            print("PASS: fresh offline profile has no page")

            context = browser.new_context()
            page = context.new_page()
            page.goto(url)
            expect(page.locator("#status")).to_contain_text("Offline copy ready")
            page.evaluate("caches.open('unrelated-example')")
            context.set_offline(True)
            page.reload()
            expect(page.locator("#release")).to_have_text("v1")
            expect(page.get_by_role("heading")).to_have_text("Fern Loop Park")
            context.set_offline(False)
            print("PASS: warm offline reload from a subdirectory")

            state.update(release="v2", break_css=True)
            assert update(page) == "redundant"
            context.set_offline(True)
            page.reload()
            expect(page.locator("#release")).to_have_text("v1")
            assert page.locator("body").evaluate(
                "e => getComputedStyle(e).marginTop") == "0px"
            context.set_offline(False)
            print("PASS: failed v2 leaves v1 page and stylesheet usable offline")

            state.update(release="v3", break_css=False)
            assert update(page) == "activated"
            context.set_offline(True)
            page.reload()
            expect(page.locator("#release")).to_have_text("v3")
            keys = page.evaluate("caches.keys()")
            assert "unrelated-example" in keys, keys
            assert [k for k in keys if k.startswith("offline-release-starter:")] == [
                f"offline-release-starter:{url}:v3"], keys
            print("PASS: healthy v3 activates, removes stale releases and keeps unrelated caches")
            browser.close()
        server.shutdown()


if __name__ == "__main__":
    main()
