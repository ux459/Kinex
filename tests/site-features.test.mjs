import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs/promises";
import { existsSync, readFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Window } from "happy-dom";
import { validateMotionHtml } from "../src/plugins/check-explain-motion.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, "..");
const cli = path.join(repoRoot, "bin", "kinex.js");
const exampleSite = path.join(repoRoot, "examples", "blog");
const runtimeDir = path.join(repoRoot, "src", "runtime");
// Site chrome (menu, transitions, chapter rail, reveals) is owned by the
// engine runtime; themes style it but do not duplicate it.
const siteScript = readFileSync(
  path.join(repoRoot, "src", "runtime", "motion-director.js"),
  "utf8",
);

function runCli(args, cwd) {
  return spawnSync(process.execPath, [cli, ...args], {
    cwd,
    encoding: "utf8",
  });
}

async function createSiteCopy(t) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "kinex-feature-"));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  await fs.cp(exampleSite, dir, {
    recursive: true,
    filter: (source) => !source.endsWith(`${path.sep}dist`),
  });
  return dir;
}

async function editSiteJson(dir, mutate) {
  const file = path.join(dir, "site.json");
  const raw = JSON.parse(await fs.readFile(file, "utf8"));
  mutate(raw);
  await fs.writeFile(file, JSON.stringify(raw, null, 2) + "\n");
}

test("example build injects motion assets only into pages that use data-kx", async (t) => {
  const dir = await createSiteCopy(t);
  const result = runCli(["build"], dir);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /Built 18 pages/);

  const dist = path.join(dir, "dist");
  const motionPost = await fs.readFile(
    path.join(dist, "posts", "the-cache-stampede", "index.html"),
    "utf8",
  );
  assert.match(
    motionPost,
    /<link rel="stylesheet" href="\/assets\/explain-motion\.css">/,
  );
  assert.match(motionPost, /<script src="\/assets\/kinex\.js" defer><\/script>/);
  assert.match(motionPost, /data-kx="cause"/);
  assert.match(motionPost, /data-kx="flow"/);
  assert.match(motionPost, /data-kx="aggregate"/);

  const motionPages = [
    ["index.html"],
    ["motion", "index.html"],
    ["ai", "index.html"],
  ];
  for (const relative of motionPages) {
    const html = await fs.readFile(path.join(dist, ...relative), "utf8");
    assert.match(
      html,
      /<link rel="stylesheet" href="\/assets\/explain-motion\.css">/,
      `${relative.join("/")} must load the motion stylesheet`,
    );
    assert.match(
      html,
      /<script src="\/assets\/kinex\.js" defer><\/script>/,
      `${relative.join("/")} must load the motion runtime`,
    );
    assert.match(html, /data-kx=/, `${relative.join("/")} must contain motion markup`);
  }

  const plainPages = [
    ["posts", "index.html"],
    ["posts", "hello-kinex", "index.html"],
    ["about", "index.html"],
    ["404.html"],
  ];
  for (const relative of plainPages) {
    const html = await fs.readFile(path.join(dist, ...relative), "utf8");
    assert.doesNotMatch(
      html,
      /<script[^>]*src="\/assets\/kinex\.js"/,
      `${relative.join("/")} must not load the motion runtime`,
    );
    assert.doesNotMatch(html, /data-kx=/);
    assert.doesNotMatch(
      html,
      /<link[^>]*href="\/assets\/explain-motion\.css"/,
      `${relative.join("/")} must not load the motion stylesheet`,
    );
  }

  // docs/index.html contains data-kx examples inside fenced code, so its
  // HTML text mentions the attribute without containing a motion figure.
  const docs = await fs.readFile(path.join(dist, "docs", "index.html"), "utf8");
  assert.doesNotMatch(docs, /<script[^>]*src="\/assets\/kinex\.js"/);
  assert.doesNotMatch(docs, /<link[^>]*href="\/assets\/explain-motion\.css"/);
  assert.doesNotMatch(docs, /<figure[^>]*data-kx=/);

  assert.equal(
    await fs.readFile(path.join(dist, "assets", "kinex.js"), "utf8"),
    await fs.readFile(path.join(runtimeDir, "kinex.js"), "utf8"),
  );
  assert.equal(
    await fs.readFile(
      path.join(dist, "assets", "explain-motion.css"),
      "utf8",
    ),
    await fs.readFile(path.join(runtimeDir, "explain-motion.css"), "utf8"),
  );
});

