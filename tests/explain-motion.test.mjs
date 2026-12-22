import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Window } from "happy-dom";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const runtimeSource = fs.readFileSync(
  path.join(root, "src", "runtime", "kinex.js"),
  "utf8",
);

const CAUSE_BODY = `
  <figure id="fig" data-kx="cause" data-kx-from="a" data-kx-to="b" data-kx-duration="100">
    <div id="a" class="kx-node">Hot key expires</div>
    <div id="b" class="kx-node">100,000 misses</div>
  </figure>`;

const FLOW_BODY = `
  <figure id="fig" data-kx="flow" data-kx-from="r" data-kx-via="c,app" data-kx-to="db" data-kx-duration="100">
    <div id="r" class="kx-node">Request</div>
    <div id="c" class="kx-node">Cache</div>
    <div id="app" class="kx-node">App</div>
    <div id="db" class="kx-node">Database</div>
  </figure>`;

const AGGREGATE_BODY = `
  <figure id="fig" data-kx="aggregate" data-kx-inputs="i1,i2,i3" data-kx-target="db" data-kx-duration="100">
    <div id="i1" class="kx-node">Request 1</div>
    <div id="i2" class="kx-node">Request 2</div>
    <div id="i3" class="kx-node">Request 3</div>
    <div id="db" class="kx-node">Database</div>
  </figure>`;

function makeRect(left, top, width, height) {
  return {
    x: left,
    y: top,
    left,
    top,
    width,
    height,
    right: left + width,
    bottom: top + height,
    toJSON() {
      return this;
    },
  };
}

function mockRect(window, selector, rect) {
  const element = window.document.querySelector(selector);
  assert.ok(element, `missing element ${selector}`);
  element.getBoundingClientRect = () => rect;
}

function mockMotionGeometry(window) {
  const rects = {
    "#fig": makeRect(0, 0, 620, 220),
    "#a": makeRect(24, 60, 110, 70),
    "#b": makeRect(430, 60, 110, 70),
    "#r": makeRect(24, 60, 110, 70),
    "#c": makeRect(170, 60, 110, 70),
    "#app": makeRect(320, 60, 110, 70),
    "#db": makeRect(460, 110, 110, 70),
    "#i1": makeRect(24, 30, 150, 42),
    "#i2": makeRect(24, 90, 150, 42),
    "#i3": makeRect(24, 150, 150, 42),
  };
  for (const [selector, rect] of Object.entries(rects)) {
    const element = window.document.querySelector(selector);
    if (element) element.getBoundingClientRect = () => rect;
  }
}

