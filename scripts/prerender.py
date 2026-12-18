#!/usr/bin/env python3
"""
Pre-renders the first screen into build/index.html, so the page appears before the JavaScript has
even downloaded (the site is otherwise blank until React runs). Runs automatically after `npm run build`
(the "postbuild" script). Needs Python 3 + Playwright (`pip install playwright && playwright install chromium`);
without them it prints a note and leaves the build untouched.

- Renders the English and the French page (paper theme) with every lazy chunk blocked, so the snapshot is
  exactly React's first render: hero, navigation, placeholders of the right height for the sections below.
- English goes in #root, French in a <template>; a tiny inline script picks the visitor's language and
  theme before the first paint. React then replaces the snapshot with the live page (createRoot).
"""
import functools
import http.server
import pathlib
import sys
import threading

BUILD = pathlib.Path(__file__).resolve().parent.parent / "build"

try:
    from playwright.sync_api import sync_playwright
except ImportError:
    print("prerender: Playwright is not installed, skipped (the site still works, it just paints later).")
    sys.exit(0)

PICK = (
    "<script>(function(){try{"
    "var s=localStorage,l=s.getItem('lang'),t=sessionStorage.getItem('theme'),r=document.getElementById('root');"
    "if(l!=='fr'&&l!=='en')l=(navigator.language||'').toLowerCase().indexOf('fr')===0?'fr':'en';"
    "if(l==='fr'){r.innerHTML=document.getElementById('pre-fr').innerHTML;document.documentElement.lang='fr';}"
    "if(t==='dark'){var m=r.querySelector('.main-container');if(m){m.classList.remove('light-mode');m.classList.add('dark-mode');}}"
    "}catch(e){}})();</script>"
)


def snapshot(browser, base: str, lang: str) -> str:
    page = browser.new_page(viewport={"width": 1300, "height": 900})

    held = []

    def route(r):
        url = r.request.url
        # code-split chunks are left pending (an aborted chunk would crash React.lazy), so the snapshot is
        # exactly the first render with its placeholders; outside requests are refused
        if "/static/js/" in url and ".chunk.js" in url:
            held.append(r)
            return None
        if not url.startswith(base):
            return r.abort()
        return r.continue_()

    page.route("**/*", route)
    page.add_init_script(f"try{{localStorage.setItem('lang','{lang}');sessionStorage.setItem('theme','light')}}catch(e){{}}")
    page.goto(base + "/")
    page.wait_for_selector("#root .hero-name")
    page.wait_for_timeout(300)
    html = page.eval_on_selector("#root", "el => el.innerHTML")
    # the snapshot is taken: release the held chunks so closing the page leaves no pending handlers
    for r in held:
        try:
            r.abort()
        except Exception:
            pass
    try:
        page.unroute_all(behavior="ignoreErrors")
    except Exception:
        pass
    page.close()
    return html


def main():
    index = BUILD / "index.html"
    src = index.read_text(encoding="utf-8")
    if 'id="pre-fr"' in src:
        print("prerender: already done")
        return
    class Quiet(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *args):
            pass

    handler = functools.partial(Quiet, directory=str(BUILD))
    server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    base = f"http://127.0.0.1:{server.server_address[1]}"
    try:
        with sync_playwright() as p:
            browser = p.chromium.launch()
            en, fr = snapshot(browser, base, "en"), snapshot(browser, base, "fr")
            browser.close()
    finally:
        server.shutdown()
    if "hero-name" not in en or "hero-name" not in fr:
        print("prerender: snapshot looks wrong, build left untouched")
        return
    out = src.replace('<div id="root"></div>', f'<div id="root">{en}</div><template id="pre-fr">{fr}</template>{PICK}', 1)
    if out == src:
        print('prerender: <div id="root"></div> not found, build left untouched')
        return
    out, css_kb = inline_css(out)
    index.write_text(out, encoding="utf-8")
    print(f"prerender: first screen added to index.html (EN {len(en) // 1024} KB, FR {len(fr) // 1024} KB before gzip)"
          + (f", main CSS inlined ({css_kb} KB)" if css_kb else ""))


def inline_css(html: str):
    """Put the main stylesheet inside the page. On a slow connection the separate CSS file was downloading
    in parallel with the fonts and the JavaScript, and nothing can paint before it arrives; inlined, it comes
    with the HTML. Only done if the CSS has no url(...) (relative paths would break once moved)."""
    import re
    m = re.search(r'<link href="(/static/css/main\.[0-9a-f]+\.css)" rel="stylesheet">', html)
    if not m:
        return html, 0
    css_file = BUILD / m.group(1).lstrip("/")
    css = css_file.read_text(encoding="utf-8")
    css = re.sub(r"/\*# sourceMappingURL=.*?\*/", "", css)
    if "url(" in css or "</style" in css:
        return html, 0
    return html.replace(m.group(0), f"<style>{css}</style>", 1), len(css) // 1024


if __name__ == "__main__":
    main()