test("check renders in memory, validates the example site, and writes nothing", async (t) => {
  const dir = await createSiteCopy(t);
  const result = runCli(["check"], dir);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /Checked 18 pages: no problems found\./);
  assert.equal(existsSync(path.join(dir, "dist")), false);
});

test("check reports invalid motion markup while build still succeeds", async (t) => {
  const dir = await createSiteCopy(t);
  const postDir = path.join(dir, "content", "posts");
  await fs.writeFile(
    path.join(postDir, "motion-invalid.md"),
    [
      "---",
      "title: Broken motion fixtures",
      "date: 2026-03-04",
      "summary: Fixtures that exercise validation errors.",
      "tags: [test]",
      "---",
      "",
      "Intro paragraph.",
      "",
      '<figure data-kx="cause" data-kx-from="a">',
      '  <div id="a">A</div>',
      "</figure>",
      "",
      '<figure data-kx="flow" data-kx-from="a" data-kx-via="a" data-kx-to="b">',
      '  <div id="a">A</div>',
      '  <div id="b">B</div>',
      "</figure>",
      "",
      '<figure data-kx="aggregate" data-kx-inputs="one" data-kx-target="t">',
      '  <div id="one">1</div>',
      '  <div id="t">T</div>',
      "</figure>",
      "",
      '<figure data-kx="mystery">',
      '  <div id="z">Z</div>',
      "</figure>",
      "",
      '<figure data-kx="cause" data-kx-from="a" data-kx-to="b" data-kx-frm="a">',
      '  <div id="a">A</div>',
      '  <div id="a">A again</div>',
      '  <div id="b">B</div>',
      '  <figure data-kx="flow" data-kx-from="x" data-kx-via="y" data-kx-to="z">',
      '    <div id="x">X</div>',
      '    <div id="y">Y</div>',
      '    <div id="z">Z</div>',
      "  </figure>",
      "</figure>",
      "",
    ].join("\n"),
  );

  const check = runCli(["check"], dir);
  assert.equal(check.status, 1);
  const output = check.stdout + check.stderr;
  assert.match(output, /Check failed: \d+ problems? in 19 pages\./);
  assert.match(output, /posts\/motion-invalid\/index\.html/);
  assert.match(output, /data-kx-to is required for the cause primitive/);
  assert.match(output, /data-kx-via must reference elements other than from\/to/);
  assert.match(output, /data-kx-inputs must reference at least two elements/);
  assert.match(output, /data-kx must be "cause", "flow", or "aggregate"/);
  assert.match(output, /Duplicate id "a" inside the figure/);
  assert.match(output, /Unknown attribute "data-kx-frm"/);
  assert.match(output, /Nested \[data-kx\] containers are not supported/);
  assert.equal(existsSync(path.join(dir, "dist")), false);

  const build = runCli(["build"], dir);
  assert.equal(build.status, 0, build.stderr);
  const created = await fs.readFile(
    path.join(dir, "dist", "posts", "motion-invalid", "index.html"),
    "utf8",
  );
  assert.match(created, /data-kx="mystery"/);
  assert.match(created, /data-kx="cause"/);
});

test("check reports motion markup when explain-motion is disabled", async (t) => {
  const dir = await createSiteCopy(t);
  await editSiteJson(dir, (raw) => {
    raw.plugins = { ...(raw.plugins || {}), "explain-motion": false };
  });

  const build = runCli(["build"], dir);
  assert.equal(build.status, 0, build.stderr);
  const post = await fs.readFile(
    path.join(dir, "dist", "posts", "the-cache-stampede", "index.html"),
    "utf8",
  );
  assert.match(post, /data-kx="cause"/);
  assert.doesNotMatch(post, /assets\/kinex\.js/);
  assert.doesNotMatch(post, /assets\/explain-motion\.css/);
  assert.equal(existsSync(path.join(dir, "dist", "assets", "kinex.js")), false);
  assert.equal(
    existsSync(path.join(dir, "dist", "assets", "explain-motion.css")),
    false,
  );

  const check = runCli(["check"], dir);
  assert.equal(check.status, 1);
  assert.match(
    check.stderr,
    /Page uses explanatory motion markup \(data-kx\), but the "explain-motion" plugin is disabled/,
  );
  assert.match(check.stderr, /posts\/the-cache-stampede\/index\.html/);
});

