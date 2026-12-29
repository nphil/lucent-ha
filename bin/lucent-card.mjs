#!/usr/bin/env node
/** The card side of lucent-ha: `build` a card, serve its test page (`dev`) and screenshot and check it (`shots`).
 * Plain Node; the only other thing it needs is the CARD's own esbuild (and, for icons, its optional @mdi/js). */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import { SCRYPTED_BROWSER } from "./scrypted-browser.mjs";

const HELP = `lucent-card build <entry.ts> <outfile> [--also <path> ...] [--check]
lucent-card dev <harness.ts> [--port 8770]
lucent-card shots <harness.ts> --cdp <url> --out <dir> [--states a,b] [--themes a,b] [--widths 320,390,768,1024]
                  [--text 100,200] [--eval <js run before the shot>] [--name <suffix>]`;

const THEMES = ["flat-light", "flat-dark", "glass-light", "glass-dark"];
const FONTS = join(dirname(fileURLToPath(import.meta.url)), "..", "dev", "fonts");
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

class Usage extends Error {}

/** `--key value` pairs (a repeated key, or several values after one, collect) and the positional arguments. */
function parse(argv, flags, switches = []) {
  const positional = [];
  const options = {};
  for (let at = 0; at < argv.length; at++) {
    const arg = argv[at];
    if (!arg.startsWith("--")) positional.push(arg);
    else if (switches.includes(arg.slice(2))) options[arg.slice(2)] = true;
    else if (flags.includes(arg.slice(2))) {
      const values = (options[arg.slice(2)] ??= []);
      if (argv[at + 1] === undefined) throw new Usage(`${arg} needs a value`);
      values.push(argv[++at]);
      if (arg === "--also") while (argv[at + 1] !== undefined && !argv[at + 1].startsWith("--")) values.push(argv[++at]);
    } else throw new Usage(`unknown option ${arg}`);
  }
  return { positional, options };
}

const last = (options, key) => options[key]?.at(-1);
const list = (options, key, fallback) => (options[key] ? last(options, key).split(",").filter(Boolean) : fallback);

/** A module of the card that owns `entry`. */
function fromCard(entry, name) {
  return createRequire(resolve(entry))(name);
}

const bundleOptions = (entry) => ({ entryPoints: [resolve(entry)], bundle: true, format: "esm", target: "es2022", platform: "browser", charset: "utf8", ...SCRYPTED_BROWSER });

// ---- build -------------------------------------------------------------------------------------------------------

async function commandBuild(argv) {
  const { positional: [entry, outfile], options } = parse(argv, ["also"], ["check"]);
  if (!entry || !outfile) throw new Usage("build needs <entry.ts> <outfile>");
  const esbuild = fromCard(entry, "esbuild");
  const result = await esbuild.build({ ...bundleOptions(entry), minify: true, write: false, outfile: resolve(outfile), logLevel: "warning" });
  const code = Buffer.from(result.outputFiles[0].contents);
  const targets = [outfile, ...(options.also ?? [])];
  console.log(`${outfile}: ${(code.length / 1024).toFixed(1)} KiB, ${(gzipSync(code).length / 1024).toFixed(1)} KiB gzipped`);
  if (options.check) {
    let stale = 0;
    for (const target of targets) {
      const current = await readFile(target).catch(() => null);
      if (!current?.equals(code)) {
        console.error(`${current ? "out of date" : "missing"}: ${target}`);
        stale++;
      }
    }
    if (stale) process.exitCode = 1;
    else console.log("up to date");
    return;
  }
  for (const target of targets) {
    await mkdir(dirname(resolve(target)), { recursive: true });
    await writeFile(target, code);
  }
}

// ---- the page server ---------------------------------------------------------------------------------------------

