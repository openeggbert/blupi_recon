#!/usr/bin/env node
// CNA port derivative of port/tools/web_check.mjs (the SDL3 port's browser check), for the CNA port's web
// package (cna_port/web, build/cna-web/package). Changes: --renderer R (WEBGL2 or WEBGPU) is passed to the
// page as &renderer=R and the log must name it; the default paths are the CNA port's; the test data's
// symbolic links are followed. Run it with Node 22+
// (emsdk's: ~/emsdk/node/24.19.0_64bit/bin/node).
// Browser check of the web build (port/docs/WEB.md). Node 22+ and Chrome (DevTools protocol) or
// Firefox (--browser firefox, WebDriver BiDi), no npm packages.
//
// Serves the assembled site (port/tools/package_web.py) and, for the test only, a game folder as a
// listing (the loader's test-import). For each program given, one headless Chrome:
//   1. opens the program's page, which copies the game's files into IndexedDB and starts the program;
//   2. checks that the title screen is drawn and, with --attract, the attract-mode demo after it;
//   3. reloads the page: the files come from IndexedDB this time, and the program starts again.
// Screenshots go to --output. Never runs an original executable.
//
//   node port/tools/web_check.mjs --site build/port-web/site --output build/port-web/check \
//        --program blupi-sdl3=/path/to/Speedy_Blupi_I [--program ...] [--attract]
//
// With --relay <free-direct-server> --relay-client <native blupi-sdl3> it checks multiplayer between
// the browser and the desktop instead (the first --program, SB1): the server runs on this machine, the
// browser's game creates a room and a session (port/tests/net/sb1_browser_host.input), and the native
// program, started with that room (sb1_browser_client.input, SDL's offscreen video), joins it; both
// must reach PLAY.
import {spawn} from "node:child_process";
import {createServer} from "node:http";
import {readFile, readdir, stat, mkdir, writeFile, rm} from "node:fs/promises";
import {inflateSync} from "node:zlib";
import path from "node:path";
import {once} from "node:events";

if (typeof WebSocket === "undefined") throw new Error("Use Node 22+.");
const options = {site: "build/cna-web/package", output: "build/cna-web/check", renderer: "", chrome: "google-chrome", firefox: "firefox",
                 browser: "chrome", programs: [], attract: false, inputs: "port/tests/net"};
for (let i = 2; i < process.argv.length; i++) {
  const a = process.argv[i];
  if (a === "--attract") options.attract = true;
  else if (a === "--gpu") options.gpu = true;
  else if (a === "--program") { const [name, dir] = process.argv[++i].split("="); options.programs.push({name, dir}); }
  else if (a.startsWith("--")) options[a.slice(2)] = process.argv[++i];
  else throw new Error("unknown argument " + a);
}
const site = path.resolve(options.site), output = path.resolve(options.output);
await rm(output, {recursive: true, force: true});
await mkdir(output, {recursive: true});

