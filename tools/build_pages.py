#!/usr/bin/env python3
#makes 404 and misc, puts my top bar on the cosmos tool and updates the css and js links
#run this after changing css, js, the footer or anything in here
#python3 tools/build_pages.py
import hashlib, os, re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

#misc isn't done yet so it says under construction
#when it is, set this to True, run this again, link to it and put this back in sitemap.xml
#<url><loc>https://msaunders.dev/misc/</loc><priority>0.5</priority></url>
MISC_LIVE = False

with open(os.path.join(ROOT, "index.html"), encoding="utf-8") as f:
    _idx = f.read()
FOOT = re.search(r'<footer class="foot">.*?</footer>', _idx, re.S).group(0)


#breadcrumb, the only way back home from these pages
def crumb(trail):
    parts = ['<a href="/">msaunders.dev</a>']
    for label, href in trail:
        parts.append('<span class="crumb__sep">/</span>')
        parts.append('<a href="{}">{}</a>'.format(href, label) if href else "<span>{}</span>".format(label))
    return ('  <div class="wrap">\n'
            '    <nav class="crumb" aria-label="Breadcrumb">\n      '
            + "".join(parts)
            + '\n    </nav>\n  </div>')


ASSETS = ("css/site.css", "js/site.js", "js/cosmos.js", "js/install.js",
          "pages/projects/crucible/css/crucible.css",
          "pages/projects/crucible/js/flame.js",
          "pages/projects/tiny/css/tiny.css",
          "pages/projects/tiny/app/term.js",
          "pages/projects/smallm/css/smallm.css",
          "pages/projects/smallm/js/rain.js",
          "files/images/favicon.svg", "files/images/favicon.png",
          "files/docs/matthew-saunders-resume.pdf")


#top bar for the cosmos.js tool
#pages/projects/cosmos is a copy of the tool's web folder, so this puts my bar back on after every copy

COSMOS_BAR_CSS = """<style>
/* my top bar, tools/build_pages.py adds it */
:root { --site-bar-h: 40px; color-scheme: dark; }
.site-bar {
  display: flex; align-items: center; flex-wrap: nowrap;
  gap: 12px; height: var(--site-bar-h);
  padding: 0 20px;
  border-bottom: 1px solid var(--line);
}
/* the tool fills the whole window so this makes room for the bar
   40px is typed out because a var breaks the vh backup */
@media not all and (max-width: 900px) {
  .app { height: calc(100vh - 40px); height: calc(100dvh - 40px); }
}
.site-bar__back {
  display: inline-flex; align-items: center;
  color: var(--fg-3); text-decoration: none;
  padding: 5px 2px; flex: none;
  transition: color .15s;
}
/* drawn because the font turns <- into something else */
.site-bar__back svg {
  width: 14px; height: 14px; display: block;
  fill: none; stroke: currentColor; stroke-width: 1.5;
  stroke-linecap: round; stroke-linejoin: round;
}
.site-bar__back:hover { color: var(--fg); }
.site-bar__name {
  font: 500 15px/15px var(--font); color: var(--fg);
  letter-spacing: 0; margin: 0; flex: none;
}
/* ~ sits low in this font */
.site-bar__mark { color: var(--fg-3); }
.site-bar__tilde { position: relative; top: -0.09375em; }
/* gets cut off instead of wrapping */
.site-bar__repo {
  font: 400 12px/15px var(--font); color: var(--fg-3);
  text-decoration: none; transition: color .15s;
  min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}
.site-bar__repo:hover { color: var(--fg); text-decoration: underline; }
</style>
"""

COSMOS_BAR = """<header class="site-bar">
  <a class="site-bar__back" href="/" aria-label="Back to msaunders.dev"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M13 8H3M7 4L3 8l4 4"/></svg></a>
  <h1 class="site-bar__name"><span class="site-bar__mark"><span class="site-bar__tilde">~</span>/</span>cosmos.js</h1>
  <a class="site-bar__repo" href="https://github.com/mattsaund/cosmos.js"
     target="_blank" rel="noopener">github.com/mattsaund/cosmos.js</a>
</header>
"""

