import { parse } from "node-html-parser";

const PRIMITIVES = ["cause", "flow", "aggregate"];
const REF_ATTRS = {
  cause: ["data-kx-from", "data-kx-to"],
  flow: ["data-kx-from", "data-kx-to", "data-kx-via"],
  aggregate: ["data-kx-inputs", "data-kx-target"],
};
const ALL_REF_ATTRS = [
  "data-kx-from",
  "data-kx-to",
  "data-kx-via",
  "data-kx-inputs",
  "data-kx-target",
];
const CONTROL_ATTRS = [
  "data-kx-duration",
  "data-kx-state",
  "data-kx-runs",
  "data-kx-invalid",
];
const MIN_DURATION = 100;
const MAX_DURATION = 10000;

// Matches a real tag carrying `data-kx`, not escaped code examples in prose.
const PAGE_USES_MOTION = /<[a-z][^>]*\sdata-kx(?=[\s=>/])/i;

function ownerContainer(node) {
  let current = node.parentNode;
  while (current) {
    if (
      typeof current.getAttribute === "function" &&
      current.getAttribute("data-kx") !== undefined
    ) {
      return current;
    }
    current = current.parentNode;
  }
  return null;
}

function splitList(raw) {
  return String(raw)
    .split(/[\s,]+/)
    .filter((part) => part.length > 0);
}

function readAttribute(element, name) {
  const value = element.getAttribute(name);
  return value === undefined || value === null ? "" : String(value).trim();
}

function hasAttribute(element, name) {
  return element.getAttribute(name) !== undefined;
}

/**
 * Validate every explanatory-motion container in a rendered page.
 * Returns human-readable error strings; an empty list means valid.
 */