async function walk(dir, prefix = "") {
  const out = [];
  for (const entry of await readdir(dir, {withFileTypes: true})) {
    const rel = prefix + entry.name;
    // CNA port: follow symbolic links (build/cna-data's per-target folders link into one copy).
    if ((await stat(path.join(dir, entry.name))).isDirectory()) out.push(...await walk(path.join(dir, entry.name), rel + "/"));
    else out.push({path: rel, size: (await stat(path.join(dir, entry.name))).size});
  }
  return out;
}
const types = {".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".wasm": "application/wasm", ".json": "application/json"};
const testData = Object.fromEntries(options.programs.map((p) => [p.name, path.resolve(p.dir)]));
const inputs = path.resolve(options.inputs);
const http = createServer(async (req, res) => {
  try {
    const url = decodeURIComponent(new URL(req.url, "http://x").pathname);
    let file;
    const m = url.match(/^\/test-data\/([^/]+)\/(.*)$/);
    const input = url.match(/^\/test-input\/([A-Za-z0-9_.-]+)$/);
    if (input) file = path.join(inputs, input[1]);
    else if (m) {
      const root = testData[m[1]];
      if (!root) throw new Error("no test data");
      if (m[2] === "index.json") {
        res.writeHead(200, {"content-type": "application/json"});
        res.end(JSON.stringify(await walk(root)));
        return;
      }
      file = path.join(root, m[2]);
      if (!file.startsWith(root)) throw new Error("outside");
    } else {
      file = path.join(site, url.endsWith("/") ? url + "index.html" : url);
      if (!file.startsWith(site)) throw new Error("outside");
    }
    const data = await readFile(file);
    res.writeHead(200, {"content-type": types[path.extname(file)] || "application/octet-stream"});
    res.end(data);
  } catch (error) {
    res.writeHead(404);
    res.end(String(error));
  }
});
http.listen(0, "127.0.0.1");
await once(http, "listening");
const base = `http://127.0.0.1:${http.address().port}`;
const browsers = [];

async function launch(name) {
  return options.browser === "firefox" ? launchFirefox(name) : launchChrome(name);
}

// The checks' view of one page, on top of three browser operations.
function pageOf(name, {evaluate, navigate, screenshot, errors, consoleLines, command}) {
  return {name, errors, consoleLines, evaluate, command,
    async waitFor(expression, timeout = 60000) {
      const deadline = Date.now() + timeout;
      while (Date.now() < deadline) {
        // A page that is still loading: Chrome reports its old context gone, Firefox a missing element.
        try { if (await evaluate(expression)) return; }
        catch (error) { if (!/context|navigat|discarded|is null|of null/i.test(error.message)) throw error; }
        await new Promise((r) => setTimeout(r, 200));
      }
      const state = await evaluate("({status: document.querySelector('#status')?.textContent, log: document.querySelector('#log')?.textContent.slice(-2000)})");
      throw new Error(name + " timeout: " + expression + "\n" + JSON.stringify(state, null, 1) +
        "\nconsole:\n" + consoleLines.slice(-30).join("\n") + "\nexceptions: " + JSON.stringify(errors).slice(0, 1500));
    },
    async goto(url) {
      await navigate(url);
      await new Promise((r) => setTimeout(r, 500));
    },
    async canvasShot(label) {
      const r = await evaluate("(() => {const b=document.querySelector('#canvas').getBoundingClientRect();return {x:b.x,y:b.y,width:b.width,height:b.height}})()");
      const png = await screenshot(r);
      await writeFile(path.join(output, `${name}-${label}.png`), png);
      return png;
    },
  };
}

// Firefox through WebDriver BiDi: a headless instance with its own profile.
async function launchFirefox(name) {
  const profile = path.join(output, "firefox-" + name);
  await mkdir(profile, {recursive: true});
  await writeFile(path.join(profile, "user.js"), [
    'user_pref("browser.shell.checkDefaultBrowser", false);',
    'user_pref("datareporting.policy.dataSubmissionEnabled", false);',
    'user_pref("toolkit.telemetry.reportingpolicy.firstRun", false);',
    'user_pref("browser.aboutwelcome.enabled", false);',
    'user_pref("media.autoplay.default", 0);',
  ].join("\n") + "\n");
  const firefox = spawn(options.firefox, ["--headless", "--no-remote", "--profile", profile, "--remote-debugging-port=0",
    "--width=1100", "--height=1000"], {stdio: ["ignore", "pipe", "pipe"]});
  browsers.push(firefox);
  const endpoint = await new Promise((resolve, reject) => {
    let text = "";
    const look = (chunk) => {
      text += chunk;
      const match = text.match(/WebDriver BiDi listening on (ws:\/\/[^\s]+)/);
      if (match) resolve(match[1]);
    };
    firefox.stdout.on("data", look);
    firefox.stderr.on("data", look);
    firefox.once("exit", () => reject(new Error("Firefox exited before BiDi startup: " + text)));
  });
  const socket = new WebSocket(endpoint.replace(/\/$/, "") + "/session");
  await once(socket, "open");
  let id = 0;
  const pending = new Map(), errors = [], consoleLines = [];
  socket.onmessage = ({data}) => {
    const message = JSON.parse(data);
    if (message.id !== undefined && pending.has(message.id)) {
      const callbacks = pending.get(message.id);
      pending.delete(message.id);
      if (message.type === "error") callbacks.reject(new Error(message.error + ": " + message.message));
      else callbacks.resolve(message.result);
    } else if (message.method === "log.entryAdded") {
      const entry = message.params;
      if (entry.type === "javascript") errors.push(entry.text);
      else consoleLines.push(entry.level + ": " + entry.text);
    }
  };
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const callId = ++id;
    const timer = setTimeout(() => { pending.delete(callId); reject(new Error(name + ": " + method + " timed out")); }, 60000);
    pending.set(callId, {resolve: (v) => { clearTimeout(timer); resolve(v); }, reject: (e) => { clearTimeout(timer); reject(e); }});
    socket.send(JSON.stringify({id: callId, method, params}));
  });
  await send("session.new", {capabilities: {}});
  await send("session.subscribe", {events: ["log.entryAdded"]});
  const {contexts} = await send("browsingContext.getTree", {});
  const context = contexts[0].context;
  await send("browsingContext.setViewport", {context, viewport: {width: 1100, height: 1000}}).catch(() => {});
  // Results come back as JSON text: BiDi's own value form is not plain JSON.
  const evaluate = async (expression) => {
    const result = await send("script.evaluate", {expression: `(async () => JSON.stringify(await (${expression})))()`,
      target: {context}, awaitPromise: true, resultOwnership: "none"});
    if (result.type === "exception")
      throw new Error(name + ": " + (result.exceptionDetails.text || JSON.stringify(result.exceptionDetails).slice(0, 600)));
    const text = result.result.value;
    return text === undefined ? undefined : JSON.parse(text);
  };
  return pageOf(name, {evaluate, errors, consoleLines,
    navigate: (url) => send("browsingContext.navigate", {context, url, wait: "none"}),
    screenshot: async (r) => Buffer.from((await send("browsingContext.captureScreenshot",
      {context, clip: {type: "box", x: r.x, y: r.y, width: r.width, height: r.height}})).data, "base64"),
  });
}

