#!/usr/bin/env python3
"""Generate the pages that are not hand-written, and stamp the asset URLs.

Not a deploy step. It writes plain .html that is committed and served as-is, so
run it after editing the footer, a page body below, or anything in ASSETS:

    python3 tools/build_pages.py

It writes:

  404.html                  the not-found page, which Pages wants in the root
  pages/misc/index.html     Misc, currently a holding screen (MISC_LIVE)
  pages/projects/cosmos/    the site's own top bar, over the vendored tool
  every page                asset URLs restamped, index.html included

The generated pages are rewritten every run, so they always show up as stamped.
Check git to see whether a run actually changed anything.
"""
import hashlib, os, re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

# Misc is finished enough to build but not to show, so /misc/ serves the holding
# screen instead and carries noindex. The real body is still MISC below and is
# still the thing this script would emit: flip this to True and rebuild to
# publish it, then put this back in sitemap.xml and give the page a link:
#   <url><loc>https://msaunders.dev/misc/</loc><priority>0.5</priority></url>
# A link matters because nothing points here now: the hero button that used to
# is the Blog link. Until then the page is parked: reachable only by typing the
# URL, and by the /hobbies/ and /gallery/ redirects that outlived the pages
# they came from.
MISC_LIVE = False

with open(os.path.join(ROOT, "index.html"), encoding="utf-8") as f:
    _idx = f.read()
FOOT = re.search(r'<footer class="foot">.*?</footer>', _idx, re.S).group(0)


def crumb(trail):
    """Top-of-page breadcrumb. With the nav bar gone this is the only way back
    to the root from a sub-page, so every generated page carries one."""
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


#  The site's top bar over the cosmos.js tool
# ---------------------------------------------------------------------------
# pages/projects/cosmos/ is a copy of the tool's own web/ directory, re-synced
# whenever that repo changes. The bar over it belongs to this site: it carries a
# link home, which upstream cannot, since its folder also opens over file://
# where "/" means nothing.
#
# So this replaces upstream's <header class="bar"> when there is one and adds
# the bar when there is not. Markup and style both live here, so no upstream
# file drifts. Nothing in the bar wraps: the repo link truncates instead, so
# the bar keeps the one height the tool is shortened by.

COSMOS_BAR_CSS = """<style>
/* The site's bar over the tool. Added by tools/build_pages.py; not part of
   upstream cosmos.js, which as of its bar removal knows nothing about one.
   Hence --site-bar-h rather than the old --bar-h: that token went with the
   markup, and the height is the site's own business now. color-scheme says
   the page is dark already, as every page of the site does, so a phone
   browser's automatic dark mode leaves its borders alone (see /css/site.css). */
:root { --site-bar-h: 40px; color-scheme: dark; }
.site-bar {
  display: flex; align-items: center; flex-wrap: nowrap;
  gap: 12px; height: var(--site-bar-h);
  padding: 0 20px;
  border-bottom: 1px solid var(--line);
}
/* The tool is exactly one window tall (.app is 100dvh) and turns the page's
   scroll off, so under this bar its bottom 40px would sit past the window's
   edge with no way to reach them. The app gives the bar's height back. Only
   where app.css lays the tool out across one screen: this query is the exact
   complement of its (max-width: 900px), so a fractional width from zoom or
   display scaling cannot fall between the two, and written the long way so
   Safari before 16.4 reads it too. At 900 and under the panels stack, the page
   scrolls again, and the bar just sits on top.

   40px is --site-bar-h, written out: a var() would make the dvh line valid to
   a browser without dvh, which would then drop it at use rather than parse and
   keep the vh line before it. */
@media not all and (max-width: 900px) {
  .app { height: calc(100vh - 40px); height: calc(100dvh - 40px); }
}
.site-bar__back {
  display: inline-flex; align-items: center;
  color: var(--fg-3); text-decoration: none;
  padding: 5px 2px; flex: none;
  transition: color .15s;
}
/* Drawn, not typed, like the arrow in the Crucible and tiny bars: a "<-" is
   whatever the font makes of it, and Paper Mono makes ligatures of arrows. A
   path is the same in every face. */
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
/* The mark is markup rather than ::before so its tilde can be lifted: Paper
   Mono sets the tilde under the slash's middle (see .tilde in /css/site.css). */
.site-bar__mark { color: var(--fg-3); }
.site-bar__tilde { position: relative; top: -0.09375em; }
/* Truncates rather than wraps, so the bar keeps its height on a narrow window. */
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

# Keeps Firefox's Night Mode (Dark Reader) from recoloring the tool, as on every
# other page of the site; see the same line in index.html. Upstream does not
# carry it, so it goes in with the bar.
COSMOS_LOCK = '<meta name="darkreader-lock">\n'

# Upstream's own bar, however much whitespace it carries around it, and the
# three things this script writes, so a rerun replaces them instead of stacking.
UPSTREAM_BAR = re.compile(r'<header class="bar">.*?</header>\s*', re.S)
OWN_BAR = re.compile(r'<header class="site-bar">.*?</header>\s*', re.S)
OWN_CSS = re.compile(r'<style>\s*/\* The site\'s bar over the tool\..*?</style>\s*', re.S)
OWN_LOCK = re.compile(re.escape(COSMOS_LOCK))


def cosmos_bar():
    """Give the hosted copy of the cosmos.js tool this site's top bar."""
    path = os.path.join(ROOT, "pages", "projects", "cosmos", "index.html")
    if not os.path.exists(path):
        print("  cosmos page: not present, skipped")
        return
    with open(path, encoding="utf-8") as fh:
        html = fh.read()
    before = html

    # Take out whatever is there: upstream's bar, and any bar an earlier run
    # of this script left. Re-injecting rather than skipping is what lets the
    # markup above be edited; a presence check would freeze the old copy.
    had_upstream = bool(UPSTREAM_BAR.search(html))
    html = UPSTREAM_BAR.sub("", html, count=1)
    html = OWN_BAR.sub("", html, count=1)
    html = OWN_CSS.sub("", html, count=1)
    html = OWN_LOCK.sub("", html, count=1)

    if "<body>\n" not in html or "</head>" not in html or "<head>\n" not in html:
        print("  pages/projects/cosmos/index.html       SHAPE CHANGED, bar NOT added")
        return
    # Early in the head, behind the charset where upstream has one first, so the
    # lock is there before Dark Reader has drawn anything.
    charset = '<head>\n<meta charset="utf-8">\n'
    if charset in html:
        html = html.replace(charset, charset + COSMOS_LOCK, 1)
    else:
        html = html.replace("<head>\n", "<head>\n" + COSMOS_LOCK, 1)
    html = html.replace("</head>", COSMOS_BAR_CSS + "</head>", 1)
    html = html.replace("<body>\n", "<body>\n\n" + COSMOS_BAR, 1)

    if html == before:
        print("  pages/projects/cosmos/index.html       site bar already current")
        return
    with open(path, "w", encoding="utf-8") as fh:
        fh.write(html)
    print("  pages/projects/cosmos/index.html       site bar {}".format(
        "replaced upstream's" if had_upstream else "written"))