function createWindow(body, options = {}) {
  const window = new Window({
    url: "https://example.test/posts/test/",
    settings: {
      disableJavaScriptFileLoading: true,
      disableCSSFileLoading: true,
      enableFileSystemHttpRequests: false,
    },
  });
  window.document.body.innerHTML = body;

  const matches = !!options.reducedMotion;
  window.matchMedia = (query) => ({
    matches: query.includes("prefers-reduced-motion") ? matches : false,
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

  if (options.observer === "none") {
    window.IntersectionObserver = undefined;
  } else if (options.observer === "manual") {
    window.__observers = [];
    window.IntersectionObserver = class {
      constructor(callback) {
        this.callback = callback;
        this.targets = [];
        this.unobserved = [];
        window.__observers.push(this);
      }
      observe(target) {
        this.targets.push(target);
      }
      unobserve(target) {
        this.targets = this.targets.filter((item) => item !== target);
        this.unobserved.push(target);
      }
      disconnect() {
        this.targets = [];
      }
      takeRecords() {
        return [];
      }
    };
  } else if (options.observer === "throw") {
    window.IntersectionObserver = class {
      constructor() {
        throw new Error("observer unavailable");
      }
    };
  }

  if (options.animate === false) {
    if (window.Element) window.Element.prototype.animate = undefined;
    if (window.SVGElement) window.SVGElement.prototype.animate = undefined;
  }

  return window;
}

function boot(window) {
  window.eval(runtimeSource);
  return window.document.querySelector("#fig") || window.document.querySelector("figure");
}

async function waitForState(figure, state, timeout = 2000) {
  const started = Date.now();
  while (figure.getAttribute("data-kx-state") !== state) {
    if (Date.now() - started > timeout) {
      throw new Error(
        `timed out waiting for data-kx-state="${state}" (current "${figure.getAttribute(
          "data-kx-state",
        )}")`,
      );
    }
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
}

test("runtime exposes the public API", () => {
  const window = createWindow(CAUSE_BODY, { observer: "none" });
  try {
    mockMotionGeometry(window);
    boot(window);
    const api = window.KinexMotion;
    assert.ok(api);
    assert.equal(typeof api.inspect, "function");
    assert.equal(typeof api.play, "function");
    assert.equal(typeof api.replay, "function");
    assert.equal(typeof api.init, "function");
    assert.deepEqual([...api.primitives], ["cause", "flow", "aggregate"]);
    assert.equal(api.replay, api.play);
    assert.equal(api.defaultDuration, 1100);
  } finally {
    window.close();
  }
});

test("cause auto-plays, completes, and can be replayed via the API with a single overlay", async () => {
  const window = createWindow(CAUSE_BODY, { observer: "none" });
  try {
    mockMotionGeometry(window);
    const figure = boot(window);
    assert.ok(figure);

    const info = window.KinexMotion.inspect(figure);
    assert.equal(info.ok, true);
    assert.equal(info.primitive, "cause");
    assert.equal(info.from.id, "a");
    assert.equal(info.to.id, "b");

    assert.equal(figure.getAttribute("data-kx-state"), "playing");
    assert.equal(figure.getAttribute("data-kx-runs"), "1");
    assert.equal(figure.querySelectorAll(".kx-stage").length, 1);
    assert.equal(figure.querySelectorAll(".kx-stage .kx-track").length, 1);
    assert.equal(figure.querySelectorAll(".kx-stage .kx-spark").length, 15);
    assert.equal(figure.querySelectorAll(".kx-stage .kx-ring").length, 1);

    assert.equal(figure.querySelectorAll("[data-kx-replay]").length, 0);

    await waitForState(figure, "done");

    // init() is idempotent: no replay control and no restart of a finished run.
    window.KinexMotion.init(window.document);
    window.KinexMotion.init(window.document);
    assert.equal(figure.querySelectorAll("[data-kx-replay]").length, 0);
    assert.equal(figure.getAttribute("data-kx-runs"), "1");
    assert.equal(figure.getAttribute("data-kx-state"), "done");

    assert.equal(window.KinexMotion.play(figure), true);
    assert.equal(figure.getAttribute("data-kx-state"), "playing");
    assert.equal(figure.getAttribute("data-kx-runs"), "2");
    assert.equal(figure.querySelectorAll(".kx-stage").length, 1);
    await waitForState(figure, "done");
    assert.equal(figure.querySelectorAll(".kx-stage").length, 1);
  } finally {
    window.close();
  }
});

test("Chinese pages get no replay button", async () => {
  const window = createWindow(CAUSE_BODY, { observer: "none" });
  try {
    window.document.documentElement.lang = "zh-Hans";
    mockMotionGeometry(window);
    const figure = boot(window);
    assert.equal(figure.querySelectorAll("button").length, 0);
    assert.equal(figure.querySelectorAll("[data-kx-replay]").length, 0);
  } finally {
    window.close();
  }
});

test("flow auto-plays and draws the route", async () => {
  const window = createWindow(FLOW_BODY, { observer: "none" });
  try {
    mockMotionGeometry(window);
    const figure = boot(window);
    const info = window.KinexMotion.inspect(figure);
    assert.equal(info.ok, true);
    assert.equal(info.primitive, "flow");
    assert.deepEqual(
      [info.from.id, ...info.via.map((entry) => entry.id), info.to.id],
      ["r", "c", "app", "db"],
    );
    assert.equal(figure.getAttribute("data-kx-state"), "playing");
    assert.equal(figure.querySelectorAll(".kx-stage .kx-flow-line").length, 1);
    assert.equal(figure.querySelectorAll(".kx-stage .kx-comet").length, 1);
    await waitForState(figure, "done");
    assert.equal(figure.getAttribute("data-kx-runs"), "1");
  } finally {
    window.close();
  }
});

test("aggregate auto-plays and resolves its inputs and target", async () => {
  const window = createWindow(AGGREGATE_BODY, { observer: "none" });
  try {
    mockMotionGeometry(window);
    const figure = boot(window);
    const info = window.KinexMotion.inspect(figure);
    assert.equal(info.ok, true);
    assert.equal(info.primitive, "aggregate");
    assert.deepEqual(
      Array.from(info.inputs, (entry) => entry.id),
      ["i1", "i2", "i3"],
    );
    assert.equal(info.target.id, "db");
    assert.equal(figure.getAttribute("data-kx-state"), "playing");
    assert.equal(figure.querySelectorAll(".kx-stage .kx-track").length, 3);
    assert.equal(figure.querySelectorAll(".kx-stage .kx-spark").length, 12);
    assert.equal(figure.querySelectorAll(".kx-stage .kx-ring").length, 1);
    await waitForState(figure, "done");
  } finally {
    window.close();
  }
});

test("waits for intersection, plays once, and stops observing", async () => {
  const window = createWindow(CAUSE_BODY, { observer: "manual" });
  try {
    mockMotionGeometry(window);
    const figure = boot(window);
    assert.equal(figure.getAttribute("data-kx-state"), "idle");
    assert.equal(figure.getAttribute("data-kx-runs"), "0");
    assert.equal(figure.querySelectorAll(".kx-stage").length, 0);
    assert.equal(figure.querySelectorAll("[data-kx-replay]").length, 0);

    const observer = window.__observers[0];
    assert.ok(observer);
    assert.deepEqual(observer.targets, [figure]);

    observer.callback([{ isIntersecting: false, target: figure }]);
    assert.equal(figure.getAttribute("data-kx-state"), "idle");
    assert.equal(figure.getAttribute("data-kx-runs"), "0");

    observer.callback([{ isIntersecting: true, target: figure }]);
    assert.equal(figure.getAttribute("data-kx-state"), "playing");
    assert.equal(figure.getAttribute("data-kx-runs"), "1");
    assert.deepEqual(observer.unobserved, [figure]);
    assert.deepEqual(observer.targets, []);
    await waitForState(figure, "done");

    // A late observer entry must not restart the run.
    observer.callback([{ isIntersecting: true, target: figure }]);
    assert.equal(figure.getAttribute("data-kx-runs"), "1");
  } finally {
    window.close();
  }
});

test("falls back to immediate playback when IntersectionObserver throws", () => {
  const window = createWindow(CAUSE_BODY, { observer: "throw" });
  try {
    mockMotionGeometry(window);
    const figure = boot(window);
    assert.equal(figure.getAttribute("data-kx-state"), "playing");
    assert.equal(figure.getAttribute("data-kx-runs"), "1");
  } finally {
    window.close();
  }
});

test("reduced motion renders a static overlay and stays done on replay", () => {
  const window = createWindow(CAUSE_BODY, {
    observer: "none",
    reducedMotion: true,
  });
  try {
    mockMotionGeometry(window);
    const figure = boot(window);
    assert.equal(figure.getAttribute("data-kx-state"), "done");
    assert.equal(figure.getAttribute("data-kx-runs"), "1");
    assert.equal(figure.querySelectorAll(".kx-stage").length, 1);
    assert.equal(figure.querySelectorAll(".kx-stage .kx-track").length, 1);
    assert.equal(figure.querySelectorAll(".kx-stage .kx-spark").length, 0);
    assert.equal(figure.querySelectorAll(".kx-stage .kx-ring").length, 0);

    window.KinexMotion.play(figure);
    assert.equal(figure.getAttribute("data-kx-state"), "done");
    assert.equal(figure.getAttribute("data-kx-runs"), "2");
    assert.equal(figure.querySelectorAll(".kx-stage").length, 1);
  } finally {
    window.close();
  }
});

test("zero geometry completes without creating an overlay or throwing", () => {
  const window = createWindow(CAUSE_BODY, { observer: "none" });
  try {
    // No geometry mocked: happy-dom returns zero rects.
    const figure = boot(window);
    assert.equal(figure.getAttribute("data-kx-state"), "done");
    assert.equal(figure.getAttribute("data-kx-runs"), "1");
    assert.equal(figure.querySelectorAll(".kx-stage").length, 0);
  } finally {
    window.close();
  }
});

test("missing animation API falls back to a static completed overlay", () => {
  const window = createWindow(AGGREGATE_BODY, {
    observer: "none",
    animate: false,
  });
  try {
    mockMotionGeometry(window);
    const figure = boot(window);
    assert.equal(figure.getAttribute("data-kx-state"), "done");
    assert.equal(figure.getAttribute("data-kx-runs"), "1");
    assert.equal(figure.querySelectorAll(".kx-stage").length, 1);
    assert.equal(figure.querySelectorAll(".kx-stage .kx-track").length, 3);
    assert.equal(figure.querySelectorAll(".kx-stage .kx-spark").length, 0);
    assert.equal(figure.querySelectorAll(".kx-stage .kx-ring").length, 0);
  } finally {
    window.close();
  }
});

const invalidCases = [
  {
    name: "unknown primitive",
    body: `<figure data-kx="spiral" data-kx-from="a" data-kx-to="b"><div id="a"></div><div id="b"></div></figure>`,
    expected: /must be "cause", "flow", or "aggregate"/,
  },
  {
    name: "missing required attribute",
    body: `<figure data-kx="cause" data-kx-from="a"><div id="a"></div><div id="b"></div></figure>`,
    expected: /data-kx-to is required for the cause primitive/,
  },
  {
    name: "missing referenced element",
    body: `<figure data-kx="cause" data-kx-from="nope" data-kx-to="b"><div id="a"></div><div id="b"></div></figure>`,
    expected: /no element with that id exists inside the figure/,
  },
  {
    name: "same source and target",
    body: `<figure data-kx="cause" data-kx-from="a" data-kx-to="a"><div id="a"></div></figure>`,
    expected: /must reference different elements/,
  },
  {
    name: "attribute in the wrong primitive",
    body: `<figure data-kx="cause" data-kx-from="a" data-kx-to="b" data-kx-inputs="a,b"><div id="a"></div><div id="b"></div></figure>`,
    expected: /data-kx-inputs is not valid for the cause primitive/,
  },
  {
    name: "aggregate with fewer than two inputs",
    body: `<figure data-kx="aggregate" data-kx-inputs="i1" data-kx-target="db"><div id="i1"></div><div id="db"></div></figure>`,
    expected: /data-kx-inputs must reference at least two elements/,
  },
  {
    name: "aggregate target listed as an input",
    body: `<figure data-kx="aggregate" data-kx-inputs="i1,i2,db" data-kx-target="db"><div id="i1"></div><div id="i2"></div><div id="db"></div></figure>`,
    expected: /must reference elements other than data-kx-target/,
  },
  {
    name: "empty flow via",
    body: `<figure data-kx="flow" data-kx-from="a" data-kx-to="b" data-kx-via=" "><div id="a"></div><div id="b"></div></figure>`,
    expected: /data-kx-via must not be empty when present/,
  },
  {
    name: "flow via repeats from",
    body: `<figure data-kx="flow" data-kx-from="a" data-kx-via="a,c" data-kx-to="b"><div id="a"></div><div id="b"></div><div id="c"></div></figure>`,
    expected: /data-kx-via must reference elements other than from\/to/,
  },
  {
    name: "duplicate id inside a figure",
    body: `<figure data-kx="cause" data-kx-from="a" data-kx-to="b"><div id="a"></div><div id="a"></div><div id="b"></div></figure>`,
    expected: /Duplicate id "a"/,
  },
  {
    name: "duplicate entry in a list",
    body: `<figure data-kx="flow" data-kx-from="a" data-kx-via="c,c" data-kx-to="b"><div id="a"></div><div id="b"></div><div id="c"></div></figure>`,
    expected: /data-kx-via lists "c" more than once/,
  },
  {
    name: "nested containers",
    body: `<figure data-kx="cause" data-kx-from="a" data-kx-to="b"><div id="a"></div><div id="b"></div><figure data-kx="cause" data-kx-from="c" data-kx-to="d"><div id="c"></div><div id="d"></div></figure></figure>`,
    expected: /Nested \[data-kx\] containers are not supported/,
  },
  {
    name: "reference into a nested container",
    body: `<figure data-kx="cause" data-kx-from="a" data-kx-to="inner"><div id="a"></div><figure data-kx="cause" data-kx-from="c" data-kx-to="inner"><div id="c"></div><div id="inner"></div></figure></figure>`,
    expected: /no element with that id exists inside the figure/,
  },
  {
    name: "duration outside the supported range",
    body: `<figure data-kx="cause" data-kx-from="a" data-kx-to="b" data-kx-duration="50"><div id="a"></div><div id="b"></div></figure>`,
    expected: /data-kx-duration must be a number between 100 and 10000 milliseconds/,
  },
  {
    name: "unknown data-kx attribute",
    body: `<figure data-kx="cause" data-kx-from="a" data-kx-to="b" data-kx-frm="a"><div id="a"></div><div id="b"></div></figure>`,
    expected: /Unknown attribute "data-kx-frm"/,
  },
];

for (const testCase of invalidCases) {
  test(`marks invalid markup: ${testCase.name}`, () => {
    const window = createWindow(testCase.body, { observer: "none" });
    try {
      const figure = boot(window);
      assert.equal(figure.getAttribute("data-kx-state"), "invalid");
      assert.ok(figure.getAttribute("data-kx-invalid"));
      const info = window.KinexMotion.inspect(figure);
      assert.match(info.errors.join(" | "), testCase.expected);
      assert.equal(figure.querySelectorAll(".kx-stage").length, 0);
      assert.equal(figure.querySelectorAll("[data-kx-replay]").length, 0);
      assert.equal(info.ok, false);
      assert.equal(window.KinexMotion.play(figure), false);
      assert.equal(figure.getAttribute("data-kx-state"), "invalid");
    } finally {
      window.close();
    }
  });
}