async function launchChrome(name) {
  // CNA port: --gpu uses the GPU through ANGLE on Vulkan (WebGL 2 and WebGPU); this machine's headless
  // Chrome offers no WebGL at all through SwiftShader.
  const graphics = options.gpu ? ["--use-angle=vulkan", "--enable-features=Vulkan", "--ignore-gpu-blocklist", "--enable-unsafe-webgpu"]
                               : ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"];
  const chrome = spawn(options.chrome, ["--headless=new", "--no-sandbox", "--disable-dev-shm-usage", "--no-first-run",
    "--no-default-browser-check", ...graphics, "--autoplay-policy=no-user-gesture-required",
    "--disable-background-timer-throttling", "--disable-renderer-backgrounding", "--disable-backgrounding-occluded-windows",
    "--remote-debugging-port=0", "--window-size=1100,1000", "--user-data-dir=" + path.join(output, "chrome-" + name)],
    {stdio: ["ignore", "ignore", "pipe"]});
  browsers.push(chrome);
  const endpoint = await new Promise((resolve, reject) => {
    let stderr = "";
    chrome.stderr.on("data", (chunk) => {
      stderr += chunk;
      const match = stderr.match(/DevTools listening on (ws:\/\/[^\s]+)/);
      if (match) resolve(match[1]);
    });
    chrome.once("exit", () => reject(new Error("Chrome exited before CDP startup: " + stderr)));
  });
  const socket = new WebSocket(endpoint);
  await once(socket, "open");
  let id = 0;
  const pending = new Map(), errors = [], consoleLines = [];
  socket.onmessage = ({data}) => {
    const message = JSON.parse(data);
    if (message.id) {
      const callbacks = pending.get(message.id);
      if (!callbacks) return;
      pending.delete(message.id);
      if (message.error) callbacks.reject(new Error(JSON.stringify(message.error)));
      else callbacks.resolve(message.result);
    } else if (message.method === "Runtime.exceptionThrown") errors.push(message.params.exceptionDetails);
    else if (message.method === "Runtime.consoleAPICalled")
      consoleLines.push(message.params.type + ": " + message.params.args.map((a) => a.value ?? a.description ?? "").join(" "));
  };
  const send = (method, params = {}, sessionId) => new Promise((resolve, reject) => {
    const callId = ++id;
    const timer = setTimeout(() => { pending.delete(callId); reject(new Error(name + ": " + method + " timed out")); }, 60000);
    pending.set(callId, {resolve: (v) => { clearTimeout(timer); resolve(v); }, reject: (e) => { clearTimeout(timer); reject(e); }});
    socket.send(JSON.stringify({id: callId, method, params, sessionId}));
  });
  const {targetId} = await send("Target.createTarget", {url: "about:blank"});
  const {sessionId} = await send("Target.attachToTarget", {targetId, flatten: true});
  const command = (method, params) => send(method, params, sessionId);
  await command("Runtime.enable");
  await command("Page.enable");
  // The clipboard as a player's browser allows it after a click (the relay check's room ID), and a
  // page that counts as focused, which a headless one otherwise does not.
  await send("Browser.grantPermissions", {origin: base, permissions: ["clipboardReadWrite", "clipboardSanitizedWrite"]});
  await command("Emulation.setFocusEmulationEnabled", {enabled: true});
  const evaluate = async (expression) => {
    const result = await command("Runtime.evaluate", {expression, awaitPromise: true, returnByValue: true});
    if (result.exceptionDetails) throw new Error(name + ": " + JSON.stringify(result.exceptionDetails));
    return result.result.value;
  };
  return pageOf(name, {evaluate, errors, consoleLines, command,
    navigate: (url) => command("Page.navigate", {url}),
    screenshot: async (r) => Buffer.from((await command("Page.captureScreenshot", {format: "png", clip: {...r, scale: 1}})).data, "base64"),
  });
}