# The tool links its CSS and JS by relative paths that stay the same from one
# sync to the next, so a browser that cached them without being told to check
# again (the local preview never told it, until serve.py sent Cache-Control)
# runs the new page on the old scripts. Stamped with their content hashes, like
# every other page's assets, a re-sync changes the URLs. The font is left
# alone: app.css asks for it by its plain URL, and the preload has to match that
# exactly or the font downloads twice.
COSMOS_ASSET = re.compile(r'(?P<attr>href|src)="(?P<path>(?:css|js)/[^"?]+)(?:\?v=[0-9a-f]+)?"')


def stamp_cosmos():
    """Stamp the cosmos.js tool's CSS and JS URLs with their content hashes."""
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


# ---------------------------------------------------------------------------
def stamp_assets():
    """Append a content hash to every asset URL in every page.

    A browser holding a cached copy keeps serving it against fresh HTML until
    its TTL expires. Changing a header cannot evict what is already cached;
    changing the URL can, so the hash is what rescues a stale visitor.
    """
    vers = {}
    for a in ASSETS:
        with open(os.path.join(ROOT, a), "rb") as fh:
            vers[a] = hashlib.md5(fh.read()).hexdigest()[:8]

    # A project page links its own files by the short URL it is served at
    # (/tiny/css/tiny.css), which _redirects rewrites to the file under
    # pages/projects/. Matching only the repo path left those links on
    # whatever hash they were first given, so both spellings are stamped.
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
        # The tiny clone is a Rust checkout: a build directory of tens of
        # thousands of files and not a page among them. Pruned here so the walk
        # never goes into it, rather than skipped once it is already inside,
        # and .git and the asset folders with it, which hold no pages either.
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
    html = f'''<!-- Generated by tools/build_pages.py. Do not hand-edit: edit the
     matching body constant in that script and re-run it. index.html is the
     exception, it is written by hand and only has its asset URLs stamped. -->
<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<!-- Keeps Firefox's Night Mode (Dark Reader) from recoloring a page that is
     dark already; see the same line in index.html. -->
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
<!-- The stylesheet only asks for the font once it has parsed, and the
     planetarium sizes itself against the font it finds, so start the
     fetch alongside the CSS rather than after it. -->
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


# ==================================================================
#  MISC  (hobbies + gallery, one page)
# ==================================================================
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

      <!-- Template entry. Duplicate one of these per image.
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


# ==================================================================
#  MISC holding screen  (served while MISC_LIVE is False)
# ==================================================================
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


# ==================================================================
#  404
# ==================================================================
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


# ==================================================================
#  BUILD
# ==================================================================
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
