"""Optional browser integration tests. Run with Python and Playwright installed."""
import functools
import http.server
import os
from pathlib import Path
import tempfile
import threading
from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[1]
handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(ROOT))
server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler)
threading.Thread(target=server.serve_forever, daemon=True).start()
url = f"http://127.0.0.1:{server.server_port}/"

def center(locator):
    box = locator.bounding_box()
    assert box, "Element must be visible"
    return box["x"] + box["width"] / 2, box["y"] + box["height"] / 2

def drag(page, source, target):
    source.scroll_into_view_if_needed()
    a, b = center(source), center(target)
    page.mouse.move(*a)
    page.mouse.down()
    page.mouse.move(*b, steps=12)
    page.mouse.up()

try:
    with sync_playwright() as p:
        opts = {"headless": True, "args": ["--no-sandbox"]}
        if os.getenv("CHROMIUM_PATH"):
            opts["executable_path"] = os.environ["CHROMIUM_PATH"]
        browser = p.chromium.launch(**opts)
        page = browser.new_page(viewport={"width": 1500, "height": 900}, accept_downloads=True)
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.goto(url)
        expect(page.locator("#truth-table tbody tr")).to_have_count(4)
        expect(page.locator("#truth-table tr.active")).to_have_text("0000")
        page.get_by_role("button", name="Toggle A", exact=True).click()
        expect(page.locator("#truth-table tr.active")).to_have_text("1010")
        page.get_by_role("button", name="Toggle B", exact=True).click()
        expect(page.locator("#truth-table tr.active")).to_have_text("1101")
        print("PASS: half-adder live signals and active truth table")

        # Drag a gate and verify the wire geometry follows it.
        gate = page.locator('.node[data-type="XOR"]')
        x, y = center(gate.locator(".node-name"))
        page.mouse.move(x, y); page.mouse.down(); page.mouse.move(x+55,y+35,steps=10); page.mouse.up()
        assert "405px" in (gate.get_attribute("style") or "")
        page.reload()
        assert "405px" in (gate.get_attribute("style") or "")
        expect(page.locator("#truth-table tr.active")).to_have_text("1101")
        print("PASS: node drag and local restore")

        # Start a new circuit and connect it by both supported methods.
        page.once("dialog", lambda dialog: dialog.accept())
        page.locator("#clear-button").click()
        page.locator('.component[data-type="INPUT"]').click()
        page.locator('.component[data-type="NOT"]').click()
        page.locator('.component[data-type="OUTPUT"]').click()
        out = page.locator('.node[data-type="INPUT"] .out')
        inv = page.locator('.node[data-type="NOT"] .in')
        drag(page,out,inv)
        expect(page.locator("#counts")).to_contain_text("1 wires")
        page.locator('.node[data-type="NOT"] .out').click()
        page.locator('.node[data-type="OUTPUT"] .in').click()
        expect(page.locator("#counts")).to_contain_text("2 wires")
        expect(page.locator("#truth-table tr.active")).to_have_text("01")
        print("PASS: palette, drag wiring, click wiring, NOT circuit")

        # Export, clear and import; then delete a wire through its keyboard selection.
        with page.expect_download() as download:
            page.locator("#export-button").click()
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp)/"circuit.json"
            download.value.save_as(path)
            page.once("dialog", lambda dialog: dialog.accept())
            page.locator("#clear-button").click()
            page.locator("#import-file").set_input_files(str(path))
            expect(page.locator("#counts")).to_contain_text("2 wires")
            expect(page.locator("#truth-table tr.active")).to_have_text("01")
        wire = page.locator(".wire-target").first
        wire.focus(); page.keyboard.press("Enter"); page.locator("#delete-button").click()
        expect(page.locator("#counts")).to_contain_text("1 wires")
        expect(page.locator("#truth-table tr.active")).to_have_text("0?")
        print("PASS: import/export and wire deletion")

        # Verify the interface has no body-level horizontal overflow on mobile.
        page.set_viewport_size({"width": 390, "height": 844})
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        assert not errors, errors
        print("PASS: responsive layout and no browser exceptions")
        browser.close()
finally:
    server.shutdown()
