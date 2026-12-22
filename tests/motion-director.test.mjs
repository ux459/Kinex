import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Window } from "happy-dom";

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, "..");
const runtimeDir = path.join(repoRoot, "src", "runtime");
const directorScript = readFileSync(
  path.join(runtimeDir, "motion-director.js"),
  "utf8",
);
const directorCss = readFileSync(
  path.join(runtimeDir, "motion-director.css"),
  "utf8",
);

/**
 * Build a window with the runtime's assumptions stubbed out: matchMedia,
 * timers, IntersectionObserver, and a capability profile. Every stub records
 * what the runtime asked for so the tests can assert it stayed quiet.
 */
function createDirectorWindow(body, options = {}) {
  const window = new Window({
    url: options.url || "https://example.test/",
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

  if (options.hardware) {
    Object.defineProperty(window.navigator, "hardwareConcurrency", {
      value: options.hardware.cores,
      configurable: true,
    });
    Object.defineProperty(window.navigator, "deviceMemory", {
      value: options.hardware.memory,
      configurable: true,
    });
    Object.defineProperty(window.navigator, "connection", {
      value: options.hardware.connection || {},
      configurable: true,
    });
  }

  window.__timers = [];
  window.setTimeout = (callback, delay) => {
    window.__timers.push({ callback, delay });
    return window.__timers.length;
  };
  window.__frames = [];
  window.requestAnimationFrame = (callback) => {
    window.__frames.push(callback);
    return window.__frames.length;
  };
  window.cancelAnimationFrame = () => {};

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

  // The runtime reads `startViewTransition` once at setup time, so a test that
  // wants the view-transition path must install it before evaluation.
  if (options.startViewTransition) {
    window.__viewTransitions = 0;
    window.__finishTransition = null;
    window.document.startViewTransition = (update) => {
      window.__viewTransitions += 1;
      update();
      return {
        finished: new Promise((resolve) => {
          window.__finishTransition = resolve;
        }),
      };
    };
  }

  window.eval(directorScript);
  return window;
}

function passiveObserver(targetWindow, key = "__observers") {
  targetWindow[key] = [];
  return class {
    constructor(callback, observerOptions) {
      this.callback = callback;
      this.options = observerOptions;
      this.targets = [];
      targetWindow[key].push(this);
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
}

test("motion director exposes a capability tier on the root element", () => {
  const high = createDirectorWindow("<main></main>", {
    hardware: { cores: 12, memory: 8, connection: { effectiveType: "4g" } },
  });
  try {
    assert.equal(
      high.document.documentElement.getAttribute("data-md-tier"),
      "high",
    );
  } finally {
    high.close();
  }

  const standard = createDirectorWindow("<main></main>", {
    hardware: { cores: 6, memory: 4, connection: { effectiveType: "4g" } },
  });
  try {
    assert.equal(
      standard.document.documentElement.getAttribute("data-md-tier"),
      "standard",
    );
  } finally {
    standard.close();
  }

  const low = createDirectorWindow("<main></main>", {
    hardware: { cores: 4, memory: 2, connection: { effectiveType: "3g" } },
  });
  try {
    assert.equal(low.document.documentElement.getAttribute("data-md-tier"), "low");
  } finally {
    low.close();
  }

  // saveData and very slow network always win, regardless of cores.
  const minimal = createDirectorWindow("<main></main>", {
    hardware: {
      cores: 16,
      memory: 8,
      connection: { effectiveType: "2g", saveData: true },
    },
  });
  try {
    assert.equal(
      minimal.document.documentElement.getAttribute("data-md-tier"),
      "minimal",
    );
  } finally {
    minimal.close();
  }
});

test("motion particles skip silently when canvas 2d context is unavailable", () => {
  // happy-dom returns null from getContext("2d"): the runtime must not throw
  // and must not schedule any animation frame.
  const window = createDirectorWindow(
    '<div class="stage"><canvas data-md-particles="1"></canvas></div>',
    {
      observerFactory: (targetWindow) => passiveObserver(targetWindow),
      hardware: { cores: 8, memory: 8 },
    },
  );
  try {
    assert.equal(window.document.querySelector("canvas").getContext("2d"), null);
    assert.equal(
      window.document.documentElement.getAttribute("data-md-tier"),
      "high",
    );
    assert.equal(window.__frames.length, 0);
  } finally {
    window.close();
  }
});

test("motion particles stay off under reduced motion", () => {
  const window = createDirectorWindow(
    '<canvas data-md-particles="1"></canvas>',
    {
      reducedMotion: true,
      hardware: { cores: 12, memory: 8 },
      observerFactory: (targetWindow) => passiveObserver(targetWindow),
    },
  );
  try {
    assert.equal(
      window.__observers.length,
      0,
      "reduced motion must not create observers",
    );
    assert.equal(window.__frames.length, 0);
    assert.equal(window.__clickHandlers.length, 0);
    assert.equal(window.__timers.length, 0);
  } finally {
    window.close();
  }
});

test("motion scroll stage only runs on high-tier hardware", () => {
  const body = '<section data-md-parallax="24" id="stage">Depth</section>';

  const low = createDirectorWindow(body, {
    hardware: { cores: 4, memory: 2 },
    observerFactory: (targetWindow) => passiveObserver(targetWindow),
  });
  try {
    assert.equal(low.document.documentElement.getAttribute("data-md-tier"), "low");
    assert.equal(low.__observers.length, 0);
    assert.equal(
      low.document.querySelector("#stage").style.getPropertyValue("--md-progress"),
      "",
    );
  } finally {
    low.close();
  }

  const high = createDirectorWindow(body, {
    hardware: { cores: 16, memory: 8 },
    observerFactory: (targetWindow) => passiveObserver(targetWindow),
  });
  try {
    const stage = high.document.querySelector("#stage");
    assert.equal(high.__observers.length, 1);
    assert.deepEqual(high.__observers[0].targets, [stage]);
  } finally {
    high.close();
  }
});

test("motion menu toggle opens once, reports state, and closes on Escape", () => {
  const window = createDirectorWindow(
    [
      '<button data-md-menu-toggle aria-expanded="false">Sections</button>',
      '<nav data-md-menu><a href="/docs/">Docs</a><a href="/about/">About</a></nav>',
    ].join(""),
    { hardware: { cores: 12, memory: 8 } },
  );
  try {
    const toggle = window.document.querySelector("[data-md-menu-toggle]");
    const menu = window.document.querySelector("[data-md-menu]");
    const root = window.document.documentElement;

    assert.equal(toggle.getAttribute("aria-expanded"), "false");
    assert.equal(menu.getAttribute("data-md-open"), "false");
    assert.equal(root.classList.contains("menu-open"), false);

    // One click must open the menu: a duplicated handler would flip it twice
    // and leave the page looking broken.
    toggle.click();
    assert.equal(toggle.getAttribute("aria-expanded"), "true");
    assert.equal(menu.getAttribute("data-md-open"), "true");
    assert.equal(root.classList.contains("menu-open"), true);

    toggle.click();
    assert.equal(toggle.getAttribute("aria-expanded"), "false");
    assert.equal(menu.getAttribute("data-md-open"), "false");
    assert.equal(root.classList.contains("menu-open"), false);

    toggle.click();
    const escape = new window.KeyboardEvent("keydown", { key: "Escape" });
    window.document.dispatchEvent(escape);
    assert.equal(toggle.getAttribute("aria-expanded"), "false");

    // Every menu entry announces the box that travels between pages, and each
    // name is unique.
    const names = Array.from(menu.querySelectorAll("a[href]")).map((link) =>
      link.getAttribute("data-md-shared-name"),
    );
    assert.deepEqual(names, ["menu-docs", "menu-about"]);
  } finally {
    window.close();
  }
});

test("motion chapter rail marks the section the reader is inside", () => {
  const window = createDirectorWindow(
    [
      '<ol data-md-chapters>',
      '  <li><a href="#one">One</a></li>',
      '  <li><a href="#two">Two</a></li>',
      "</ol>",
      '<h2 id="one">One</h2><h2 id="two">Two</h2>',
    ].join(""),
    { hardware: { cores: 12, memory: 8 } },
  );
  try {
    const links = window.document.querySelectorAll("[data-md-chapters] a");
    // happy-dom reports every rect at 0, so the first heading is the active
    // one; what matters is that exactly one entry is marked.
    const marked = Array.from(links).filter(
      (link) => link.getAttribute("aria-current") === "true",
    );
    assert.equal(marked.length, 1);
  } finally {
    window.close();
  }
});

test("motion transitions fall back to the veil without startViewTransition", () => {
  const window = createDirectorWindow('<a id="go" href="/about/">About</a>', {
    hardware: { cores: 12, memory: 8 },
  });
  try {
    assert.equal(window.document.startViewTransition, undefined);
    const handler = window.__clickHandlers[0];
    assert.ok(handler, "expected a click handler");

    const anchor = window.document.querySelector("#go");
    const event = {
      target: anchor,
      defaultPrevented: false,
      button: 0,
      metaKey: false,
      ctrlKey: false,
      shiftKey: false,
      altKey: false,
      preventDefault() {
        this.defaultPrevented = true;
      },
    };
    handler(event);

    assert.equal(event.defaultPrevented, true);
    assert.equal(
      window.document.documentElement.classList.contains("is-leaving"),
      true,
    );
    // Veil first, then the 4s safety sweep that must always reset the state.
    assert.deepEqual(
      window.__timers.map((timer) => timer.delay),
      [640, 4000],
    );
  } finally {
    window.close();
  }
});

test("motion transitions use startViewTransition when the browser has it", () => {
  const window = createDirectorWindow(
    '<a id="go" href="/about/" data-md-shared-name="menu-go">About</a>',
    { hardware: { cores: 12, memory: 8 }, startViewTransition: true },
  );
  try {
    const handler = window.__clickHandlers[0];
    const anchor = window.document.querySelector("#go");
    const event = {
      target: anchor,
      defaultPrevented: false,
      button: 0,
      metaKey: false,
      ctrlKey: false,
      shiftKey: false,
      altKey: false,
      preventDefault() {
        this.defaultPrevented = true;
      },
    };
    handler(event);

    assert.equal(
      window.__viewTransitions,
      1,
      "startViewTransition must be used when present",
    );
    assert.equal(anchor.style.viewTransitionName, "menu-go");
    assert.equal(
      window.document.documentElement.classList.contains("is-leaving"),
      true,
    );
    assert.deepEqual(
      window.__timers.map((timer) => timer.delay),
      [4000],
      "no veil timer when the view transition runs",
    );
    window.__finishTransition();
  } finally {
    window.close();
  }
});

test("motion director stylesheet gates particles on reduced motion and tiers", () => {
  assert.match(directorCss, /prefers-reduced-motion: reduce/);
  assert.match(
    directorCss,
    /html\[data-md-tier="minimal"\] \[data-md-particles\],\s*html\[data-md-tier="low"\] \[data-md-particles\]/,
  );
  assert.match(directorCss, /::view-transition-group\(md-shared\)/);
  assert.match(directorCss, /data-md-parallax/);
});