/** Path data for every `"mdi:name"` in the bundle's inputs, from the card's @mdi/js when it has it. */
async function iconScript(entry, inputs, warned) {
  let mdi;
  try {
    mdi = fromCard(entry, "@mdi/js");
  } catch {
    return "";
  }
  const names = new Set();
  for (const input of inputs) {
    const source = await readFile(resolve(input), "utf8").catch(() => "");
    for (const match of source.matchAll(/["'=]mdi:([a-z0-9-]+)/g)) names.add(match[1]);
  }
  const paths = {};
  for (const name of names) {
    const path = mdi[`mdi${name.split("-").map((part) => part.charAt(0).toUpperCase() + part.slice(1)).join("")}`];
    if (path) paths[name] = path;
    else if (!warned.has(name)) {
      warned.add(name);
      console.warn(`lucent-card: there is no icon "mdi:${name}"`);
    }
  }
  return `window.__luIcons = ${JSON.stringify(paths)};\n`;
}

const PAGE = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>lucent-card</title>
<style>
${[400, 500, 700].map((weight) => `@font-face { font-family: Roboto; font-weight: ${weight}; src: url(/fonts/Roboto-${weight}.woff2) format("woff2"); }`).join("\n")}
</style>
</head>
<body>
<script src="/icons.js"></script>
<script type="module" src="/harness.js"></script>
</body>
</html>
`;

/** Bundles the harness (again on every change when `watch`) and serves it, from memory, on 127.0.0.1 only. */
async function serve(entry, { port, watch }) {
  const esbuild = fromCard(entry, "esbuild");
  const files = new Map([["/", ["text/html; charset=utf-8", PAGE]]]);
  const warned = new Set();
  let first = true;
  let ready;
  const built = new Promise((done, fail) => (ready = { done, fail }));
  const bundle = bundleOptions(entry);
  const context = await esbuild.context({
    ...bundle,
    outfile: resolve("harness.js"),
    sourcemap: true,
    write: false,
    metafile: true,
    logLevel: "warning",
    plugins: [...bundle.plugins, {
      name: "lucent-card",
      setup(build) {
        build.onEnd(async (result) => {
          if (result.errors.length) {
            if (first) ready.fail(new Error("the harness does not build"));
            return;
          }
          for (const file of result.outputFiles) files.set(file.path.endsWith(".map") ? "/harness.js.map" : "/harness.js", [file.path.endsWith(".map") ? "application/json" : "text/javascript; charset=utf-8", file.text]);
          files.set("/icons.js", ["text/javascript; charset=utf-8", await iconScript(entry, Object.keys(result.metafile.inputs), warned)]);
          if (!first) console.log("lucent-card: rebuilt");
          first = false;
          ready.done();
        });
      },
    }],
  });
  if (watch) await context.watch();
  else void context.rebuild().catch(() => {});
  try {
    await built;
  } catch (error) {
    if (!watch) {
      await context.dispose();
      throw error;
    }
    console.error(`lucent-card: ${error.message}; waiting for a change`);
    first = false;
  }
  for (const weight of [400, 500, 700]) {
    const font = await readFile(join(FONTS, `Roboto-${weight}.woff2`)).catch(() => null);
    if (font) files.set(`/fonts/Roboto-${weight}.woff2`, ["font/woff2", font]);
  }
  // Only the names in the map exist, so no request can reach the disk.
  const server = createServer((request, response) => {
    if (request.method !== "GET" && request.method !== "HEAD") return void response.writeHead(405, { allow: "GET, HEAD" }).end();
    const file = files.get((request.url ?? "/").split("?")[0]);
    if (!file) return void response.writeHead(404, { "content-type": "text/plain" }).end("Not found");
    response.writeHead(200, { "content-type": file[0], "content-length": Buffer.byteLength(file[1]), "cache-control": "no-store", "x-content-type-options": "nosniff" });
    response.end(request.method === "HEAD" ? undefined : file[1]);
  });
  await new Promise((done, fail) => server.once("error", fail).listen(port, "127.0.0.1", done));
  return {
    url: `http://127.0.0.1:${server.address().port}/`,
    async close() {
      server.closeAllConnections();
      server.close();
      await context.dispose();
    },
  };
}

async function commandDev(argv) {
  const { positional: [entry], options } = parse(argv, ["port"]);
  if (!entry) throw new Usage("dev needs <harness.ts>");
  const { url } = await serve(entry, { port: Number(last(options, "port") ?? 8770), watch: true });
  console.log(`lucent-card: ${url}`);
}

// ---- shots -------------------------------------------------------------------------------------------------------

/** One new tab of the browser at `cdp`, spoken to over the DevTools protocol. */
async function openTab(cdp) {
  const base = cdp.replace(/\/+$/, "");
  const response = await fetch(`${base}/json/new?about:blank`, { method: "PUT" });
  if (!response.ok) throw new Error(`the browser at ${cdp} did not open a tab (${response.status})`);
  const target = await response.json();
  const close = () => fetch(`${base}/json/close/${target.id}`).catch(() => {});
  try {
    const socket = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((done, fail) => { socket.onopen = done; socket.onerror = () => fail(new Error("cannot connect to the tab")); });
    let id = 0;
    const pending = new Map();
    socket.onmessage = (event) => {
      const message = JSON.parse(event.data);
      const call = pending.get(message.id);
      if (!call) return;
      pending.delete(message.id);
      if (message.error) call.fail(new Error(message.error.message));
      else call.done(message.result);
    };
    socket.onclose = () => {
      for (const call of pending.values()) call.fail(new Error("the tab went away"));
      pending.clear();
    };
    const send = (method, params = {}) => new Promise((done, fail) => {
      const call = ++id;
      const timer = setTimeout(() => { pending.delete(call); fail(new Error(`${method} timed out`)); }, 30_000);
      pending.set(call, { done: (value) => { clearTimeout(timer); done(value); }, fail: (error) => { clearTimeout(timer); fail(error); } });
      socket.send(JSON.stringify({ id: call, method, params }));
    });
    const evaluate = async (expression, extra = {}) => {
      const { result, exceptionDetails } = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true, ...extra });
      if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
      return result.value;
    };
    return { send, evaluate, close: async () => { socket.close(); await close(); } };
  } catch (error) {
    await close();
    throw error;
  }
}