export function validateMotionHtml(html) {
  if (typeof html !== "string" || !PAGE_USES_MOTION.test(html)) return [];
  const root = parse(html);
  const containers = root.querySelectorAll("[data-kx]");
  const errors = [];

  for (const container of containers) {
    const primitive = readAttribute(container, "data-kx");
    if (PRIMITIVES.indexOf(primitive) === -1) {
      errors.push(
        `<figure data-kx>: data-kx must be "cause", "flow", or "aggregate" (found "${primitive}").`,
      );
      continue;
    }

    const allowed = REF_ATTRS[primitive];
    const attrNames = Object.keys(container.attributes || {}).map((name) =>
      name.toLowerCase(),
    );
    const messages = [];

    if (container.querySelector("[data-kx]")) {
      messages.push(
        "Nested [data-kx] containers are not supported; use one primitive per figure.",
      );
    }

    for (const candidate of ALL_REF_ATTRS) {
      if (allowed.indexOf(candidate) === -1 && hasAttribute(container, candidate)) {
        messages.push(`${candidate} is not valid for the ${primitive} primitive.`);
      }
    }
    for (const name of attrNames) {
      if (name === "data-kx" || !name.startsWith("data-kx-")) continue;
      if (CONTROL_ATTRS.indexOf(name) !== -1) continue;
      if (ALL_REF_ATTRS.indexOf(name) !== -1) continue;
      messages.push(`Unknown attribute "${name}" on the figure.`);
    }
    if (hasAttribute(container, "data-kx-duration")) {
      const raw = readAttribute(container, "data-kx-duration");
      const value = Number(raw);
      if (
        !raw ||
        !Number.isFinite(value) ||
        value < MIN_DURATION ||
        value > MAX_DURATION
      ) {
        messages.push(
          `data-kx-duration must be a number between ${MIN_DURATION} and ${MAX_DURATION} milliseconds.`,
        );
      }
    }

    // Index ids scoped to this container, ignoring nested motion containers.
    const idIndex = new Map();
    const duplicates = new Set();
    for (const node of container.querySelectorAll("[id]")) {
      if (node === container) continue;
      if (ownerContainer(node) !== container) continue;
      const id = node.getAttribute("id");
      if (!id) continue;
      if (idIndex.has(id)) duplicates.add(id);
      else idIndex.set(id, node);
    }

    const noteDuplicates = (id) => {
      if (duplicates.has(id)) {
        messages.push(`Duplicate id "${id}" inside the figure; ids must be unique.`);
      }
    };

    const readSingle = (attrName) => {
      if (!hasAttribute(container, attrName) || !readAttribute(container, attrName)) {
        messages.push(
          `${attrName} is required for the ${primitive} primitive.`,
        );
        return null;
      }
      const ids = splitList(readAttribute(container, attrName));
      if (ids.length !== 1) {
        messages.push(`${attrName} must reference a single element id.`);
        return null;
      }
      const id = ids[0];
      noteDuplicates(id);
      if (!idIndex.has(id)) {
        messages.push(
          `${attrName} refers to "${id}", but no element with that id exists inside the figure.`,
        );
        return null;
      }
      return id;
    };

    const readList = (attrName) => {
      const ids = splitList(readAttribute(container, attrName));
      const seen = new Set();
      const result = [];
      for (const id of ids) {
        if (seen.has(id)) {
          messages.push(`${attrName} lists "${id}" more than once.`);
          continue;
        }
        seen.add(id);
        noteDuplicates(id);
        if (!idIndex.has(id)) {
          messages.push(
            `${attrName} refers to "${id}", but no element with that id exists inside the figure.`,
          );
        }
        result.push(id);
      }
      return result;
    };

    if (primitive === "cause") {
      const from = readSingle("data-kx-from");
      const to = readSingle("data-kx-to");
      if (from && to && from === to) {
        messages.push(
          "data-kx-from and data-kx-to must reference different elements.",
        );
      }
    } else if (primitive === "flow") {
      const from = readSingle("data-kx-from");
      const to = readSingle("data-kx-to");
      let via = [];
      if (hasAttribute(container, "data-kx-via")) {
        if (!readAttribute(container, "data-kx-via")) {
          messages.push("data-kx-via must not be empty when present.");
        } else {
          via = readList("data-kx-via");
        }
      }
      if (from && to && from === to) {
        messages.push(
          "data-kx-from and data-kx-to must reference different elements.",
        );
      }
      const flowIds = new Set();
      if (from) flowIds.add(from);
      if (to) flowIds.add(to);
      for (const id of via) {
        if (flowIds.has(id)) {
          messages.push(
            `data-kx-via must reference elements other than from/to; found duplicate "${id}".`,
          );
        }
        flowIds.add(id);
      }
    } else {
      let inputs = [];
      if (
        !hasAttribute(container, "data-kx-inputs") ||
        !readAttribute(container, "data-kx-inputs")
      ) {
        messages.push(
          "data-kx-inputs is required for the aggregate primitive (at least two element ids).",
        );
      } else {
        inputs = readList("data-kx-inputs");
        if (inputs.length < 2) {
          messages.push("data-kx-inputs must reference at least two elements.");
        }
      }
      const target = readSingle("data-kx-target");
      if (target && inputs.indexOf(target) !== -1) {
        messages.push(
          `data-kx-inputs must reference elements other than data-kx-target; found "${target}".`,
        );
      }
    }

    for (const message of messages) {
      errors.push(`<figure data-kx="${primitive}">: ${message}`);
    }
  }

  return errors;
}

export default {
  id: "check-explain-motion",
  name: "Explanatory motion validator",
  contract: "check",
  apply(ctx) {
    ctx.provide("check", {
      name: "explain-motion",
      validate({ kernel, pages }) {
        const findings = [];
        const motionEnabled = kernel.hasContract("explain-motion");
        for (const page of pages) {
          const html = page.html || "";
          if (!PAGE_USES_MOTION.test(html)) continue;
          if (!motionEnabled) {
            findings.push({
              pluginId: "check-explain-motion",
              page: page.outPath,
              selector: "[data-kx]",
              message:
                'Page uses explanatory motion markup (data-kx), but the "explain-motion" plugin is disabled. Enable it or remove the markup.',
            });
          }
          for (const message of validateMotionHtml(html)) {
            findings.push({
              pluginId: "check-explain-motion",
              page: page.outPath,
              selector: "[data-kx]",
              message,
            });
          }
        }
        return findings;
      },
    });
  },
};