#stops dark reader from recoloring it
COSMOS_LOCK = '<meta name="darkreader-lock">\n'

#link previews, uses the title and description the tool already has
COSMOS_PREVIEW = """<!-- link previews, tools/build_pages.py adds them -->
<meta property="og:type" content="website">
<meta property="og:site_name" content="msaunders.dev">
<meta property="og:url" content="https://msaunders.dev/cosmos/">
<meta property="og:title" content="{}">
<meta property="og:description" content="{}">
<meta property="og:image" content="https://msaunders.dev/files/images/og/cosmos.png">
<meta property="og:image:type" content="image/png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="The cosmos.js page">
<meta name="twitter:card" content="summary_large_image">
"""

#finds the tool's own bar and anything this already added so nothing gets added twice
UPSTREAM_BAR = re.compile(r'<header class="bar">.*?</header>\s*', re.S)
OWN_BAR = re.compile(r'<header class="site-bar">.*?</header>\s*', re.S)
OWN_CSS = re.compile(r'<style>\s*/\* my top bar.*?</style>\s*', re.S)
OWN_LOCK = re.compile(re.escape(COSMOS_LOCK))
OWN_PREVIEW = re.compile(r'<!-- link previews, tools.*?<meta name="twitter:card"[^>]*>\n', re.S)


#puts the bar on the cosmos page
def cosmos_bar():
    path = os.path.join(ROOT, "pages", "projects", "cosmos", "index.html")
    if not os.path.exists(path):
        print("  cosmos page: not present, skipped")
        return
    with open(path, encoding="utf-8") as fh:
        html = fh.read()
    before = html

    #take the old one out first so changes up there show up
    had_upstream = bool(UPSTREAM_BAR.search(html))
    html = UPSTREAM_BAR.sub("", html, count=1)
    html = OWN_BAR.sub("", html, count=1)
    html = OWN_CSS.sub("", html, count=1)
    html = OWN_LOCK.sub("", html, count=1)
    html = OWN_PREVIEW.sub("", html, count=1)

    title = re.search(r"<title>(.*?)</title>", html)
    desc = re.search(r'<meta name="description" content="(.*?)">', html)
    if "<body>\n" not in html or "</head>" not in html or "<head>\n" not in html or not title or not desc:
        print("  pages/projects/cosmos/index.html       SHAPE CHANGED, bar NOT added")
        return
    #right after the charset so dark reader sees it early
    charset = '<head>\n<meta charset="utf-8">\n'
    if charset in html:
        html = html.replace(charset, charset + COSMOS_LOCK, 1)
    else:
        html = html.replace("<head>\n", "<head>\n" + COSMOS_LOCK, 1)
    preview = COSMOS_PREVIEW.format(title.group(1), desc.group(1))
    html = html.replace("</head>", preview + COSMOS_BAR_CSS + "</head>", 1)
    html = html.replace("<body>\n", "<body>\n\n" + COSMOS_BAR, 1)

    if html == before:
        print("  pages/projects/cosmos/index.html       site bar already current")
        return
    with open(path, "w", encoding="utf-8") as fh:
        fh.write(html)
    print("  pages/projects/cosmos/index.html       site bar {}".format(
        "replaced upstream's" if had_upstream else "written"))


#puts a hash on the tool's css and js links so browsers get the new ones
#not the font, it has to match app.css or it downloads twice
COSMOS_ASSET = re.compile(r'(?P<attr>href|src)="(?P<path>(?:css|js)/[^"?]+)(?:\?v=[0-9a-f]+)?"')


def stamp_cosmos():
    base = os.path.join(ROOT, "pages", "projects", "cosmos")
    path = os.path.join(base, "index.html")
    if not os.path.exists(path):
        return
    with open(path, encoding="utf-8") as fh:
        before = fh.read()

    def sub(m):
        with open(os.path.join(base, m.group("path")), "rb") as fh:
            v = hashlib.md5(fh.read()).hexdigest()[:8]
        return '{}="{}?v={}"'.format(m.group("attr"), m.group("path"), v)

    after = COSMOS_ASSET.sub(sub, before)
    if after != before:
        with open(path, "w", encoding="utf-8") as fh:
            fh.write(after)
    print("  pages/projects/cosmos/index.html       css and js {}".format(
        "stamped" if after != before else "stamps already current"))