// Share of pixels that are neither black nor one colour, from an 8-bit RGB(A) PNG.
function variety(png) {
  let off = 8, width = 0, height = 0, channels = 0;
  const idat = [];
  while (off < png.length) {
    const len = png.readUInt32BE(off), type = png.toString("ascii", off + 4, off + 8);
    const body = png.subarray(off + 8, off + 8 + len);
    if (type === "IHDR") { width = body.readUInt32BE(0); height = body.readUInt32BE(4); channels = body[9] === 6 ? 4 : 3; }
    if (type === "IDAT") idat.push(body);
    off += 12 + len;
  }
  const raw = inflateSync(Buffer.concat(idat)), stride = width * channels, pixels = Buffer.alloc(height * stride);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)], line = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    for (let x = 0; x < stride; x++) {
      const a = x >= channels ? pixels[y * stride + x - channels] : 0, b = y ? pixels[(y - 1) * stride + x] : 0;
      const c = x >= channels && y ? pixels[(y - 1) * stride + x - channels] : 0;
      const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
      const pred = [0, a, b, (a + b) >> 1, pa <= pb && pa <= pc ? a : pb <= pc ? b : c][filter];
      pixels[y * stride + x] = (line[x] + pred) & 255;
    }
  }
  const colours = new Set();
  let lit = 0;
  for (let i = 0; i < pixels.length; i += channels) {
    if (pixels[i] + pixels[i + 1] + pixels[i + 2] > 30) lit++;
    if (colours.size < 64) colours.add((pixels[i] << 16) | (pixels[i + 1] << 8) | pixels[i + 2]);
  }
  return {lit: lit / (width * height), colours: colours.size};
}

const failures = [];

