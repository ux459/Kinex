/*!
 * Kinex explanatory motion runtime
 * Standalone, zero-dependency browser script for the `explain-motion` plugin.
 * Markup contract and behaviour: docs/EXPLAIN-MOTION.md.
 */
(function () {
  "use strict";

  if (typeof window === "undefined" || typeof document === "undefined") return;

  var SVG_NS = "http://www.w3.org/2000/svg";
  var PRIMITIVES = ["cause", "flow", "aggregate"];
  var REF_ATTRS = {
    cause: ["data-kx-from", "data-kx-to"],
    flow: ["data-kx-from", "data-kx-to", "data-kx-via"],
    aggregate: ["data-kx-inputs", "data-kx-target"],
  };
  var ALL_REF_ATTRS = [
    "data-kx-from",
    "data-kx-to",
    "data-kx-via",
    "data-kx-inputs",
    "data-kx-target",
  ];
  var CONTROL_ATTRS = [
    "data-kx-duration",
    "data-kx-state",
    "data-kx-runs",
    "data-kx-invalid",
  ];
  var DEFAULT_DURATION = 1100;
  var MIN_DURATION = 100;
  var MAX_DURATION = 10000;

  // The whole point of the explanation layer is that the mechanism is visible.
  // A linear or gently-eased move reads as "nothing happened", so the primitives
  // share one overshooting curve: it settles with a small recoil, which is what
  // makes a node look like it was *placed* rather than merely faded in.
  var EASE_OVERSHOOT = "cubic-bezier(0.34, 1.56, 0.64, 1)";
  var EASE_ENTER = "cubic-bezier(0.16, 1.12, 0.32, 1)";
  var bound = typeof WeakSet === "function" ? new WeakSet() : null;
  var pendingObservation =
    typeof WeakSet === "function" ? new WeakSet() : null;
  var runs = typeof WeakMap === "function" ? new WeakMap() : null;
  var observerCache = { created: false, instance: null };

  function windowOrNull() {
    return typeof window === "undefined" ? null : window;
  }

  function trimAttr(element, name) {
    var value = element.getAttribute(name);
    return value === null || value === undefined ? "" : String(value).trim();
  }

  function hasAttr(element, name) {
    if (typeof element.hasAttribute === "function") return element.hasAttribute(name);
    var value = element.getAttribute(name);
    return value !== null && value !== undefined;
  }

  function splitList(raw) {
    var parts = String(raw).split(/[\s,]+/);
    var list = [];
    for (var index = 0; index < parts.length; index += 1) {
      if (parts[index]) list.push(parts[index]);
    }
    return list;
  }

  function numeric(value) {
    return Math.round(value * 100) / 100;
  }

  function distance(a, b) {
    var dx = b.x - a.x;
    var dy = b.y - a.y;
    return Math.sqrt(dx * dx + dy * dy);
  }

  function ownerContainer(node) {
    var current = node.parentNode;
    while (current) {
      if (current.getAttribute && hasAttr(current, "data-kx")) return current;
      current = current.parentNode;
    }
    return null;
  }

  function scopedIdIndex(container) {
    var index = Object.create(null);
    var duplicates = Object.create(null);
    var nodes = container.querySelectorAll("[id]");
    for (var i = 0; i < nodes.length; i += 1) {
      var node = nodes[i];
      if (node === container) continue;
      if (ownerContainer(node) !== container) continue;
      var id = node.getAttribute("id");
      if (id === null || id === undefined || id === "") continue;
      if (index[id]) duplicates[id] = true;
      else index[id] = node;
    }
    return { index: index, duplicates: duplicates };
  }

  /**
   * Validate one explanatory-motion container and resolve its references.
   * Never throws on malformed markup; errors are returned in `errors`.
   */
  function inspect(container) {
    var primitive = trimAttr(container, "data-kx");
    var errors = [];
    var spec = {
      ok: false,
      primitive: primitive,
      errors: errors,
      from: null,
      to: null,
      via: [],
      inputs: [],
      target: null,
    };

    if (PRIMITIVES.indexOf(primitive) === -1) {
      errors.push(
        'data-kx must be "cause", "flow", or "aggregate" (found "' +
          primitive +
          '").',
      );
      return spec;
    }

    if (container.querySelector("[data-kx]")) {
      errors.push(
        "Nested [data-kx] containers are not supported; use one primitive per figure.",
      );
    }

    var allowed = REF_ATTRS[primitive];
    var attrIndex;
    for (attrIndex = 0; attrIndex < ALL_REF_ATTRS.length; attrIndex += 1) {
      var candidate = ALL_REF_ATTRS[attrIndex];
      if (allowed.indexOf(candidate) === -1 && hasAttr(container, candidate)) {
        errors.push(candidate + " is not valid for the " + primitive + " primitive.");
      }
    }

    if (hasAttr(container, "data-kx-duration")) {
      var durationRaw = trimAttr(container, "data-kx-duration");
      var durationValue = Number(durationRaw);
      if (
        !durationRaw ||
        !isFinite(durationValue) ||
        durationValue < MIN_DURATION ||
        durationValue > MAX_DURATION
      ) {
        errors.push(
          "data-kx-duration must be a number between " +
            MIN_DURATION +
            " and " +
            MAX_DURATION +
            " milliseconds.",
        );
      }
    }

    var names =
      typeof container.getAttributeNames === "function"
        ? container.getAttributeNames()
        : [];
    for (var nameIndex = 0; nameIndex < names.length; nameIndex += 1) {
      var attrName = String(names[nameIndex]).toLowerCase();
      if (attrName === "data-kx" || attrName.indexOf("data-kx-") !== 0) continue;
      if (CONTROL_ATTRS.indexOf(attrName) !== -1) continue;
      if (ALL_REF_ATTRS.indexOf(attrName) !== -1) continue;
      errors.push('Unknown attribute "' + attrName + '" on the figure.');
    }

    var scoped = scopedIdIndex(container);

    function noteDuplicates(id) {
      if (scoped.duplicates[id]) {
        errors.push('Duplicate id "' + id + '" inside the figure; ids must be unique.');
      }
    }

    function readSingle(attrName) {
      if (!hasAttr(container, attrName) || !trimAttr(container, attrName)) {
        errors.push(attrName + " is required for the " + primitive + " primitive.");
        return null;
      }
      var ids = splitList(trimAttr(container, attrName));
      if (ids.length !== 1) {
        errors.push(attrName + " must reference a single element id.");
        return null;
      }
      var id = ids[0];
      noteDuplicates(id);
      if (!scoped.index[id]) {
        errors.push(
          attrName +
            ' refers to "' +
            id +
            '", but no element with that id exists inside the figure.',
        );
        return null;
      }
      return { id: id, node: scoped.index[id] };
    }

    function readList(attrName) {
      var raw = trimAttr(container, attrName);
      var ids = splitList(raw);
      var seen = Object.create(null);
      var result = [];
      for (var i = 0; i < ids.length; i += 1) {
        var id = ids[i];
        if (seen[id]) {
          errors.push(attrName + ' lists "' + id + '" more than once.');
          continue;
        }
        seen[id] = true;
        noteDuplicates(id);
        if (!scoped.index[id]) {
          errors.push(
            attrName +
              ' refers to "' +
              id +
              '", but no element with that id exists inside the figure.',
          );
          result.push({ id: id, node: null });
          continue;
        }
        result.push({ id: id, node: scoped.index[id] });
      }
      return result;
    }

    if (primitive === "cause") {
      var causeFrom = readSingle("data-kx-from");
      var causeTo = readSingle("data-kx-to");
      spec.from = causeFrom;
      spec.to = causeTo;
      if (causeFrom && causeTo && causeFrom.id === causeTo.id) {
        errors.push("data-kx-from and data-kx-to must reference different elements.");
      }
    } else if (primitive === "flow") {
      var flowFrom = readSingle("data-kx-from");
      var flowTo = readSingle("data-kx-to");
      spec.from = flowFrom;
      spec.to = flowTo;
      if (hasAttr(container, "data-kx-via")) {
        if (!trimAttr(container, "data-kx-via")) {
          errors.push("data-kx-via must not be empty when present.");
        } else {
          spec.via = readList("data-kx-via");
        }
      }
      if (flowFrom && flowTo && flowFrom.id === flowTo.id) {
        errors.push("data-kx-from and data-kx-to must reference different elements.");
      }
      if (spec.via.length) {
        var flowIds = Object.create(null);
        if (flowFrom) flowIds[flowFrom.id] = true;
        if (flowTo) flowIds[flowTo.id] = true;
        for (var viaIndex = 0; viaIndex < spec.via.length; viaIndex += 1) {
          var viaEntry = spec.via[viaIndex];
          if (flowIds[viaEntry.id]) {
            errors.push(
              'data-kx-via must reference elements other than from/to; found duplicate "' +
                viaEntry.id +
                '".',
            );
          }
          flowIds[viaEntry.id] = true;
        }
      }
    } else {
      if (!hasAttr(container, "data-kx-inputs") || !trimAttr(container, "data-kx-inputs")) {
        errors.push(
          "data-kx-inputs is required for the aggregate primitive (at least two element ids).",
        );
      } else {
        spec.inputs = readList("data-kx-inputs");
        if (spec.inputs.length < 2) {
          errors.push("data-kx-inputs must reference at least two elements.");
        }
      }
      var aggTarget = readSingle("data-kx-target");
      spec.target = aggTarget;
      if (aggTarget) {
        for (var inputIndex = 0; inputIndex < spec.inputs.length; inputIndex += 1) {
          if (spec.inputs[inputIndex].id === aggTarget.id) {
            errors.push(
              'data-kx-inputs must reference elements other than data-kx-target; found "' +
                aggTarget.id +
                '".',
            );
            break;
          }
        }
      }
    }

    spec.ok = errors.length === 0;
    return spec;
  }

  function readGeometry(container, spec) {
    var origin;
    try {
      origin = container.getBoundingClientRect();
    } catch (error) {
      return null;
    }
    if (
      !origin ||
      !isFinite(origin.width) ||
      !isFinite(origin.height) ||
      !(origin.width > 0) ||
      !(origin.height > 0)
    ) {
      return null;
    }

    function pointOf(entry) {
      if (!entry || !entry.node) return null;
      var rect;
      try {
        rect = entry.node.getBoundingClientRect();
      } catch (error) {
        return null;
      }
      if (
        !rect ||
        !isFinite(rect.width) ||
        !isFinite(rect.height) ||
        !(rect.width > 0) ||
        !(rect.height > 0) ||
        !isFinite(rect.left) ||
        !isFinite(rect.top)
      ) {
        return null;
      }
      return {
        x: rect.left - origin.left + rect.width / 2,
        y: rect.top - origin.top + rect.height / 2,
      };
    }

    var from = pointOf(spec.from);
    var to = pointOf(spec.to);
    var via = [];
    var inputs = [];
    var i;

    if (spec.primitive === "cause") {
      if (!from || !to) return null;
    } else if (spec.primitive === "flow") {
      if (!from || !to) return null;
      for (i = 0; i < spec.via.length; i += 1) {
        var viaPoint = pointOf(spec.via[i]);
        if (!viaPoint) return null;
        via.push(viaPoint);
      }
      var chain = [from].concat(via).concat([to]);
      var total = 0;
      for (i = 1; i < chain.length; i += 1) {
        total += distance(chain[i - 1], chain[i]);
      }
      if (total < 1) return null;
    } else if (spec.primitive === "aggregate") {
      var target = pointOf(spec.target);
      if (!target || !spec.inputs.length) return null;
      for (i = 0; i < spec.inputs.length; i += 1) {
        var inputPoint = pointOf(spec.inputs[i]);
        if (!inputPoint) return null;
        inputs.push(inputPoint);
      }
      var maxRay = 0;
      for (i = 0; i < inputs.length; i += 1) {
        maxRay = Math.max(maxRay, distance(inputs[i], target));
      }
      if (maxRay < 1) return null;
      return {
        width: origin.width,
        height: origin.height,
        from: null,
        to: null,
        via: [],
        inputs: inputs,
        target: target,
      };
    }

    return {
      width: origin.width,
      height: origin.height,
      from: from,
      to: to,
      via: via,
      inputs: inputs,
      target: null,
    };
  }

  function svgElement(name, attrs) {
    var element = document.createElementNS(SVG_NS, name);
    if (attrs) {
      for (var key in attrs) {
        if (Object.prototype.hasOwnProperty.call(attrs, key)) {
          element.setAttribute(key, String(attrs[key]));
        }
      }
    }
    return element;
  }

  function animateElement(element, keyframes, options, run) {
    if (!element || typeof element.animate !== "function") return null;
    try {
      var animation = element.animate(keyframes, options);
      if (animation) {
        if (animation.finished && typeof animation.finished.catch === "function") {
          animation.finished.catch(function () {});
        }
        run.animations.push(animation);
      }
      return animation;
    } catch (error) {
      return null;
    }
  }

  function createStage(container, geometry) {
    var svg = svgElement("svg", {
      class: "kx-stage",
      "aria-hidden": "true",
      focusable: "false",
      width: numeric(geometry.width),
      height: numeric(geometry.height),
      viewBox: "0 0 " + numeric(geometry.width) + " " + numeric(geometry.height),
    });
    svg.style.position = "absolute";
    svg.style.left = "0";
    svg.style.top = "0";
    svg.style.width = "100%";
    svg.style.height = "100%";
    svg.style.pointerEvents = "none";
    container.appendChild(svg);
    return svg;
  }

  function clearOverlays(container) {
    var overlays = container.querySelectorAll(".kx-stage");
    for (var i = 0; i < overlays.length; i += 1) {
      var node = overlays[i];
      if (node.parentNode) node.parentNode.removeChild(node);
    }
  }

  function drawStatic(container, spec) {
    var geometry = readGeometry(container, spec);
    if (!geometry) return;
    clearOverlays(container);
    var svg = createStage(container, geometry);
    var i;
    if (spec.primitive === "cause") {
      svg.appendChild(
        svgElement("line", {
          class: "kx-track",
          x1: numeric(geometry.from.x),
          y1: numeric(geometry.from.y),
          x2: numeric(geometry.to.x),
          y2: numeric(geometry.to.y),
        }),
      );
    } else if (spec.primitive === "flow") {
      var points = [geometry.from].concat(geometry.via).concat([geometry.to]);
      var d = "M " + numeric(points[0].x) + " " + numeric(points[0].y);
      for (i = 1; i < points.length; i += 1) {
        d += " L " + numeric(points[i].x) + " " + numeric(points[i].y);
      }
      svg.appendChild(svgElement("path", { class: "kx-flow-line", d: d, fill: "none" }));
    } else if (spec.primitive === "aggregate") {
      for (i = 0; i < geometry.inputs.length; i += 1) {
        svg.appendChild(
          svgElement("line", {
            class: "kx-track",
            x1: numeric(geometry.inputs[i].x),
            y1: numeric(geometry.inputs[i].y),
            x2: numeric(geometry.target.x),
            y2: numeric(geometry.target.y),
          }),
        );
      }
    }
  }

  function drawCause(svg, geometry, run, animated) {
    var from = geometry.from;
    var to = geometry.to;
    var track = svgElement("line", {
      class: "kx-track",
      x1: numeric(from.x),
      y1: numeric(from.y),
      x2: numeric(to.x),
      y2: numeric(to.y),
    });
    svg.appendChild(track);
    if (!animated) return false;

    animateElement(
      track,
      [{ opacity: 0 }, { opacity: 1 }],
      { duration: run.base * 0.26, easing: EASE_ENTER, fill: "both" },
      run,
    );

    var dx = to.x - from.x;
    var dy = to.y - from.y;
    var length = Math.sqrt(dx * dx + dy * dy);
    if (!(length >= 1)) return true;
    var perpX = -dy / length;
    var perpY = dx / length;
    var sparks = 15;
    var i;
    for (i = 0; i < sparks; i += 1) {
      var progress = i / (sparks - 1);
      var jitter = Math.sin((i + 1) * 12.9898) * 11;
      var spark = svgElement("circle", {
        class: "kx-spark",
        cx: numeric(from.x + Math.cos((i + 1) * 1.7) * 4),
        cy: numeric(from.y + Math.sin((i + 1) * 1.7) * 4),
        r: numeric(2.1 + (i % 3) * 0.45),
        opacity: "0",
      });
      svg.appendChild(spark);
      animateElement(
        spark,
        [
          { transform: "translate(0px, 0px)", opacity: 0 },
          {
            offset: 0.22,
            transform:
              "translate(" +
              numeric(dx * 0.22 + perpX * jitter * 0.45) +
              "px, " +
              numeric(dy * 0.22 + perpY * jitter * 0.45) +
              "px)",
            opacity: 0.95,
          },
          {
            offset: 0.6,
            transform:
              "translate(" +
              numeric(dx * 0.6 + perpX * jitter) +
              "px, " +
              numeric(dy * 0.6 + perpY * jitter) +
              "px)",
            opacity: 0.9,
          },
          {
            transform: "translate(" + numeric(dx) + "px, " + numeric(dy) + "px)",
            opacity: 0,
          },
        ],
        {
          duration: run.base * 0.52,
          delay: run.base * 0.08 + progress * run.base * 0.34,
          easing: EASE_OVERSHOOT,
          fill: "both",
        },
        run,
      );
    }

    var ring = svgElement("circle", {
      class: "kx-ring",
      cx: numeric(to.x),
      cy: numeric(to.y),
      r: 7,
      opacity: "0",
    });
    svg.appendChild(ring);
    animateElement(
      ring,
      [
        { transform: "scale(0.6)", opacity: 0 },
        { offset: 0.3, transform: "scale(1.2)", opacity: 0.7 },
        { transform: "scale(3.8)", opacity: 0 },
      ],
      {
        duration: run.base * 0.36,
        delay: run.base * 0.62,
        easing: EASE_OVERSHOOT,
        fill: "both",
      },
      run,
    );
    return true;
  }

  function drawFlow(svg, geometry, run, animated) {
    var points = [geometry.from].concat(geometry.via).concat([geometry.to]);
    var d = "M " + numeric(points[0].x) + " " + numeric(points[0].y);
    for (var i = 1; i < points.length; i += 1) {
      d += " L " + numeric(points[i].x) + " " + numeric(points[i].y);
    }
    var path = svgElement("path", { class: "kx-flow-line", d: d, fill: "none" });
    svg.appendChild(path);
    if (!animated) return false;

    var length = 0;
    try {
      if (typeof path.getTotalLength === "function") {
        var measured = path.getTotalLength();
        if (isFinite(measured) && measured > 0) length = measured;
      }
    } catch (error) {
      length = 0;
    }

    var duration = run.base * 0.85;
    if (length > 0) {
      try {
        path.style.strokeDasharray = String(length);
        path.style.strokeDashoffset = String(length);
      } catch (error) {
        // ignore styling failures
      }
      animateElement(
        path,
        [{ strokeDashoffset: length }, { strokeDashoffset: 0 }],
        { duration: duration, easing: EASE_OVERSHOOT, fill: "both" },
        run,
      );
    }

    var win = windowOrNull();
    var canRaf =
      typeof path.getPointAtLength === "function" &&
      win &&
      typeof win.requestAnimationFrame === "function";
    if (canRaf && length > 0) {
      var comet = svgElement("circle", {
        class: "kx-comet",
        cx: numeric(points[0].x),
        cy: numeric(points[0].y),
        r: 4.5,
        opacity: "0",
      });
      svg.appendChild(comet);
      var startTime = null;
      var step = function (timestamp) {
        if (run.stopped) return;
        if (startTime === null) startTime = timestamp;
        var raw = (timestamp - startTime) / duration;
        var progress = raw >= 1 ? 1 : raw <= 0 ? 0 : raw;
        var eased = 1 - Math.pow(1 - progress, 3);
        var point = null;
        try {
          point = path.getPointAtLength(length * eased);
        } catch (error) {
          point = null;
        }
        if (point) {
          comet.setAttribute("cx", String(numeric(point.x)));
          comet.setAttribute("cy", String(numeric(point.y)));
          comet.setAttribute("opacity", progress >= 1 ? "0" : "1");
        }
        if (progress < 1) {
          run.raf = win.requestAnimationFrame(step);
        } else {
          run.raf = null;
        }
      };
      run.raf = win.requestAnimationFrame(step);
    } else {
      var marker = svgElement("circle", {
        class: "kx-comet",
        cx: numeric(points[points.length - 1].x),
        cy: numeric(points[points.length - 1].y),
        r: 4.5,
        opacity: "0",
      });
      svg.appendChild(marker);
      animateElement(
        marker,
        [{ opacity: 0 }, { opacity: 0.9 }, { opacity: 0.5 }],
        { duration: duration, easing: EASE_ENTER, fill: "both" },
        run,
      );
    }
    return true;
  }

  function drawAggregate(svg, geometry, spec, run, animated) {
    var target = geometry.target;
    var inputs = geometry.inputs;
    var i;
    for (i = 0; i < inputs.length; i += 1) {
      svg.appendChild(
        svgElement("line", {
          class: "kx-track",
          x1: numeric(inputs[i].x),
          y1: numeric(inputs[i].y),
          x2: numeric(target.x),
          y2: numeric(target.y),
        }),
      );
    }
    if (!animated) return false;

    var perInput = 4;
    var duration = run.base * 0.55;
    for (i = 0; i < inputs.length; i += 1) {
      var start = inputs[i];
      var dx = target.x - start.x;
      var dy = target.y - start.y;
      var length = Math.sqrt(dx * dx + dy * dy);
      if (!(length >= 1)) continue;
      var perpX = -dy / length;
      var perpY = dx / length;
      for (var s = 0; s < perInput; s += 1) {
        var jitter = Math.sin((i + 1) * 3.1 + s * 2.3) * 6;
        var spark = svgElement("circle", {
          class: "kx-spark",
          cx: numeric(start.x),
          cy: numeric(start.y),
          r: numeric(2 + (s % 2) * 0.5),
          opacity: "0",
        });
        svg.appendChild(spark);
        var delay = run.base * 0.08 + (i * 0.06 + (s / perInput) * 0.34) * run.base;
        animateElement(
          spark,
          [
            { transform: "translate(0px, 0px)", opacity: 0 },
            {
              offset: 0.25,
              transform:
                "translate(" +
                numeric(dx * 0.25 + perpX * jitter) +
                "px, " +
                numeric(dy * 0.25 + perpY * jitter) +
                "px)",
              opacity: 0.95,
            },
            {
              transform: "translate(" + numeric(dx) + "px, " + numeric(dy) + "px)",
              opacity: 0,
            },
          ],
          {
            duration: duration,
            delay: delay,
            easing: EASE_ENTER,
            fill: "both",
          },
          run,
        );
      }
    }

    var ring = svgElement("circle", {
      class: "kx-ring",
      cx: numeric(target.x),
      cy: numeric(target.y),
      r: 8,
      opacity: "0",
    });
    svg.appendChild(ring);
    animateElement(
      ring,
      [
        { transform: "scale(0.6)", opacity: 0 },
        { offset: 0.35, transform: "scale(1.3)", opacity: 0.65 },
        { transform: "scale(4.4)", opacity: 0 },
      ],
      {
        duration: run.base * 0.4,
        delay: run.base * 0.58,
        easing: EASE_OVERSHOOT,
        fill: "both",
      },
      run,
    );

    var targetNode = spec.target && spec.target.node;
    if (targetNode) {
      animateElement(
        targetNode,
        [
          { transform: "scale(1)" },
          { offset: 0.45, transform: "scale(1.055)" },
          { offset: 0.72, transform: "scale(0.985)" },
          { offset: 0.86, transform: "scale(1.015)" },
          { transform: "scale(1)" },
        ],
        {
          duration: run.base * 0.42,
          delay: run.base * 0.58,
          easing: "cubic-bezier(0.34, 1.56, 0.64, 1)",
          fill: "none",
        },
        run,
      );
    }
    return true;
  }

  function cancelRun(container) {
    var record = runs ? runs.get(container) : null;
    if (!record) return;
    record.stopped = true;
    if (record.timer !== null && record.timer !== undefined) {
      try {
        clearTimeout(record.timer);
      } catch (error) {
        // ignore
      }
    }
    if (record.raf !== null && record.raf !== undefined) {
      var win = windowOrNull();
      try {
        if (win && typeof win.cancelAnimationFrame === "function") {
          win.cancelAnimationFrame(record.raf);
        }
      } catch (error) {
        // ignore
      }
    }
    for (var i = 0; i < record.animations.length; i += 1) {
      var animation = record.animations[i];
      try {
        if (animation && typeof animation.cancel === "function") animation.cancel();
      } catch (error) {
        // ignore
      }
    }
    record.animations.length = 0;
    if (runs) runs.delete(container);
  }

  function finishRun(container, record) {
    if (!record || record.stopped) return;
    var current = runs ? runs.get(container) : null;
    if (current && current !== record) return;
    record.timer = null;
    if (record.raf !== null && record.raf !== undefined) {
      var win = windowOrNull();
      try {
        if (win && typeof win.cancelAnimationFrame === "function") {
          win.cancelAnimationFrame(record.raf);
        }
      } catch (error) {
        // ignore
      }
      record.raf = null;
    }
    record.finished = true;
    container.setAttribute("data-kx-state", "done");
  }

  function markInvalid(container, errors) {
    cancelRun(container);
    clearOverlays(container);
    container.setAttribute("data-kx-state", "invalid");
    container.setAttribute(
      "data-kx-invalid",
      String(errors[0] || "Invalid explanatory motion markup."),
    );
  }

  function prefersReducedMotion() {
    var win = windowOrNull();
    if (!win) return false;
    try {
      if (typeof win.matchMedia === "function") {
        var query = win.matchMedia("(prefers-reduced-motion: reduce)");
        return !!(query && query.matches);
      }
    } catch (error) {
      // ignore
    }
    return false;
  }

  function runDuration(container) {
    var raw = trimAttr(container, "data-kx-duration");
    if (!raw) return DEFAULT_DURATION;
    var value = Number(raw);
    if (!isFinite(value)) return DEFAULT_DURATION;
    return Math.min(MAX_DURATION, Math.max(MIN_DURATION, Math.round(value)));
  }

  function play(container) {
    if (!container || typeof container.getAttribute !== "function") return false;
    var spec = inspect(container);
    if (!spec.ok) {
      markInvalid(container, spec.errors);
      return false;
    }

    cancelRun(container);
    clearOverlays(container);

    var runCount = parseInt(trimAttr(container, "data-kx-runs") || "0", 10);
    if (!isFinite(runCount) || runCount < 0) runCount = 0;
    container.setAttribute("data-kx-runs", String(runCount + 1));

    if (prefersReducedMotion()) {
      drawStatic(container, spec);
      container.setAttribute("data-kx-state", "done");
      return true;
    }

    var geometry = readGeometry(container, spec);
    if (!geometry) {
      container.setAttribute("data-kx-state", "done");
      return true;
    }

    var record = {
      animations: [],
      timer: null,
      raf: null,
      stopped: false,
      finished: false,
      base: runDuration(container),
    };
    if (runs) runs.set(container, record);
    container.setAttribute("data-kx-state", "playing");

    var svg = createStage(container, geometry);
    var animated = false;
    try {
      animated = typeof svg.animate === "function";
    } catch (error) {
      animated = false;
    }

    var drawn = false;
    try {
      if (spec.primitive === "cause") drawn = drawCause(svg, geometry, record, animated);
      else if (spec.primitive === "flow") drawn = drawFlow(svg, geometry, record, animated);
      else if (spec.primitive === "aggregate") {
        drawn = drawAggregate(svg, geometry, spec, record, animated);
      }
    } catch (error) {
      drawn = false;
    }

    if (!drawn) {
      for (var i = 0; i < record.animations.length; i += 1) {
        try {
          var animation = record.animations[i];
          if (animation && typeof animation.cancel === "function") animation.cancel();
        } catch (error) {
          // ignore
        }
      }
      record.animations.length = 0;
      clearOverlays(container);
      drawStatic(container, spec);
      finishRun(container, record);
      return true;
    }

    var win = windowOrNull();
    if (win && typeof win.setTimeout === "function") {
      record.timer = win.setTimeout(function () {
        finishRun(container, record);
      // The longest primitive now runs to ~0.98x the base plus a 0.62x delay,
      // so a flat +30ms would cut the tail off. 240ms covers the worst case
      // while still finishing inside the authored duration budget.
      }, record.base + 240);
    } else {
      finishRun(container, record);
    }
    return true;
  }

  function getObserver() {
    if (observerCache.created) return observerCache.instance;
    observerCache.created = true;
    observerCache.instance = null;
    var win = windowOrNull();
    var Constructor = null;
    if (win && typeof win.IntersectionObserver === "function") {
      Constructor = win.IntersectionObserver;
    } else if (typeof IntersectionObserver === "function") {
      Constructor = IntersectionObserver;
    }
    if (!Constructor) return null;
    try {
      observerCache.instance = new Constructor(function (entries) {
        if (!entries) return;
        for (var i = 0; i < entries.length; i += 1) {
          var entry = entries[i];
          if (!entry || !entry.isIntersecting) continue;
          var target = entry.target;
          if (pendingObservation) {
            if (!pendingObservation.has(target)) continue;
            pendingObservation.delete(target);
          }
          if (
            target &&
            observerCache.instance &&
            typeof observerCache.instance.unobserve === "function"
          ) {
            try {
              observerCache.instance.unobserve(target);
            } catch (error) {
              // ignore
            }
          }
          if (target) play(target);
        }
      }, { threshold: 0.3 });
    } catch (error) {
      observerCache.instance = null;
    }
    return observerCache.instance;
  }

  function init(root) {
    var win = windowOrNull();
    var scope = root || (win ? win.document : document);
    if (!scope || typeof scope.querySelectorAll !== "function") return;
    var containers = scope.querySelectorAll("[data-kx]");
    for (var i = 0; i < containers.length; i += 1) {
      var container = containers[i];
      if (ownerContainer(container)) continue;
      if (bound && bound.has(container)) continue;
      if (bound) bound.add(container);
      var spec = inspect(container);
      if (!spec.ok) {
        markInvalid(container, spec.errors);
        continue;
      }
      container.setAttribute("data-kx-state", "idle");
      container.setAttribute("data-kx-runs", "0");
      if (prefersReducedMotion()) {
        play(container);
        continue;
      }
      var observer = getObserver();
      if (observer) {
        if (pendingObservation) pendingObservation.add(container);
        try {
          observer.observe(container);
        } catch (error) {
          if (pendingObservation) pendingObservation.delete(container);
          play(container);
        }
      } else {
        play(container);
      }
    }
  }

  window.KinexMotion = {
    inspect: inspect,
    init: init,
    play: play,
    replay: play,
    primitives: PRIMITIVES.slice(),
    defaultDuration: DEFAULT_DURATION,
  };

  function autoInit() {
    try {
      init(document);
    } catch (error) {
      // The runtime never breaks the page.
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", autoInit);
  } else {
    autoInit();
  }
})();