#puts a hash on every css, js, icon and resume link so browsers get the new one when it changes
def stamp_assets():
    vers = {}
    for a in ASSETS:
        with open(os.path.join(ROOT, a), "rb") as fh:
            vers[a] = hashlib.md5(fh.read()).hexdigest()[:8]

    #project pages use the short url (/tiny/css/tiny.css) so look for both
    names = {a: a for a in ASSETS}
    for a in ASSETS:
        short = re.match(r"pages/projects/(.+)$", a)
        if short:
            names[short.group(1)] = a

    pat = re.compile(
        r'(?P<attr>href|src)="/(?P<path>' + "|".join(re.escape(n) for n in names)
        + r')(?:\?v=[0-9a-f]+)?"')

    def sub(m):
        return '{}="/{}?v={}"'.format(m.group("attr"), m.group("path"), vers[names[m.group("path")]])

    touched = 0
    clone = os.path.join(ROOT, "pages", "projects", "tiny", "web")
    for root, dirs, files in os.walk(ROOT):
        #skip the tiny clone, it's thousands of files and none of them are pages
        dirs[:] = [d for d in dirs
                   if d not in (".git", "assets") and os.path.join(root, d) != clone]
        for f in files:
            if not f.endswith(".html"):
                continue
            full = os.path.join(root, f)
            with open(full, encoding="utf-8") as fh:
                before = fh.read()
            after = pat.sub(sub, before)
            if after != before:
                with open(full, "w", encoding="utf-8") as fh:
                    fh.write(after)
                touched += 1
    print("  stamped {} page(s): {}".format(
        touched, "  ".join("{}={}".format(a.split("/")[-1], v) for a, v in vers.items())))


def page(path, *, title, desc, body, canonical, trail=(), noindex=False):
    html = f'''<!-- made by tools/build_pages.py, change it in there -->
<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<!-- stops dark reader from recoloring the page, it's already dark -->
<meta name="darkreader-lock">
<title>{title}</title>
<meta name="description" content="{desc}">
<meta name="theme-color" content="#000000">
{'<meta name="robots" content="noindex">' if noindex else f'<link rel="canonical" href="{canonical}">'}
<link rel="icon" href="/files/images/favicon.svg" type="image/svg+xml">
<link rel="alternate icon" href="/files/images/favicon.png">
<meta property="og:type" content="website">
<meta property="og:site_name" content="msaunders.dev">
<meta property="og:url" content="{canonical}">
<meta property="og:title" content="{title}">
<meta property="og:description" content="{desc}">
<meta property="og:image" content="https://msaunders.dev/files/images/og.png">
<meta name="twitter:card" content="summary">
<!-- load the font early, the planets are sized off it -->
<link rel="preload" href="/fonts/paper-mono.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/css/site.css">
</head>
<body>
<a class="skip" href="#main">Skip to content</a>

<main id="main">
{crumb(trail) if trail else ""}
{body}
</main>

{FOOT}

<script src="/js/cosmos.js" defer></script>
<script src="/js/site.js" defer></script>
</body>
</html>
'''
    full = os.path.join(ROOT, path)
    os.makedirs(os.path.dirname(full), exist_ok=True)
    with open(full, "w", encoding="utf-8") as fh:
        fh.write(html)
    print(f"  {path:36s} {len(html):>7,} bytes")