// Multiplayer between a browser and the desktop through a Free Direct server (--relay).
async function relayCheck() {
  const {name, dir} = options.programs[0];
  const net = await import("node:net");
  const probe = net.createServer();
  probe.listen(0, "127.0.0.1");
  await once(probe, "listening");
  const port = probe.address().port;
  probe.close();
  const server = spawn(path.resolve(options.relay), ["--host", "127.0.0.1", "--port", String(port)], {stdio: ["ignore", "pipe", "pipe"]});
  browsers.push(server);
  let serverLog = "";
  server.stdout.on("data", (c) => serverLog += c);
  server.stderr.on("data", (c) => serverLog += c);
  for (let i = 0; i < 100 && !/listening/.test(serverLog); i++) await new Promise((r) => setTimeout(r, 100));
  const ws = `ws://127.0.0.1:${port}`;
  const page = await launch(name + "-relay");
  await page.goto(`${base}/index.html?program=${name}&test-import=/test-data/${name}&test-play=1` +
                  `&server=${encodeURIComponent(ws)}&test-input=/test-input/sb1_browser_host.input`);
  await page.waitFor("!document.querySelector('#canvas').hidden", 240000);
  await page.waitFor("!document.querySelector('#room').hidden", 120000);
  const room = await page.evaluate("document.querySelector('#room-id').textContent");
  const link = await page.evaluate("document.querySelector('#room-link').href");
  console.log(`${name}: the browser created room ${room}; link ${link}`);
  if (!link.includes("room=" + room)) failures.push("the room link does not name the room");
  if (options.browser !== "firefox") {
    // The host's script clicks the room's ID on the room screen: that copies it (and only that does).
    let copied = "";
    for (let i = 0; i < 100 && copied !== room; i++) {
      copied = await page.evaluate("navigator.clipboard.readText().catch((e) => 'error: ' + e.message)");
      if (copied !== room) await new Promise((r) => setTimeout(r, 100));
    }
    console.log(`${name}: the clipboard after the click on the ID: ${copied}`);
    if (copied !== room) failures.push("the click on the room ID did not copy it");
    // The page's paste reaches the game (the session screen ignores it): Module.blupiPaste, as a
    // clipboard read delivers it, and the browser's own paste event.
    const pasted = await page.evaluate(`(() => { Module.blupiPaste(${JSON.stringify(room)});
      const data = new DataTransfer(); data.setData("text/plain", ${JSON.stringify(room)});
      document.dispatchEvent(new ClipboardEvent("paste", {clipboardData: data})); return true; })()`).catch((e) => e.message);
    if (pasted !== true) failures.push("the page's paste failed: " + pasted);
  }
  // The page's datagrams: a WebRTC data channel to the server, when the server offers one.
  const rtc = await page.evaluate("Module.blupiRtc ? [Module.blupiRtc.sent, Module.blupiRtc.received] : null");
  const user = path.join(output, "relay-client-user");
  await mkdir(user, {recursive: true});
  const client = spawn(path.resolve(options["relay-client"]), ["--data", path.resolve(dir), "--user", user, "--windowed",
    "--net-server", ws, "--net-room", room, "--input", path.join(inputs, "sb1_browser_client.input"),
    // Real time on both sides: the browser hosts at its own pace (slower on a busy machine), so the client
    // runs well past the host's start at its frame 1000.
    "--frames", "2000", "--trace", path.join(output, "relay-client.trace")],
    {stdio: ["ignore", "pipe", "pipe"], env: {...process.env, SDL_VIDEODRIVER: "offscreen", SDL_AUDIODRIVER: "dummy"}});
  browsers.push(client);
  let clientLog = "";
  client.stdout.on("data", (c) => clientLog += c);
  client.stderr.on("data", (c) => clientLog += c);
  const exited = await Promise.race([once(client, "exit").then(([code]) => code), new Promise((r) => setTimeout(() => r("timeout"), 240000))]);
  await writeFile(path.join(output, "relay-client.log"), clientLog);
  await writeFile(path.join(output, "relay-server.log"), serverLog);
  const browserLog = await page.evaluate("document.querySelector('#log').textContent");
  await writeFile(path.join(output, "relay-browser-log.txt"), browserLog);
  const rtcPlayed = await page.evaluate("Module.blupiRtc ? [Module.blupiRtc.sent, Module.blupiRtc.received] : null");
  console.log(`${name}: WebRTC datagrams sent/received by the page: ${JSON.stringify(rtcPlayed)} (at the room: ${JSON.stringify(rtc)})`);
  if (options["expect-webrtc"] && !(rtcPlayed && rtcPlayed[0] > 0 && rtcPlayed[1] > 0))
    failures.push("no datagrams through the page's WebRTC data channel");
  await page.canvasShot("relay-play");
  const trace = await readFile(path.join(output, "relay-client.trace"), "utf8").catch(() => "");
  const clientPlayed = trace.split("\n").some((line) => line.split(" ")[1] === "1525");
  console.log(`native client: exit ${exited}; joined: ${clientLog.includes("joined session")}; reached PLAY: ${clientPlayed}`);
  console.log(`browser host: created session: ${browserLog.includes("created session")}; START: ${browserLog.includes("START")}`);
  if (exited !== 0) failures.push(`the native client exited with ${exited} (see relay-client.log)`);
  if (!clientLog.includes("server room joined") || !clientLog.includes("joined session")) failures.push("the native client did not join the browser's session");
  if (!clientPlayed) failures.push("the native client never reached PLAY");
  if (!browserLog.includes("created session") || !browserLog.includes("START")) failures.push("the browser did not host and start the game");
  if (page.errors.length) failures.push(`${page.errors.length} JavaScript exception(s): ` + JSON.stringify(page.errors[0]).slice(0, 400));
}

