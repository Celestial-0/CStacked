#!/usr/bin/env bun
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { compareUtf8, listOrdinaryFiles } from "../cli/core/inventory/index.ts";

const docs = join(import.meta.dirname, "../documentation");

// HTMLRewriter keeps character references such as Tera's &#x2F; in attribute values.
function attribute(value: string): string {
  const named: Record<string, string> = { amp: "&", quot: '"', apos: "'", lt: "<", gt: ">" };
  return value.replace(/&(amp|quot|apos|lt|gt|#x[\da-f]+|#\d+);/gi, (_, entity: string) => {
    if (!entity.startsWith("#")) return named[entity.toLowerCase()];
    return String.fromCodePoint(Number(entity.slice(1).replace(/^x/i, "0x")));
  });
}

function readPage(html: string) {
  const headings = new Set<string>();
  const anchors = new Set<string>();
  const links = new Set<string>();
  let redirect: string | undefined;
  let forwardsHash = false;
  let script = "";
  let templates = 0;
  new HTMLRewriter()
    .on("template", { element(el) {
      templates++;
      el.onEndTag(() => { templates--; });
    } })
    .on("[id], a, meta[http-equiv]", { element(el) {
      if (templates) return;
      const id = attribute(el.getAttribute("id") ?? "");
      if (id) anchors.add(id);
      if (id && /^h[1-6]$/.test(el.tagName)) headings.add(id);
      if (el.tagName === "a") {
        const name = el.getAttribute("name");
        const href = el.getAttribute("href");
        if (name) anchors.add(attribute(name));
        if (href) links.add(attribute(href));
      }
      if (el.tagName === "meta" && el.getAttribute("http-equiv")?.toLowerCase() === "refresh") {
        const content = attribute(el.getAttribute("content") ?? "");
        const match = /^\s*0\s*;\s*url\s*=\s*(['"]?)(.+?)\1\s*$/i.exec(content);
        if (!match) throw new Error(`Unsupported refresh: ${content}`);
        redirect = match[2];
      }
    } })
    .on("script:not([src]):not([type])", {
      text(chunk) {
        if (templates) return;
        script += chunk.text;
        if (!chunk.lastInTextNode) return;
        // Identify Zola's redirect that keeps the URL fragment. Do not run the script.
        const alias = /^\s*const target = "([^"]+)";\s*const hash = window\.location\.hash \|\| "";\s*window\.location\.replace\(target \+ hash\);\s*$/.exec(script);
        if (alias) {
          redirect = alias[1];
          forwardsHash = true;
        }
        script = "";
      },
    })
    .transform(html);
  return { headings, anchors, links, redirect, forwardsHash };
}