test("disabling check-explain-motion leaves check without motion validators", async (t) => {
  const dir = await createSiteCopy(t);
  await editSiteJson(dir, (raw) => {
    raw.plugins = {
      ...(raw.plugins || {}),
      "check-explain-motion": false,
      "explain-motion": false,
    };
  });
  const check = runCli(["check"], dir);
  assert.equal(check.status, 0, check.stderr);
  assert.match(check.stdout, /Checked 18 pages: no check validators enabled\./);
});

test("built-in paper theme can be activated and changes the rendered site", async (t) => {
  const dir = await createSiteCopy(t);
  const before = runCli(["theme", "list"], dir);
  assert.equal(before.status, 0, before.stderr);
  assert.match(before.stdout, /\* signal .*Kinex Signal/);
  assert.match(before.stdout, /^\s+default .*Kinex Default \(built-in\)/m);
  assert.match(before.stdout, /^\s+paper .*Kinex Paper \(built-in\)/m);

  await editSiteJson(dir, (raw) => {
    delete raw.settings;
  });
  const use = runCli(["theme", "use", "paper"], dir);
  assert.equal(use.status, 0, use.stderr);

  const after = runCli(["theme", "list"], dir);
  assert.match(after.stdout, /^\* paper .*Kinex Paper \(built-in\)/m);
  assert.match(after.stdout, /^\s+signal .*Kinex Signal/m);
  assert.match(after.stdout, /^\s+default .*Kinex Default \(built-in\)/m);

  const check = runCli(["check"], dir);
  assert.equal(check.status, 0, check.stderr);
  assert.match(check.stdout, /Checked 18 pages: no problems found\./);

  const build = runCli(["build"], dir);
  assert.equal(build.status, 0, build.stderr);
  assert.match(build.stdout, /Built 18 pages/);

  const dist = path.join(dir, "dist");
  const index = await fs.readFile(path.join(dist, "index.html"), "utf8");
  assert.match(index, /class="theme-paper"/);
  assert.match(index, /class="site-header paper-masthead"/);
  assert.match(index, />Kinex Paper</);
  assert.match(index, /href="\/assets\/theme-tokens\.css"/);
  assert.match(index, /--accent: #1F4E8C/);
  assert.match(index, /--accent: #8FB4E3/);
  assert.match(index, /href="\/posts\/the-cache-stampede\/"/);

  const tokens = await fs.readFile(
    path.join(dist, "assets", "theme-tokens.css"),
    "utf8",
  );
  assert.match(tokens, /--paper: #f6f1e6/);
  assert.match(tokens, /prefers-color-scheme: dark/);
  assert.match(tokens, /--paper: #141310/);
  assert.match(tokens, /--font-sans: [\s\S]*Georgia/);

  const themeCss = await fs.readFile(
    path.join(dist, "assets", "theme.css"),
    "utf8",
  );
  assert.match(themeCss, /\.paper-masthead/);
  assert.match(themeCss, /\.paper-prose > p:first-of-type::first-letter/);
});

test("theme use rejects unknown and unsafe theme ids", async (t) => {
  const dir = await createSiteCopy(t);
  const unknown = runCli(["theme", "use", "no-such-theme"], dir);
  assert.equal(unknown.status, 1);
  assert.match(unknown.stderr, /is not installed or built in/);

  const raw = JSON.parse(await fs.readFile(path.join(dir, "site.json"), "utf8"));
  raw.theme = "../default";
  await fs.writeFile(path.join(dir, "site.json"), JSON.stringify(raw, null, 2) + "\n");
  const traversal = runCli(["build"], dir);
  assert.equal(traversal.status, 1);
  assert.match(traversal.stderr, /not a valid theme id/);
});

test("motion validation ignores escaped code examples", () => {
  assert.deepEqual(
    validateMotionHtml(
      '<pre><code>&lt;figure data-kx="cause" data-kx-from="a"&gt;</code></pre>',
    ),
    [],
  );
  assert.deepEqual(validateMotionHtml("<p data-kx-state=\"done\">plain</p>"), []);
  const errors = validateMotionHtml(
    '<figure data-kx="flow" data-kx-from="a" data-kx-to="b" data-kx-duration="99999"><div id="a"></div><div id="b"></div></figure>',
  );
  assert.equal(errors.length, 1);
  assert.match(
    errors[0],
    /data-kx-duration must be a number between 100 and 10000 milliseconds/,
  );
});

function createSiteWindow(body, options = {}) {
  const window = new Window({
    url: "https://example.test/posts/",
    settings: {
      disableJavaScriptFileLoading: true,
      disableCSSFileLoading: true,
      enableFileSystemHttpRequests: false,
    },
  });
  window.document.body.innerHTML = body;

  const reduced = Boolean(options.reducedMotion);
  window.matchMedia = (query) => ({
    matches: query.includes("prefers-reduced-motion") ? reduced : false,
    media: query,
    onchange: null,
    addEventListener() {},
    removeEventListener() {},
    addListener() {},
    removeListener() {},
    dispatchEvent() {
      return false;
    },
  });

  window.__timers = [];
  window.setTimeout = (callback, delay) => {
    window.__timers.push({ callback, delay });
    return window.__timers.length;
  };

  if (options.observerFactory) {
    window.IntersectionObserver = options.observerFactory(window);
  }

  window.__clickHandlers = [];
  const addEventListener = window.document.addEventListener.bind(window.document);
  window.document.addEventListener = (type, handler, listenerOptions) => {
    if (type === "click") {
      window.__clickHandlers.push(handler);
      return;
    }
    return addEventListener(type, handler, listenerOptions);
  };

  window.eval(siteScript);
  return window;
}

function fireSiteClick(window, selector, init = {}) {
  const element = window.document.querySelector(selector);
  assert.ok(element, `missing element ${selector}`);
  const handler = window.__clickHandlers[0];
  assert.ok(handler, "expected the site script to register a click handler");
  const event = {
    target: element,
    defaultPrevented: false,
    button: 0,
    metaKey: false,
    ctrlKey: false,
    shiftKey: false,
    altKey: false,
    preventDefault() {
      this.defaultPrevented = true;
    },
    ...init,
  };
  handler(event);
  return event;
}

test("site chrome intercepts internal pages and leaves special links native", () => {
  {
    const window = createSiteWindow(
      '<a id="about" href="/about/"><span id="about-text">About</span></a>',
    );
    try {
      const event = fireSiteClick(window, "#about-text");
      assert.equal(event.defaultPrevented, true);
      assert.ok(
        window.document.documentElement.classList.contains("is-leaving"),
      );
      assert.equal(window.sessionStorage.getItem("kinex:transition"), "1");
      assert.deepEqual(
        window.__timers.map((timer) => timer.delay),
        [640, 4000],
      );
    } finally {
      window.close();
    }
  }

  const nativeCases = [
    {
      name: "hash-only link",
      body: '<a id="x" href="#section">Jump</a>',
    },
    {
      name: "same-page hash link",
      body: '<a id="x" href="/posts/#top">Top</a>',
    },
    {
      name: "external link",
      body: '<a id="x" href="https://other.test/about/">Other</a>',
    },
    {
      name: "new-tab link",
      body: '<a id="x" href="/about/" target="_blank">About</a>',
    },
    {
      name: "download link",
      body: '<a id="x" href="/about/" download>Download</a>',
    },
    {
      name: "non-HTML file",
      body: '<a id="x" href="/feed.xml">Feed</a>',
    },
    {
      name: "mailto link",
      body: '<a id="x" href="mailto:hello@example.test">Mail</a>',
    },
    {
      name: "opt-out link",
      body: '<a id="x" href="/about/" data-no-transition>About</a>',
    },
  ];
  for (const testCase of nativeCases) {
    const window = createSiteWindow(testCase.body);
    try {
      const event = fireSiteClick(window, "#x");
      assert.equal(
        event.defaultPrevented,
        false,
        `${testCase.name} must keep native navigation`,
      );
      assert.equal(
        window.document.documentElement.classList.contains("is-leaving"),
        false,
        `${testCase.name} must not start a transition`,
      );
      assert.equal(
        window.sessionStorage.getItem("kinex:transition"),
        null,
        `${testCase.name} must not set the transition flag`,
      );
    } finally {
      window.close();
    }
  }

  {
    const window = createSiteWindow('<a id="about" href="/about/">About</a>');
    try {
      const event = fireSiteClick(window, "#about", { metaKey: true });
      assert.equal(event.defaultPrevented, false);
      assert.equal(
        window.document.documentElement.classList.contains("is-leaving"),
        false,
      );
    } finally {
      window.close();
    }
  }
});

test("site chrome reveals target safe content and clear their classes", () => {
  const window = createSiteWindow(
    [
      '<section><div class="section-head" id="safe">Heading</div></section>',
      '<section class="kx-motion"><div class="section-head" id="unsafe">Figure</div><figure data-kx="cause"></figure></section>',
      '<div><article class="bento-card" id="card-1">One</article><article class="bento-card" id="card-2">Two</article></div>',
    ].join(""),
    {
      observerFactory(targetWindow) {
        targetWindow.__observers = [];
        return class {
          constructor(callback, options) {
            this.callback = callback;
            this.options = options;
            this.targets = [];
            targetWindow.__observers.push(this);
          }
          observe(target) {
            this.targets.push(target);
          }
          unobserve(target) {
            this.targets = this.targets.filter((item) => item !== target);
          }
          disconnect() {
            this.targets = [];
          }
        };
      },
    },
  );
  try {
    const root = window.document.documentElement;
    assert.ok(root.classList.contains("has-reveal"));
    assert.equal(window.document.querySelectorAll(".reveal").length, 3);
    assert.equal(
      window.document.querySelector("#unsafe").classList.contains("reveal"),
      false,
    );
    assert.equal(
      window.document.querySelector("#card-2").style.getPropertyValue("--reveal-delay"),
      "70ms",
    );

    const observer = window.__observers[0];
    assert.ok(observer);
    assert.equal(observer.options.rootMargin, "0px 0px -8% 0px");
    assert.equal(observer.targets.length, 3);

    observer.callback([
      { isIntersecting: true, target: window.document.querySelector("#card-1") },
      { isIntersecting: true, target: window.document.querySelector("#card-2") },
    ]);
    assert.ok(
      window.document.querySelector("#card-1").classList.contains("is-visible"),
    );
    assert.ok(
      window.document.querySelector("#card-2").classList.contains("is-visible"),
    );
    assert.equal(
      window.document.querySelector("#safe").classList.contains("is-visible"),
      false,
    );
    // Per-element cleanup timers: 820ms base plus each element's own delay.
    const cleanupDelays = window.__timers
      .map((timer) => timer.delay)
      .filter((delay) => delay < 2000);
    assert.deepEqual(cleanupDelays, [820, 890]);

    // A separate fail-safe reveals only nodes already in the viewport that the
    // observer never reported. It must exist: a callback that never arrives
    // would otherwise strand on-screen content at `opacity: 0`.
    const watchdog = window.__timers.find((timer) => timer.delay >= 2000);
    assert.ok(watchdog, "expected a reveal watchdog timer");

    window.__timers
      .filter((timer) => timer.delay < 2000)
      .forEach((timer) => timer.callback());
    assert.equal(window.document.querySelectorAll(".reveal").length, 1);
    assert.equal(
      window.document.querySelector("#card-2").hasAttribute("style"),
      false,
    );

    // A node below the fold is NOT revealed by the watchdog: keeping `.reveal`
    // and `has-reveal` is what lets its scroll-triggered animation still run.
    const safe = window.document.querySelector("#safe");
    safe.getBoundingClientRect = () => ({ top: 2000, bottom: 2100 });
    watchdog.callback();
    assert.equal(safe.classList.contains("is-visible"), false);
    assert.equal(root.classList.contains("has-reveal"), true);
    assert.equal(window.document.querySelectorAll(".reveal").length, 1);

    // A node already in the viewport IS rescued if the observer stayed silent.
    safe.getBoundingClientRect = () => ({ top: 40, bottom: 120 });
    watchdog.callback();
    assert.ok(safe.classList.contains("is-visible"), "on-screen node must be revealed");
    assert.equal(root.classList.contains("has-reveal"), false);
  } finally {
    window.close();
  }
});

test("site chrome respects reduced motion", () => {
  const window = createSiteWindow(
    '<a id="about" href="/about/">About</a><div class="bento-card">Card</div>',
    {
      reducedMotion: true,
      observerFactory(targetWindow) {
        targetWindow.__observers = [];
        return class {
          constructor() {
            targetWindow.__observers.push(this);
          }
          observe() {}
          unobserve() {}
          disconnect() {}
        };
      },
    },
  );
  try {
    const root = window.document.documentElement;
    assert.equal(root.classList.contains("has-reveal"), false);
    assert.equal(window.document.querySelectorAll(".reveal").length, 0);
    assert.equal(window.__observers.length, 0);
    assert.equal(window.__clickHandlers.length, 0);
    assert.equal(window.__timers.length, 0);
  } finally {
    window.close();
  }
});