const alarm = setTimeout(() => { console.error("web_check exceeded 15 minutes"); cleanup(); process.exit(1); }, 900000);
function cleanup() { for (const b of browsers) b.kill("SIGKILL"); http.close(); }
// Pasting on the server screen (--paste, Chrome): a real Ctrl+V, sent the way a key press reaches the
// page (its editing command runs only if the page does not prevent the key's default), then a click on
// the Paste text, which reads the clipboard with the page's permission. The game's log says what it got.
async function pasteCheck() {
  const {name} = options.programs[0];
  const page = await launch(name + "-paste");
  await page.goto(`${base}/index.html?program=${name}&test-import=/test-data/${name}&test-play=1` +
                  `&server=${encodeURIComponent("ws://127.0.0.1:9")}&test-input=/test-input/sb1_browser_paste.input`);
  await page.waitFor("!document.querySelector('#canvas').hidden", 240000);
  await new Promise((r) => setTimeout(r, 12000));   // the script's frame 110 opens the server screen
  const pasted = async (id) => {
    for (let i = 0; i < 50; i++) {
      const log = await page.evaluate("document.querySelector('#log').textContent");
      const lines = log.split("\n").filter((l) => l.includes("server screen: paste"));
      if (lines.length > id) return lines[id];
      await new Promise((r) => setTimeout(r, 100));
    }
    return null;
  };
  await page.evaluate("navigator.clipboard.writeText('ABCDE-FGHJK-MNPQR-STVWX')");
  await page.command("Input.dispatchKeyEvent", {type: "rawKeyDown", modifiers: 2, key: "v", code: "KeyV",
    windowsVirtualKeyCode: 86, nativeVirtualKeyCode: 86, commands: ["paste"]});
  await page.command("Input.dispatchKeyEvent", {type: "keyUp", modifiers: 2, key: "v", code: "KeyV",
    windowsVirtualKeyCode: 86, nativeVirtualKeyCode: 86});
  const keys = await pasted(0);
  console.log(`${name}: Ctrl+V: ${keys}`);
  if (!keys || !keys.includes("paste of 23 characters")) failures.push("Ctrl+V did not paste the room ID");
  await page.canvasShot("paste-keys");
  await page.evaluate("navigator.clipboard.writeText('https://example.org/?server=example.org&room=QRSTV-WXYZ1-23456-789AB')");
  const point = await page.evaluate("(() => {const r=document.querySelector('#canvas').getBoundingClientRect();return {x:r.x+r.width*500/640,y:r.y+r.height*176/480}})()");
  for (const type of ["mouseMoved", "mousePressed", "mouseReleased"])
    await page.command("Input.dispatchMouseEvent", {type, x: point.x, y: point.y, button: "left", clickCount: 1});
  const click = await pasted(1);
  console.log(`${name}: the Paste text: ${click}`);
  if (!click || !click.includes("paste of 68 characters")) failures.push("the Paste text did not paste the link");
  await page.canvasShot("paste-click");
}

