// Regression fixtures for the code paths resolved during the upstream merge.
const assert = require("node:assert/strict");
const { readFileSync, existsSync } = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const test = require("node:test");

const root = path.join(__dirname, "..");
const read = (file) => readFileSync(path.join(root, file), "utf8");
const settle = async () => {
  for (let i = 0; i < 20; i++) await Promise.resolve();
};

test("both feature sets are registered with upstream injection timing and exclusions", () => {
  const manifest = JSON.parse(read("manifest.json"));
  const scripts = manifest.content_scripts.flatMap((group) => group.js);
  for (const name of [
    "filter-value-picker-search",
    "snapshot-inventory-main",
    "trigger-line-copy",
    "trigger-line-copy-main",
    "trigger-watches",
    "trigger-watch-main",
    "record-history",
    "record-history-main",
    "clipboard-history",
    "clipboard-history-main",
    "table-default-sort",
    "table-default-sort-main",
    "stack-trigger-action-parameters",
    "freeze-table-column",
  ]) {
    assert(scripts.includes(`toggles/${name}.js`), name);
  }
  for (const group of manifest.content_scripts) {
    assert(group.matches.includes("*://*.dmgmori-tulip.com/*"));
    assert(group.exclude_matches.includes("*://support.tulip.co/*"));
    for (const script of group.js) assert(existsSync(path.join(root, script)), script);
  }
  const early = manifest.content_scripts.find(
    (group) => group.run_at === "document_start" && !group.world,
  );
  assert.deepEqual(early.js, ["toggles/lib.js", "toggles/dark-mode.js"]);
  assert.equal(manifest.name, "Tulbelt Add-ons");
  assert.equal(manifest.version, "1.3.0");
  assert(!manifest.permissions.includes("webNavigation"));
  assert(!existsSync(path.join(root, ".claude/worktrees")));
});

function backgroundFixture() {
  const stored = {};
  let handler;
  let toggle = true;
  const chrome = {
    runtime: {
      onInstalled: { addListener() {} },
      onStartup: { addListener() {} },
      onMessage: {
        addListener(fn) {
          handler = fn;
        },
      },
    },
    storage: {
      onChanged: { addListener() {} },
      session: {
        async set(values) {
          Object.assign(stored, values);
        },
        async get(key) {
          return { [key]: stored[key] };
        },
        async remove(key) {
          delete stored[key];
        },
      },
    },
  };
  // Resolve the module's registry import using a fixture; execute the real handler.
  vm.runInNewContext(read("background.js").replace(/^import .*;\r?\n/, ""), {
    chrome,
    URL,
    getToggles: async () => ({ "trigger-dependency-watches": toggle }),
  });
  return {
    disable() {
      toggle = false;
    },
    send(type, url, ctx, profile, frameId = 0) {
      return new Promise((resolve) =>
        assert.equal(handler({ type, ctx, profile }, { url, frameId }, resolve), true),
      );
    },
  };
}

test("trigger watches pin and read on both supported domains without old navigation listeners", async () => {
  const fixture = backgroundFixture();
  const ctx = { workspace: "ws", app: "app", version: "v1" };
  const profile = { refs: [], clauses: [] };
  for (const host of ["example.tulip.co", "example.dmgmori-tulip.com"]) {
    assert.equal(
      await fixture.send(
        "tulbelt-watch-pin",
        `https://${host}/w/ws/apps/app/versions/dev`,
        ctx,
        profile,
      ),
      true,
    );
    assert.equal(await fixture.send("tulbelt-watch-get", `https://${host}/player`, ctx), profile);
    assert.equal(await fixture.send("tulbelt-watch-clear", `https://${host}/player`, ctx), true);
    assert.equal(await fixture.send("tulbelt-watch-get", `https://${host}/player`, ctx), null);
  }
});

test("watch profiles reject other tenants, unsupported hosts, mismatched apps and disabled toggles", async () => {
  const fixture = backgroundFixture();
  const ctx = { workspace: "", app: "app", version: "v1" };
  const profile = { refs: [], clauses: [] };
  assert.equal(
    await fixture.send(
      "tulbelt-watch-pin",
      "https://example.tulip.co/apps/app/versions/dev",
      ctx,
      profile,
    ),
    true,
  );
  assert.equal(await fixture.send("tulbelt-watch-get", "https://other.tulip.co/player", ctx), null);
  assert.equal(
    await fixture.send("tulbelt-watch-get", "https://example.tulip.co.evil.invalid/player", ctx),
    null,
  );
  assert.equal(
    await fixture.send(
      "tulbelt-watch-pin",
      "https://example.tulip.co/apps/other/versions/dev",
      ctx,
      profile,
    ),
    false,
  );
  assert.equal(
    await fixture.send("tulbelt-watch-get", "https://example.tulip.co/player", ctx, undefined, 1),
    null,
  );
  fixture.disable();
  assert.equal(
    await fixture.send("tulbelt-watch-get", "https://example.tulip.co/player", ctx),
    null,
  );
});