/** Loads a page of the harness and waits until it says it is ready; false when it never does. */
async function load(tab, url) {
  await tab.send("Page.navigate", { url });
  const search = JSON.stringify(new URL(url).search);
  for (const end = Date.now() + 15_000; Date.now() < end; await sleep(50)) {
    if (await tab.evaluate(`location.search === ${search} && window.__luReady === true`).catch(() => false)) return true;
  }
  return false;
}

const SETTLE = "new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(done, 300))))";
/** Height of the page's content, or of the window while a dialog is open. */
const HEIGHT = `(() => {
  const open = (root) => [...root.querySelectorAll("*")].some((element) => (element.localName === "dialog" && element.open) || (element.shadowRoot && open(element.shadowRoot)));
  return open(document) ? innerHeight : Math.ceil(document.querySelector(".lu-frame").getBoundingClientRect().bottom + 8);
})()`;

async function commandShots(argv) {
  const { positional: [entry], options } = parse(argv, ["cdp", "out", "states", "themes", "widths", "text", "eval", "name"]);
  const cdp = last(options, "cdp");
  const out = last(options, "out");
  if (!entry || !cdp || !out) throw new Usage("shots needs <harness.ts> --cdp <url> --out <dir>");
  const themes = list(options, "themes", THEMES);
  const widths = list(options, "widths", ["320", "390", "768", "1024"]).map(Number);
  const texts = list(options, "text", ["100", "200"]).map(Number);
  const unknown = themes.filter((theme) => !THEMES.includes(theme));
  if (unknown.length) throw new Usage(`unknown theme ${unknown.join(", ")} (known: ${THEMES.join(", ")})`);
  if (widths.some((width) => !(width > 0)) || texts.some((text) => !(text > 0))) throw new Usage("--widths and --text take numbers");
  await mkdir(out, { recursive: true });

  const server = await serve(entry, { port: 0, watch: false });
  let tab;
  const stop = async () => {
    await tab?.close();
    await server.close();
  };
  for (const signal of ["SIGINT", "SIGTERM"]) process.once(signal, () => void stop().then(() => process.exit(130)));
  const rows = [];
  try {
    tab = await openTab(cdp);
    // Still pictures: no spinner or sheet caught half-way.
    await tab.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
    const viewport = (width) => tab.send("Emulation.setDeviceMetricsOverride", { width, height: 900, deviceScaleFactor: 1, mobile: false });
    let states = list(options, "states", null);
    if (!states) {
      await viewport(widths[0]);
      if (!(await load(tab, `${server.url}?chrome=0&width=full`))) throw new Error("the harness page did not get ready: open it with `lucent-card dev` and look at the console");
      states = await tab.evaluate("window.__lu.scenarios");
    }
    for (const state of states) for (const theme of themes) for (const width of widths) for (const text of texts) {
      const name = `${state}-${theme}-${width}${text === 100 ? "" : `-text${text}`}${last(options, "name") ? `-${last(options, "name")}` : ""}`;
      let failures;
      await viewport(width);
      if (!(await load(tab, `${server.url}?${new URLSearchParams({ state, theme, width: "full", text: String(text), chrome: "0" })}`))) failures = ["the page did not get ready"];
      else {
        try {
          const script = last(options, "eval");
          if (script) await tab.evaluate(script, { replMode: true });
          await tab.evaluate(SETTLE);
          failures = (await tab.evaluate("window.__lu.checks()")).failures;
          const height = await tab.evaluate(HEIGHT);
          const shot = await tab.send("Page.captureScreenshot", { format: "png", clip: { x: 0, y: 0, width, height, scale: 1 }, captureBeyondViewport: true });
          await writeFile(join(out, `${name}.png`), Buffer.from(shot.data, "base64"));
        } catch (error) {
          failures = [error.message.split("\n")[0]];
        }
      }
      rows.push({ name, failures });
    }
  } finally {
    await stop();
  }
  const bad = rows.filter((row) => row.failures.length);
  const column = Math.max(...rows.map((row) => row.name.length));
  console.log(`${rows.length} shots in ${out}, ${rows.length - bad.length} clean`);
  for (const { name, failures } of bad) for (const failure of failures) console.log(`${name.padEnd(column)}  ${failure}`);
  if (bad.length) process.exitCode = 1;
}

const COMMANDS = { build: commandBuild, dev: commandDev, shots: commandShots };
const [command, ...rest] = process.argv.slice(2);
try {
  if (!Object.hasOwn(COMMANDS, command ?? "")) throw new Usage(command && command !== "--help" ? `unknown command ${command}` : "");
  await COMMANDS[command](rest);
} catch (error) {
  if (error instanceof Usage) console.error(`${error.message ? `${error.message}\n\n` : ""}${HELP}`);
  else console.error(`lucent-card: ${error.message}`);
  process.exitCode = error instanceof Usage ? 2 : 1;
}