// The cursor after the window lost the focus and got it back (--focus, Chrome): the mouse on the game,
// then out of the canvas and the window blurred (another window clicked), then back. The game's own
// cursor (MouseType 1, the default) must be drawn again where the mouse is.
async function focusCheck() {
  const {name} = options.programs[0];
  const page = await launch(name + "-focus");
  await page.goto(`${base}/index.html?program=${name}&test-import=/test-data/${name}&test-play=1`);
  await page.waitFor("!document.querySelector('#canvas').hidden", 240000);
  await new Promise((r) => setTimeout(r, 6000));
  const at = async (gx, gy) => page.evaluate(`(() => {const r=document.querySelector('#canvas').getBoundingClientRect();return {x:r.x+r.width*${gx}/640,y:r.y+r.height*${gy}/480}})()`);
  const move = async (p) => page.command("Input.dispatchMouseEvent", {type: "mouseMoved", x: p.x, y: p.y});
  const state = async (label) => {
    const css = await page.evaluate("document.querySelector('#canvas').style.cursor");
    await page.canvasShot("focus-" + label);
    console.log(`${name}: ${label}: canvas cursor style '${css}'`);
  };
  const inside = await at(320, 240), inside2 = await at(330, 250);
  await move(inside); await new Promise((r) => setTimeout(r, 800)); await state("before");
  for (const [label, order] of [["leave-blur", ["leave", "blur", "focus", "enter"]],
                                ["blur-inside", ["blur", "focus", "enter"]],
                                ["blur-leave", ["blur", "leave", "enter", "focus"]],
                                ["unfocused-over-game", ["blur", "leave", "enter"]]]) {
    for (const step of order) {
      if (step === "leave") await move({x: 3, y: 3});
      if (step === "blur") await page.evaluate("window.dispatchEvent(new FocusEvent('blur'))");
      if (step === "focus") await page.evaluate("window.dispatchEvent(new FocusEvent('focus'))");
      if (step === "enter") { await move(inside); await new Promise((r) => setTimeout(r, 200)); await move(inside2); }
      await new Promise((r) => setTimeout(r, 600));
    }
    await state(label);
    await move(inside);
    await new Promise((r) => setTimeout(r, 400));
  }
}

try {
  if (options.focus) await focusCheck();
  else if (options.paste) await pasteCheck();
  else if (options.relay) await relayCheck();
  else for (const {name} of options.programs) {
    const page = await launch(name);
    const url = `${base}/index.html?program=${name}` + (options.renderer ? `&renderer=${options.renderer}` : "");
    // 1. First visit: import from the test listing, then play.
    await page.goto(`${url}&test-import=/test-data/${name}&test-play=1`);
    await page.waitFor("!document.querySelector('#canvas').hidden", 240000);
    await page.waitFor(`document.querySelector('#log').textContent.includes('${name} ')`, 60000);
    await new Promise((r) => setTimeout(r, 8000));
    const title = variety(await page.canvasShot("title"));
    console.log(`${name}: title screen ${(title.lit * 100).toFixed(0)} % lit, ${title.colours}+ colours`);
    if (title.lit < 0.3 || title.colours < 16) failures.push(`${name}: title screen not drawn`);
    if (options.attract) {
      await new Promise((r) => setTimeout(r, 60000));
      const demo = variety(await page.canvasShot("attract"));
      console.log(`${name}: after 60 s ${(demo.lit * 100).toFixed(0)} % lit, ${demo.colours}+ colours`);
    }
    // 2. Reload: the files come from IndexedDB now.
    await page.goto(`${url}&test-play=1`);
    await page.waitFor("!document.querySelector('#canvas').hidden", 120000);
    const status = await page.evaluate("document.querySelector('#status').textContent");
    await new Promise((r) => setTimeout(r, 8000));
    const again = variety(await page.canvasShot("reloaded"));
    console.log(`${name}: after reload (stored files) ${(again.lit * 100).toFixed(0)} % lit`);
    if (again.lit < 0.3) failures.push(`${name}: not started from the stored files (${status})`);
    const log = await page.evaluate("document.querySelector('#log').textContent");
    await writeFile(path.join(output, `${name}-log.txt`), log);
    // CNA port: the renderer the program reports (host_cna.cpp init).
    const active = (log.match(/CNA renderer (\S+)/) || [])[1];
    console.log(`${name}: CNA renderer ${active}`);
    if (options.renderer && active !== options.renderer) failures.push(`${name}: renderer ${active}, not ${options.renderer}`);
    if (page.errors.length) failures.push(`${name}: ${page.errors.length} JavaScript exception(s): ` +
      JSON.stringify(page.errors[0]).slice(0, 400));
  }
} catch (error) {
  failures.push(String(error.stack || error));
} finally {
  clearTimeout(alarm);
  cleanup();
}
console.log(failures.length ? "FAIL\n" + failures.join("\n") : options.paste ? "PASS: Ctrl+V and the Paste text pasted on the server screen" : options.relay
  ? "PASS: a browser and a native program played one game through a Free Direct server"
  : "PASS: every program imported its files, started, and started again from the stored files");
process.exit(failures.length ? 1 : 0);