function readBaseline(value: unknown): Record<string, string[]> {
  if (!value || typeof value !== "object" || Array.isArray(value) || !Object.keys(value).length) {
    throw new Error("The published link inventory must contain at least one route in a JSON object.");
  }
  const entries = Object.entries(value);
  for (const [path, ids] of entries) {
    if (!/^\/(?!\/)[^?#\\]*$/.test(path) || !Array.isArray(ids) ||
        ids.some((id) => typeof id !== "string" || !id) || new Set(ids).size !== ids.length) {
      throw new Error(`Invalid published link inventory entry: ${path}`);
    }
  }
  return Object.fromEntries(entries);
}

export function checkDocsLinks(publicDir: string, baseUrl: string, published: unknown) {
  const base = new URL(baseUrl);
  if (!/^https?:$/.test(base.protocol) || base.search || base.hash) throw new Error(`Invalid site URL: ${baseUrl}`);
  if (!base.pathname.endsWith("/")) base.pathname += "/";
  const files = new Set(listOrdinaryFiles(publicDir));
  const pages = new Map<string, ReturnType<typeof readPage>>();
  for (const file of files) {
    if (!file.endsWith(".html") || file === "404.html") continue;
    const path = `/${file}`.replace(/\/index\.html$/, "/");
    pages.set(path, readPage(readFileSync(join(publicDir, file), "utf8")));
  }
  if (!pages.size) throw new Error(`The link check found no HTML pages to check in ${publicDir}.`);

  const issues = new Set<string>();
  function check(source: string, url: URL, publishedLink = false) {
    const visited = new Set<string>();
    while (true) {
      if (url.origin !== base.origin || !(url.pathname + "/").startsWith(base.pathname)) {
        issues.add(`${source}: outside site base ${base.href}: ${url.href}`);
        return;
      }
      const relative = decodeURIComponent(url.pathname.slice(base.pathname.length));
      let path = `/${relative}`.replace(/\/index\.html$/, "/");
      if (!path.endsWith("/") && pages.has(`${path}/`)) path += "/";
      const page = pages.get(path);
      if (!page) {
        if (!publishedLink && !visited.size && files.has(relative)) return;
        issues.add(`${source}: missing page ${path}`);
        return;
      }
      const fragment = decodeURIComponent(url.hash.slice(1));
      if (!page.redirect) {
        if (fragment && !page.anchors.has(fragment)) issues.add(`${source}: missing fragment ${path}#${fragment}`);
        return;
      }
      if (visited.has(path)) {
        issues.add(`${source}: redirect loop at ${path}`);
        return;
      }
      visited.add(path);
      // Pages serves the directory URL before the browser resolves a relative refresh.
      const documentUrl = new URL(path.slice(1), base);
      const next = new URL(page.redirect, documentUrl);
      if (page.forwardsHash && !next.hash) next.hash = url.hash;
      if (fragment && decodeURIComponent(next.hash.slice(1)) !== fragment) {
        issues.add(`${source}: redirect drops #${fragment} at ${path}`);
        return;
      }
      url = next;
    }
  }

  for (const [path, ids] of Object.entries(readBaseline(published))) {
    const url = new URL(path.slice(1), base);
    check(`published ${path}`, url, true);
    for (const id of ids) {
      url.hash = encodeURIComponent(id);
      check(`published ${path}#${id}`, url, true);
    }
  }
  const inventory: Record<string, string[]> = {};
  for (const path of [...pages.keys()].sort(compareUtf8)) {
    const page = pages.get(path)!;
    const url = new URL(path.slice(1), base);
    inventory[path] = [...page.headings].sort(compareUtf8);
    if (page.redirect) check(path, url);
    for (const href of page.links) {
      const link = new URL(href, url);
      if (link.origin === base.origin) check(path, link);
    }
  }
  return { inventory, issues: [...issues].sort(compareUtf8) };
}

if (import.meta.main) {
  const [action, output = join(docs, "public"), extra] = process.argv.slice(2);
  if ((action !== "check" && action !== "inventory") || extra !== undefined) {
    console.error("Usage: bun scripts/docs-links.ts <check|inventory> [public-directory]");
    process.exitCode = 2;
  } else {
    try {
      const config = Bun.TOML.parse(readFileSync(join(docs, "config.toml"), "utf8"));
      const base = process.env.PAGES_BASE_URL || ("base_url" in config && config.base_url);
      if (typeof base !== "string") throw new Error("Missing documentation base_url.");
      const published = JSON.parse(readFileSync(join(docs, "published-links.json"), "utf8"));
      const { inventory, issues } = checkDocsLinks(output, base, published);
      if (issues.length) {
        for (const issue of issues) console.error(issue);
        process.exitCode = 1;
      } else if (action === "inventory") {
        console.log(JSON.stringify(inventory, null, 2));
      } else {
        console.log(`PASS documentation links. The inventory contains ${Object.keys(published).length} published routes and ${Object.values(published).flat().length} fragments.`);
      }
    } catch (error) {
      console.error(error instanceof Error ? error.message : String(error));
      process.exitCode = 1;
    }
  }
}