function snapshotFixture({ get } = {}) {
  let now = 100000;
  let nextTimer = 0;
  const timeouts = new Map();
  const intervals = new Map();
  const elements = new Map();
  const stored = {};
  const eventHandlers = new Map();
  const locks = new Map();
  const local = {
    async get(keys) {
      return get ? get(keys) : structuredClone(stored);
    },
    async set(values) {
      Object.assign(stored, structuredClone(values));
    },
  };
  const location = new URL("https://example.tulip.co/apps/app/versions/dev");
  const chrome = {
    runtime: { id: "extension" },
    storage: { local, onChanged: { addListener() {} } },
  };
  const noop = () => {};
  const context = {
    chrome,
    location,
    Event: class {
      constructor(type) {
        this.type = type;
      }
    },
    Date: { now: () => now },
    navigator: {
      locks: {
        request(key, fn) {
          const pending = (locks.get(key) || Promise.resolve()).then(fn);
          locks.set(key, pending.catch(noop));
          return pending;
        },
      },
    },
    document: {
      hidden: false,
      hasFocus: () => true,
      querySelector: (selector) => elements.get(selector) || null,
      addEventListener: noop,
      removeEventListener: noop,
      body: { append: noop },
      createElement: () => ({
        dataset: {},
        style: {},
        setAttribute: noop,
        append: noop,
        remove: noop,
      }),
    },
    window: {
      addEventListener: (name, fn) => eventHandlers.set(name, fn),
      removeEventListener: (name) => eventHandlers.delete(name),
    },
    setTimeout: (fn, ms) => {
      timeouts.set(++nextTimer, { fn, ms });
      return nextTimer;
    },
    clearTimeout: (id) => timeouts.delete(id),
    setInterval: (fn) => {
      intervals.set(++nextTimer, fn);
      return nextTimer;
    },
    clearInterval: (id) => intervals.delete(id),
  };
  const source = read("toggles/auto-snapshot.js").replace(
    "  void sync();",
    `
    globalThis.fixture = { settings, scope, capture, tick, sync, describe, state,
      get enabled() { return enabled; }, get generation() { return generation; },
      get minutes() { return minutes; }, get note() { return note; } };
    void sync();`,
  );
  vm.runInNewContext(source, context);
  return {
    hooks: context.fixture,
    chrome,
    local,
    elements,
    stored,
    intervals,
    location,
    async advance(ms = 1000) {
      now += ms;
      await context.fixture.tick();
    },
    async flushTimeout(ms) {
      for (const [id, timer] of timeouts)
        if (timer.ms === ms) {
          timeouts.delete(id);
          timer.fn();
        }
      await settle();
    },
  };
}

test("custom snapshot intervals and structural change notes survive the merge", async () => {
  const f = snapshotFixture();
  await settle();
  for (const minutes of [15, 30, 60, 120]) {
    f.hooks.settings({ snapshotMinutes: minutes, snapshotNote: "My note", toggles: {} });
    assert.equal(f.hooks.minutes, minutes);
    assert.equal(f.hooks.note, "My note");
  }
  const description = f.hooks.describe(
    { steps: [["a", "Before"]] },
    {
      steps: [
        ["a", "After"],
        ["b", "Review"],
      ],
    },
    true,
  );
  assert.match(description, /Renamed steps: Before → After/);
  assert.match(description, /Added steps: Review/);
});

test("snapshot counters remain scoped by tenant, workspace, app and version", async () => {
  const f = snapshotFixture();
  await settle();
  const first = f.hooks.scope();
  f.stored[first] = { elapsed: 120000, baseline: { steps: [] } };
  f.hooks.settings({ toggles: { "auto-snapshot": true } });
  await settle();
  for (let i = 0; i < 5; i++) await f.advance();
  assert.equal(f.stored[first].elapsed, 125000);
  f.location.pathname = "/apps/app/versions/v2";
  await f.advance();
  assert.notEqual(f.hooks.scope(), first);
  assert.equal((await f.hooks.state(f.hooks.scope())).elapsed, 0);
  assert.equal(f.stored[first].elapsed, 125000);
});

test("disabling while the snapshot modal appears closes it without submitting", async () => {
  const f = snapshotFixture();
  await settle();
  f.hooks.settings({ toggles: { "auto-snapshot": true } });
  await settle();
  let closed = 0;
  let submitted = 0;
  const dialog = {
    querySelector: (selector) =>
      selector.includes("close-modal")
        ? {
            click() {
              closed++;
            },
          }
        : {
            click() {
              submitted++;
            },
          },
  };
  const field = { closest: () => dialog };
  const btn = { addEventListener() {}, removeEventListener() {}, dispatchEvent() {}, click() {} };
  const capture = f.hooks.capture(f.hooks.scope(), { elapsed: 900000 }, btn, f.hooks.generation);
  f.hooks.settings({ toggles: { "auto-snapshot": false } });
  f.elements.set('[data-testid="version-description-input"]', field);
  await f.flushTimeout(100);
  await capture;
  assert.equal(closed, 1);
  assert.equal(submitted, 0);
  assert.equal(f.intervals.size, 0);
});

test("stale storage reads cannot restart a snapshot timer after disabling it", async () => {
  const reads = [];
  const f = snapshotFixture({ get: () => new Promise((resolve) => reads.push(resolve)) });
  const latest = f.hooks.sync();
  reads[1]({ toggles: { "auto-snapshot": false } });
  await latest;
  reads[0]({ toggles: { "auto-snapshot": true } });
  await settle();
  assert.equal(f.hooks.enabled, false);
  assert.equal(f.intervals.size, 0);
});

test("extension invalidation stops snapshot timers", async () => {
  const f = snapshotFixture();
  await settle();
  f.hooks.settings({ toggles: { "auto-snapshot": true } });
  await settle();
  delete f.chrome.runtime.id;
  await f.hooks.tick();
  assert.equal(f.hooks.enabled, false);
  assert.equal(f.intervals.size, 0);
});