#misc
MISC = """
  <section class="hero">
    <div class="wrap">
      <p class="eyebrow"><b>//</b> Off the clock</p>
      <h1 class="h-xl">Misc</h1>
      <p class="lede">
        What I do when I am not writing code or studying, and the pictures that
        come out of it. Most of it feeds back into what I build.
      </p>
    </div>
  </section>

  <section class="section">
    <div class="wrap">
      <div class="empty">
        <div class="empty__icon">&hellip;</div>
        <h2>Section under construction</h2>
        <p>
          This page is reserved. The slots below are marked out.
        </p>
      </div>

      <div class="cols-3" style="margin-top:30px">
        <div class="card"><span class="card__idx">[ 01 ]</span><h2 class="card__title h-md">Astrophotography</h2><p class="card__body">Deep-sky imaging, long exposures, and the gear behind them.</p><span class="status status--soon"><i class="dot"></i>Pending</span></div>
        <div class="card"><span class="card__idx">[ 02 ]</span><h2 class="card__title h-md">Aerospace</h2><p class="card__body">Launches, orbital mechanics, and the programs pushing the boundary.</p><span class="status status--soon"><i class="dot"></i>Pending</span></div>
        <div class="card"><span class="card__idx">[ 03 ]</span><h2 class="card__title h-md">Computer building</h2><p class="card__body">Custom systems, thermals, and the newest silicon.</p><span class="status status--soon"><i class="dot"></i>Pending</span></div>
        <div class="card"><span class="card__idx">[ 04 ]</span><h2 class="card__title h-md">Camping &amp; hiking</h2><p class="card__body">Dark-sky sites, long trails, and what fits in a pack.</p><span class="status status--soon"><i class="dot"></i>Pending</span></div>
        <div class="card"><span class="card__idx">[ 05 ]</span><h2 class="card__title h-md">Rock climbing</h2><p class="card__body">Problem solving with consequences.</p><span class="status status--soon"><i class="dot"></i>Pending</span></div>
        <div class="card"><span class="card__idx">[ 06 ]</span><h2 class="card__title h-md">Travel, music &amp; film</h2><p class="card__body">Places worth the drive, records worth the shelf, films worth rewatching.</p><span class="status status--soon"><i class="dot"></i>Pending</span></div>
      </div>
    </div>
  </section>

  <section class="section">
    <div class="wrap">
      <div class="empty">
        <div class="empty__icon">&#9633;</div>
        <h2>No images yet</h2>
        <p>
          Drop image files into <span class="mono" style="color:var(--fg-2)">/files/images/gallery/</span> and add a
          <span class="mono" style="color:var(--fg-2)">&lt;figure class="shot" data-zoom&gt;</span> entry to
          this page. The lightbox and responsive grid already work.
        </p>
      </div>

      <!-- copy one of these for each image
      <div class="shots" style="margin-top:30px">
        <figure class="shot" data-zoom>
          <img src="/files/images/gallery/example.jpg" width="1200" height="800" loading="lazy" decoding="async" alt="Describe the image">
          <figcaption>Caption, date</figcaption>
        </figure>
      </div>
      -->
    </div>
  </section>
"""


#misc while it's under construction
MISC_SOON = """
  <section class="hero">
    <div class="wrap">
      <h1 class="h-xl">Under construction<span class="caret" aria-hidden="true">_</span></h1>
      <div class="btn-row" style="margin-top:30px">
        <a class="btn" href="/">Home</a>
      </div>
    </div>
  </section>
"""


#404
NOTFOUND = """
  <section class="hero">
    <div class="wrap">
      <p class="eyebrow"><b>404</b> Not found</p>
      <h1 class="h-xl">Signal lost<span class="caret" aria-hidden="true">_</span></h1>
      <p class="lede">That page does not exist, or it moved.</p>
      <div class="btn-row" style="margin-top:30px">
        <a class="btn btn--primary" href="/">Back to start</a>
      </div>
    </div>
  </section>
"""


#run everything
if __name__ == "__main__":
    print("building pages...")
    page("pages/misc/index.html", title="Misc / Matthew Saunders",
         desc=("Astrophotography, aerospace, computer building, camping, hiking, climbing, music and film, "
               "plus the photographs that come out of them.") if MISC_LIVE else "Under construction.",
         body=MISC if MISC_LIVE else MISC_SOON,
         canonical="https://msaunders.dev/misc/", trail=[("Misc", None)],
         noindex=not MISC_LIVE)

    page("404.html", title="404 / Matthew Saunders",
         desc="Page not found.", body=NOTFOUND,
         canonical="https://msaunders.dev/404.html", noindex=True, trail=[("404", None)])
    cosmos_bar()
    stamp_cosmos()
    stamp_assets()
    print("done.")
