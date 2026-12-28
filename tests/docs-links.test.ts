import { afterEach, expect, test } from "bun:test";
import { readFileSync, renameSync } from "node:fs";
import { join } from "node:path";
import { checkDocsLinks } from "../scripts/docs-links.ts";
import { cleanupWorkspaces, createSandbox, put, repoRoot } from "./helpers/cli-workspace.ts";

const base = "https://example.test/preview/CStacked";
afterEach(cleanupWorkspaces);

test("a heading rename breaks a bookmark even after every current link changes", () => {
  const dir = createSandbox();
  function render(id: string, alias = "") {
    put(dir, "index.html", `<a href="${base}/guide?tab=one#${id}">Guide</a>`);
    put(dir, "guide/index.html", `
      <a href="#${id}">On this page</a>${alias}<h2 id="${id}">Section</h2>
      <a href="../">Home</a><a href="https://other.test/page/#external">Other site</a>`);
  }
  const published = { "/": [], "/guide/": ["old"] };
  render("old");
  expect(checkDocsLinks(dir, base, published)).toEqual({ inventory: published, issues: [] });

  render("new", `<!-- <h2 id="old"> --><script>const example = '<a id="old">'</script>
    <template><h2 id="old">Inactive</h2></template><span data-id="old"></span>`);
  const current = { "/": [], "/guide/": ["new"] };
  expect(checkDocsLinks(dir, base, current).issues).toEqual([]);
  expect(checkDocsLinks(dir, base, published).issues).toEqual([
    "published /guide/#old: missing fragment /guide/#old",
  ]);

  for (const alias of ['<span id="old"></span>', '<a name="old"></a>']) {
    render("new", alias);
    expect(checkDocsLinks(dir, `${base}/`, published)).toEqual({ inventory: current, issues: [] });
  }
});

test("a moved page needs its old route and a working in-site redirect", () => {
  const dir = createSandbox();
  const published = { "/old/": [] };
  put(dir, "old/index.html", '<h1 id="intro">Guide</h1>');
  renameSync(join(dir, "old"), join(dir, "new"));
  expect(checkDocsLinks(dir, base, published).issues).toEqual(["published /old/: missing page /old/"]);

  function redirect(to: string) {
    put(dir, "old/index.html", `<meta content="0; URL=${to}" http-equiv="Refresh">`);
    return checkDocsLinks(dir, base, published).issues;
  }
  put(dir, "index.html", '<a href="/preview/CStacked/old?view=short">Old guide</a>');
  expect(redirect("../new/")).toEqual([]);
  expect(redirect(`${base}/new/index.html#intro`.replaceAll("/", "&#x2F;"))).toEqual([]);
  expect(redirect("/preview/CStacked/new/#absent").join()).toContain("missing fragment /new/#absent");
  expect(redirect("/preview/CStacked/not-found/").join()).toContain("missing page /not-found/");
  expect(redirect("/preview/CStacked-copy/new/").join()).toContain("outside site base");
  expect(redirect("https://other.test/preview/CStacked/new/").join()).toContain("outside site base");
  expect(redirect("../old/").join()).toContain("redirect loop");
});

test("a redirect must carry the requested fragment through to a real target", () => {
  const dir = createSandbox();
  const published = { "/old/": ["setup"] };
  put(dir, "new/index.html", '<h2 id="setup">Setup</h2>');
  put(dir, "old/index.html", '<meta http-equiv="refresh" content="0; url=../new/">');
  expect(checkDocsLinks(dir, base, published).issues.join()).toContain("redirect drops #setup");
  put(dir, "old/index.html", `<script>
    const target = "${base}/new/";
    const hash = window.location.hash || "";
    window.location.replace(target + hash);
  </script><noscript><meta http-equiv="refresh" content="0; url=${base}/new/"></noscript>`);
  expect(checkDocsLinks(dir, base, published).issues).toEqual([]);
  put(dir, "new/index.html", '<h2 id="install">Install</h2>');
  expect(checkDocsLinks(dir, base, published).issues).toEqual([
    "published /old/#setup: missing fragment /new/#setup",
  ]);
});

test("current links resolve by path and decoded fragment, with exact case", () => {
  const dir = createSandbox();
  const published = { "/": ["A&B"] };
  put(dir, "index.html", '<h3 id="A&amp;B">A and B</h3><a href="#A%26B">Section</a>');
  put(dir, "more.html", '<a href="/index.html#A%26B">Return</a>');
  expect(checkDocsLinks(dir, "https://example.test/", published).issues).toEqual([]);
  put(dir, "more.html", '<a href="/#a%26B">Return</a>');
  expect(checkDocsLinks(dir, "https://example.test/", published).issues).toEqual([
    "/more.html: missing fragment /#a&B",
  ]);
});

test("the CLI fails on a missing public route and leaves the baseline intact", () => {
  const dir = createSandbox();
  put(dir, "index.html", "<p>One page</p>");
  const path = join(repoRoot, "documentation/published-links.json");
  const before = readFileSync(path);
  const result = Bun.spawnSync([process.execPath, join(repoRoot, "scripts/docs-links.ts"), "check", dir]);
  expect(result.exitCode).toBe(1);
  expect(result.stderr.toString()).toContain("published /docs/quickstart/: missing page");
  expect(readFileSync(path)).toEqual(before);
  for (const invalid of [{}, { "/": "id" }, { "/": ["id", "id"] }]) {
    expect(() => checkDocsLinks(dir, base, invalid)).toThrow("inventory");
  }
});
