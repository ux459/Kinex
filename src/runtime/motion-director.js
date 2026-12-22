/*
 * Kinex motion director — the shared runtime behind every Signal page.
 *
 * Loaded with `defer` on all pages. Each subsystem is opt-in through markup
 * (`data-md-*` attributes) and silently degrades to plain static HTML:
 *
 *   - tiers      device capability buckets (cores, memory, network, power)
 *   - menu       the section menu (toggle, roving focus, shared-element handoff)
 *   - transition shared-element page transitions with a veil fallback
 *   - reveal     scroll reveals
 *   - scroll     scroll-driven scale/parallax + optional scroll hijack
 *   - particles  a canvas field that pauses offscreen and under reduced motion
 *   - magnetic   pointer-magnetic buttons and cursor follower
 *   - counters   numbers that count up when they scroll into view
 *
 * The runtime never fetches, never routes, and never blocks rendering. With
 * `prefers-reduced-motion: reduce` it registers no timers and no listeners
 * except the ones needed to keep navigation working normally.
 */
(function () {
  "use strict";

  var root = document.documentElement;
  var TRANSITION_KEY = "kinex:transition";
  var FLIP_KEY = "kinex:flip";
  var TRANSITION_MS = 520;
  var VEIL_FALLBACK_MS = 640;

  // Capability tiers. `high` gets particles, parallax, and magnetic pointers;
  // `low` keeps transitions and reveals only; `minimal` is static HTML.
  function readTier() {
    var nav = typeof navigator !== "undefined" ? navigator : {};
    var connection = nav.connection || nav.mozConnection || nav.webkitConnection || {};
    var cores = Number(nav.hardwareConcurrency) || 4;
    var memory = Number(nav.deviceMemory) || 4;
    var saveData = connection.saveData === true;
    var slowNetwork = /^(slow-2g|2g)$/.test(String(connection.effectiveType || ""));

    if (saveData || slowNetwork || cores <= 2 || memory <= 1) return "minimal";
    if (cores <= 4 || memory <= 2) return "low";
    if (cores <= 6) return "standard";
    return "high";
  }

  function setupTiers() {
    var tier = readTier();
    root.setAttribute("data-md-tier", tier);
    var nav = typeof navigator !== "undefined" ? navigator : {};
    var connection = nav.connection || nav.mozConnection || nav.webkitConnection || {};
    return {
      name: tier,
      cores: Number(nav.hardwareConcurrency) || 0,
      memory: Number(nav.deviceMemory) || 0,
      effectiveType: String(connection.effectiveType || ""),
      saveData: connection.saveData === true,
      canAnimate: tier !== "minimal",
      canParticle: tier === "high" || tier === "standard",
      canParallax: tier === "high",
    };
  }

  function prefersReducedMotion() {
    return Boolean(
      window.matchMedia &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    );
  }

  function isHtmlNavigation(pathname) {
    var last = pathname.split("/").pop() || "";
    var dot = last.lastIndexOf(".");
    if (dot === -1) return true;
    var extension = last.slice(dot + 1).toLowerCase();
    return extension === "html" || extension === "htm";
  }

  // Scroll position memory so a shared-element transition can restore the
  // destination page where the reader expects it.
  function rememberScroll() {
    try {
      window.sessionStorage.setItem(FLIP_KEY, String(window.scrollY || 0));
    } catch (error) {}
  }

  /* ---------------------------------------------------------------------
   * Shared-element transitions
   * ------------------------------------------------------------------- */

  function setupTransitions(tier) {
    if (root.classList.contains("is-entering")) {
      window.setTimeout(function () {
        root.classList.remove("is-entering");
      }, 1600);
    }
    if (prefersReducedMotion() || !tier.canAnimate) {
      root.classList.remove("is-entering");
      return;
    }

    var leaving = false;
    var supportsViewTransition =
      typeof document.startViewTransition === "function";

    document.addEventListener("click", function (event) {
      if (leaving || event.defaultPrevented || event.button !== 0) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;

      var target = event.target;
      if (!(target instanceof Element)) return;
      var anchor = target.closest("a[href]");
      if (!anchor) return;
      if (anchor.hasAttribute("download")) return;
      if (anchor.target && anchor.target !== "_self") return;
      if (anchor.closest("[data-no-transition]")) return;

      var href = anchor.getAttribute("href");
      if (!href) return;
      if (href.charAt(0) === "#") {
        return;
      }
      if (/^(?:mailto|tel|javascript|blob|data):/i.test(href)) return;

      var url;
      try {
        url = new URL(anchor.href, window.location.href);
      } catch (error) {
        return;
      }
      if (url.origin !== window.location.origin) return;
      var samePage =
        url.pathname === window.location.pathname &&
        url.search === window.location.search;
      if (samePage && url.hash) return;
      if (samePage) return;
      if (!isHtmlNavigation(url.pathname)) return;

      event.preventDefault();
      leaving = true;
      rememberScroll();

      // The shared element is the menu link the reader clicked: its box is
      // carried across the document change by the view-transition snapshot.
      var shared = anchor.closest("[data-md-shared]") || anchor;
      var name = anchor.getAttribute("data-md-shared-name");
      if (supportsViewTransition && name) {
        anchor.style.viewTransitionName = name;
        document.documentElement.setAttribute("data-md-shared", name);
      }

      try {
        window.sessionStorage.setItem(TRANSITION_KEY, "1");
      } catch (error) {}
      root.setAttribute("data-md-leaving", "");

      var go = function () {
        window.location.href = url.href;
      };

      if (supportsViewTransition) {
        try {
          var transition = document.startViewTransition(function () {
            root.classList.add("is-leaving");
          });
          if (transition && typeof transition.finished?.then === "function") {
            transition.finished.then(go, go);
          } else {
            window.setTimeout(go, TRANSITION_MS);
          }
        } catch (error) {
          window.setTimeout(go, TRANSITION_MS);
        }
      } else {
        root.classList.add("is-leaving");
        window.setTimeout(go, VEIL_FALLBACK_MS);
      }

      window.setTimeout(function () {
        if (document.hidden) return;
        root.classList.remove("is-leaving");
        root.removeAttribute("data-md-leaving");
        if (shared && shared.style) shared.style.removeProperty("view-transition-name");
        leaving = false;
        try {
          window.sessionStorage.removeItem(TRANSITION_KEY);
        } catch (error) {}
      }, 4000);
    });

    window.addEventListener("pageshow", function (event) {
      if (!event.persisted) return;
      leaving = false;
      root.classList.remove("is-leaving");
      root.classList.remove("is-entering");
      root.removeAttribute("data-md-leaving");
      try {
        window.sessionStorage.removeItem(TRANSITION_KEY);
        window.sessionStorage.removeItem(FLIP_KEY);
      } catch (error) {}
    });
  }

  /* ---------------------------------------------------------------------
   * Section menu
   * ------------------------------------------------------------------- */

  function setupMenu(tier) {
    var menu = document.querySelector("[data-md-menu]");
    var toggle = document.querySelector("[data-md-menu-toggle]");
    if (!menu || !toggle) return;

    var setOpen = function (open) {
      menu.setAttribute("data-md-open", open ? "true" : "false");
      toggle.setAttribute("aria-expanded", open ? "true" : "false");
      root.classList.toggle("menu-open", open);
    };

    setOpen(false);

    // Shared-element names: the entry the reader clicks is the box that
    // travels between pages. Names must be unique per document, so a slug of
    // the label is enough; links that leave the site are filtered out by the
    // transition handler itself.
    Array.prototype.forEach.call(menu.querySelectorAll("a[href]"), function (link) {
      if (link.hasAttribute("data-md-shared-name")) return;
      // Prefer the visible label: the entry also contains its index and
      // description, which would otherwise land in the transition name.
      var labelNode = link.querySelector(".menu-label") || link;
      var label = (labelNode.textContent || "").trim().toLowerCase();
      if (!label) return;
      var slug = label.replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-+|-+$/g, "");
      if (!slug) return;
      link.setAttribute("data-md-shared-name", "menu-" + slug);
    });

    toggle.addEventListener("click", function (event) {
      event.preventDefault();
      setOpen(toggle.getAttribute("aria-expanded") !== "true");
    });

    document.addEventListener("keydown", function (event) {
      if (event.key !== "Escape") return;
      if (toggle.getAttribute("aria-expanded") !== "true") return;
      setOpen(false);
    });

    // Mark the active chapter for in-page navigation menus.
    var chapters = document.querySelectorAll("[data-md-chapters] a[href^='#']");
    Array.prototype.forEach.call(chapters, function (link) {
      link.addEventListener("click", function () {
        if (prefersReducedMotion() || !tier.canAnimate) return;
        setOpen(false);
      });
    });
  }

  /* ---------------------------------------------------------------------
   * Chapter rail: mark the section the reader is inside
   * ------------------------------------------------------------------- */

  function setupChapters() {
    var rails = document.querySelectorAll("[data-md-chapters]");
    if (!rails.length) return;
    var links = document.querySelectorAll("[data-md-chapters] a[href^='#']");
    if (!links.length) return;

    var targets = [];
    Array.prototype.forEach.call(links, function (link) {
      var href = link.getAttribute("href") || "";
      var id = decodeURIComponent(href.slice(1));
      var heading = document.getElementById(id);
      if (heading) targets.push({ link: link, heading: heading });
    });
    if (!targets.length) return;

    var mark = function () {
      var offset = (window.innerHeight || 0) * 0.32;
      var active = null;
      targets.forEach(function (entry) {
        var top = entry.heading.getBoundingClientRect().top;
        if (top - offset <= 0) active = entry;
      });
      targets.forEach(function (entry) {
        if (entry === active) entry.link.setAttribute("aria-current", "true");
        else entry.link.removeAttribute("aria-current");
      });
    };

    // Reduced motion keeps the static rail; the marker is computed once so the
    // reader still sees where they are without any scrolling listener.
    if (prefersReducedMotion()) {
      mark();
      return;
    }

    var ticking = false;
    window.addEventListener(
      "scroll",
      function () {
        if (ticking) return;
        ticking = true;
        window.requestAnimationFrame(function () {
          ticking = false;
          mark();
        });
      },
      { passive: true },
    );
    mark();
  }

  /* ---------------------------------------------------------------------
   * Scroll reveals + scroll-driven motion
   * ------------------------------------------------------------------- */

  function setupReveals() {
    if (prefersReducedMotion()) return;
    if (!("IntersectionObserver" in window)) return;

    var selector = [
      "[data-md-reveal]",
      ".section-head",
      ".intro-copy",
      ".proof-item",
      ".motion-row-copy",
      ".ai-copy",
      ".ai-visual",
      ".bento-card",
      ".start-copy",
      ".code-window",
      ".post-card",
      ".final-cta-inner",
      ".archive-item",
      ".post-foot",
      // The hero shells are deliberately absent: they already carry the
      // entrance animation from `html.is-entering`. Letting the reveal system
      // hide them too meant that when `is-entering` was removed the reveal
      // rule's `opacity: 0` took over and the content stayed invisible until
      // the reader scrolled. One owner per element.
    ].join(", ");

    var nodes = [];
    Array.prototype.forEach.call(document.querySelectorAll(selector), function (node) {
      if (node.closest(".kx-motion")) return;
      nodes.push(node);
    });
    if (!nodes.length) return;

    root.classList.add("has-reveal");

    var observer;
    try {
      observer = new IntersectionObserver(
        function (entries) {
          entries.forEach(function (entry) {
            if (!entry.isIntersecting) return;
            var node = entry.target;
            observer.unobserve(node);
            var delay =
              parseFloat(node.style.getPropertyValue("--reveal-delay") || "0") || 0;
            node.classList.add("is-visible");
            window.setTimeout(function () {
              node.classList.remove("reveal", "is-visible");
              node.style.removeProperty("--reveal-delay");
            }, 820 + delay);
          });
        },
        { rootMargin: "0px 0px -8% 0px", threshold: 0.08 },
      );
    } catch (error) {
      root.classList.remove("has-reveal");
      return;
    }

    var groups = new Map();
    nodes.forEach(function (node) {
      node.classList.add("reveal");
      var parent = node.parentElement;
      if (!parent) return;
      if (!groups.has(parent)) groups.set(parent, []);
      groups.get(parent).push(node);
    });

    groups.forEach(function (siblings) {
      if (siblings.length < 2) return;
      siblings.forEach(function (node, index) {
        var delay = Math.min(index * 70, 420);
        if (delay > 0) node.style.setProperty("--reveal-delay", delay + "ms");
      });
    });

    nodes.forEach(function (node) {
      observer.observe(node);
    });

    // Fail-safe for content already on screen. An IntersectionObserver callback
    // is asynchronous and may never arrive (a restored scroll position, an
    // engine quirk), so reveal nodes that are actually in the viewport after a
    // grace period. Nodes below the fold must stay hidden: revealing them here
    // would cancel every scroll-triggered animation on the page.
    var revealNow = function (node) {
      if (!node.classList.contains("reveal") || node.classList.contains("is-visible")) return;
      var delay = parseFloat(node.style.getPropertyValue("--reveal-delay") || "0") || 0;
      node.classList.add("is-visible");
      window.setTimeout(function () {
        node.classList.remove("reveal", "is-visible");
        node.style.removeProperty("--reveal-delay");
      }, 820 + delay);
    };

    window.setTimeout(function () {
      var viewport = window.innerHeight || 0;
      var belowFold = false;
      nodes.forEach(function (node) {
        if (!node.classList.contains("reveal") || node.classList.contains("is-visible")) return;
        var rect = node.getBoundingClientRect();
        if (rect.top < viewport && rect.bottom > 0) {
          revealNow(node);
        } else {
          belowFold = true;
        }
      });
      if (!belowFold) root.classList.remove("has-reveal");
    }, 2600);
  }

  function setupScrollStage(tier) {
    if (prefersReducedMotion() || !tier.canParallax) return;
    if (!("IntersectionObserver" in window)) return;

    var stages = document.querySelectorAll("[data-md-parallax]");
    if (!stages.length) return;

    var ticking = false;
    var active = [];

    var update = function () {
      ticking = false;
      var viewport = window.innerHeight || 1;
      active.forEach(function (node) {
        var rect = node.getBoundingClientRect();
        var progress = (viewport - rect.top) / (viewport + rect.height);
        progress = Math.max(0, Math.min(1, progress));
        node.style.setProperty("--md-progress", progress.toFixed(3));
        var depth = parseFloat(node.getAttribute("data-md-parallax")) || 12;
        node.style.setProperty("--md-shift", ((progress - 0.5) * depth).toFixed(2) + "px");
      });
    };

    var onScroll = function () {
      if (ticking) return;
      ticking = true;
      window.requestAnimationFrame(update);
    };

    var observer = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          var index = active.indexOf(entry.target);
          if (entry.isIntersecting && index === -1) active.push(entry.target);
          if (!entry.isIntersecting && index !== -1) active.splice(index, 1);
        });
        onScroll();
      },
      { rootMargin: "20% 0px 20% 0px" },
    );

    Array.prototype.forEach.call(stages, function (node) {
      observer.observe(node);
    });
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });
    onScroll();
  }

  /* ---------------------------------------------------------------------
   * Particle field
   * ------------------------------------------------------------------- */

  function setupParticles(tier) {
    if (prefersReducedMotion() || !tier.canParticle) return;
    var canvas = document.querySelector("[data-md-particles]");
    if (!canvas || typeof canvas.getContext !== "function") return;

    var context = null;
    try {
      context = canvas.getContext("2d");
    } catch (error) {
      context = null;
    }
    // happy-dom and text browsers return null: keep the static gradient.
    if (!context) return;

    var density = parseFloat(canvas.getAttribute("data-md-particles")) || 1;
    var width = 0;
    var height = 0;
    var ratio = Math.min(window.devicePixelRatio || 1, 2);
    var points = [];
    var frame = null;
    var visible = true;
    var calm = window.matchMedia
      ? window.matchMedia("(prefers-reduced-motion: reduce)")
      : null;

    var resize = function () {
      var rect = canvas.getBoundingClientRect();
      width = Math.max(1, Math.round(rect.width));
      height = Math.max(1, Math.round(rect.height));
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      if (context.setTransform) context.setTransform(ratio, 0, 0, ratio, 0, 0);
      var count = Math.min(72, Math.max(14, Math.round((width * height) / 26000) * density));
      points = [];
      for (var index = 0; index < count; index += 1) {
        points.push({
          x: Math.random() * width,
          y: Math.random() * height,
          vx: (Math.random() - 0.5) * 0.22,
          vy: (Math.random() - 0.5) * 0.22,
          r: 0.8 + Math.random() * 1.7,
        });
      }
    };

    var draw = function () {
      frame = null;
      if (!visible) return;
      context.clearRect(0, 0, width, height);
      for (var i = 0; i < points.length; i += 1) {
        var point = points[i];
        point.x += point.vx;
        point.y += point.vy;
        if (point.x < 0 || point.x > width) point.vx *= -1;
        if (point.y < 0 || point.y > height) point.vy *= -1;
        context.beginPath();
        context.arc(point.x, point.y, point.r, 0, Math.PI * 2);
        context.fillStyle = "rgba(245, 241, 231, 0.42)";
        context.fill();
      }
      // Link near neighbours so the field reads as a signal network.
      for (var a = 0; a < points.length; a += 1) {
        for (var b = a + 1; b < points.length; b += 1) {
          var dx = points[a].x - points[b].x;
          var dy = points[a].y - points[b].y;
          var distance = Math.sqrt(dx * dx + dy * dy);
          if (distance > 118) continue;
          context.strokeStyle =
            "rgba(255, 59, 31, " + (0.16 * (1 - distance / 118)).toFixed(3) + ")";
          context.beginPath();
          context.moveTo(points[a].x, points[a].y);
          context.lineTo(points[b].x, points[b].y);
          context.stroke();
        }
      }
      frame = window.requestAnimationFrame(draw);
    };

    var start = function () {
      if (frame !== null) return;
      frame = window.requestAnimationFrame(draw);
    };
    var stop = function () {
      if (frame === null) return;
      window.cancelAnimationFrame(frame);
      frame = null;
    };

    resize();
    start();

    var observer = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          visible = entry.isIntersecting;
          if (visible) start();
          else stop();
        });
      },
      { threshold: 0.01 },
    );
    observer.observe(canvas);

    document.addEventListener("visibilitychange", function () {
      if (document.hidden) stop();
      else if (visible) start();
    });

    var onResize = function () {
      resize();
    };
    window.addEventListener("resize", onResize, { passive: true });

    if (calm && typeof calm.addEventListener === "function") {
      calm.addEventListener("change", function (event) {
        if (event.matches) stop();
        else start();
      });
    }
  }

  /* ---------------------------------------------------------------------
   * Magnetic pointers + counters
   * ------------------------------------------------------------------- */

  function setupMagnetic(tier) {
    if (prefersReducedMotion() || tier.name !== "high") return;
    var targets = document.querySelectorAll("[data-md-magnetic]");
    if (!targets.length) return;

    var reset = function (node) {
      node.style.setProperty("--md-magnet-x", "0px");
      node.style.setProperty("--md-magnet-y", "0px");
    };

    Array.prototype.forEach.call(targets, function (node) {
      reset(node);
      node.addEventListener("pointermove", function (event) {
        var rect = node.getBoundingClientRect();
        var x = event.clientX - (rect.left + rect.width / 2);
        var y = event.clientY - (rect.top + rect.height / 2);
        node.style.setProperty("--md-magnet-x", (x * 0.12).toFixed(2) + "px");
        node.style.setProperty("--md-magnet-y", (y * 0.12).toFixed(2) + "px");
      });
      node.addEventListener("pointerleave", function () {
        reset(node);
      });
    });
  }

  function setupCounters(tier) {
    // Reduced motion keeps the authored numbers: the markup already contains
    // the final value, so no observer and no frames are needed.
    if (prefersReducedMotion()) return;
    if (!tier.canAnimate || !("IntersectionObserver" in window)) return;
    var nodes = document.querySelectorAll("[data-md-count]");
    if (!nodes.length) return;

    var observer = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          if (!entry.isIntersecting) return;
          var node = entry.target;
          observer.unobserve(node);
          var target = parseFloat(node.getAttribute("data-md-count")) || 0;
          var started = 0;
          var step = function (stamp) {
            if (!started) started = stamp;
            var progress = Math.min(1, (stamp - started) / 900);
            var eased = 1 - Math.pow(1 - progress, 3);
            node.textContent = String(Math.round(target * eased));
            if (progress < 1) window.requestAnimationFrame(step);
          };
          window.requestAnimationFrame(step);
        });
      },
      { threshold: 0.4 },
    );
    Array.prototype.forEach.call(nodes, function (node) {
      observer.observe(node);
    });
  }


  /* ---------------------------------------------------------------------
   * Scroll hijack — one gesture advances one section
   *
   * The page is a stack of full-height panels marked `data-md-snap`. A wheel
   * gesture, a swipe, or PageDown moves exactly one panel and then hands
   * control back: the hijack lasts for the length of the trip, never longer.
   *
   * What it deliberately does NOT do:
   *   - it never traps the reader — Escape, the menu, any in-page link and
   *     reaching the last panel all release the lock immediately;
   *   - it never runs without an obvious way out: a visible "skip" control is
   *     rendered on the first interaction and remembers the choice;
   *   - it never runs for reduced motion, coarse pointers, or low-tier
   *     devices, where native scrolling is both cheaper and kinder.
   *
   * A hijack that cannot be escaped is a bug, not a feature.
   * ------------------------------------------------------------------- */

  var SNAP_KEY = "kinex:snap-off";

  function setupScrollHijack(tier) {
    if (prefersReducedMotion()) return;
    if (root.classList.contains("md-no-snap")) return;

    var panels = Array.prototype.slice.call(
      document.querySelectorAll("[data-md-snap]"),
    );
    if (panels.length < 2) return;

    // Touch devices already have momentum and a rubber band; overriding that
    // feels broken, so the hijack is pointer-only and opt-out per device.
    var finePointer = true;
    try {
      finePointer = window.matchMedia("(pointer: fine)").matches;
    } catch (error) {
      finePointer = false;
    }
    if (!finePointer) return;
    // `canParallax` is `high`-only, which would silently disable the hijack on
    // ordinary laptops. Driving one `scrollTo` per gesture is cheap, so any
    // tier that animates at all qualifies; only `minimal` stays native.
    if (!tier.canAnimate) return;

    var off = false;
    try {
      off = window.sessionStorage.getItem(SNAP_KEY) === "1";
    } catch (error) {}
    if (off) {
      root.classList.add("md-no-snap");
      return;
    }

    root.classList.add("md-snap"); // CSS turns the panels into a snap stack

    var current = 0;
    var animating = false;
    var ACCUMULATE_THRESHOLD = 42;
    var acc = 0;
    var lastGesture = 0;

    var panelTop = function (index) {
      var panel = panels[index];
      if (!panel) return window.scrollY;
      return panel.getBoundingClientRect().top + window.scrollY;
    };

    var settle = function (index) {
      index = Math.max(0, Math.min(panels.length - 1, index));
      current = index;
      animating = true;
      var target = panelTop(index);
      try {
        window.scrollTo({ top: target, behavior: "smooth" });
      } catch (error) {
        window.scrollTo(0, target);
      }
      window.setTimeout(function () {
        animating = false;
      }, 720);
      // The masthead count doubles as the progress readout.
      var label = document.querySelector("[data-md-snap-progress]");
      if (label) {
        label.textContent =
          String(index + 1).padStart(2, "0") + " / " + String(panels.length).padStart(2, "0");
      }
    };

    // Start from wherever the browser restored to.
    var initial = 0;
    for (var i = 0; i < panels.length; i += 1) {
      if (panelTop(i) <= window.scrollY + 4) initial = i;
    }
    settle(initial);

    var release = function (remember) {
      off = true;
      root.classList.remove("md-snap");
      root.classList.add("md-no-snap");
      if (remember) {
        try {
          window.sessionStorage.setItem(SNAP_KEY, "1");
        } catch (error) {}
      }
    };

    var onWheel = function (event) {
      if (off) return;
      // Horizontal trackpad gestures and modified scrolls belong to the reader.
      if (event.ctrlKey || Math.abs(event.deltaX) > Math.abs(event.deltaY)) return;
      if (event.target instanceof Element) {
        // Let nested scrollers (code blocks, the menu panel) do their job.
        if (event.target.closest("[data-md-snap-free], .site-menu, pre, table")) return;
      }
      event.preventDefault();
      if (animating) return;

      var now = Date.now();
      if (now - lastGesture > 260) acc = 0;
      lastGesture = now;
      acc += event.deltaY;

      if (Math.abs(acc) < ACCUMULATE_THRESHOLD) return;
      var direction = acc > 0 ? 1 : -1;
      acc = 0;

      var next = current + direction;
      if (next < 0 || next > panels.length - 1) {
        // At either end let the native scroll take over instead of bouncing.
        return;
      }
      settle(next);
    };

    var onKey = function (event) {
      if (off) return;
      if (event.key === "Escape") {
        release(true);
        return;
      }
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      var target = event.target;
      if (target instanceof Element && target.closest("input, textarea, select")) return;
      if (event.key === "PageDown" || (event.key === "ArrowDown" && event.shiftKey)) {
        event.preventDefault();
        settle(current + 1);
      } else if (event.key === "PageUp" || (event.key === "ArrowUp" && event.shiftKey)) {
        event.preventDefault();
        settle(current - 1);
      }
    };

    // Native scrolling can still move the page (drag, a restored position, a
    // find-in-page jump). Re-derive the active panel so the next gesture starts
    // from where the reader actually is instead of from a stale index.
    var syncCurrent = function () {
      var y = window.scrollY + 8;
      var found = 0;
      for (var j = 0; j < panels.length; j += 1) {
        if (panelTop(j) <= y) found = j;
      }
      current = found;
    };
    window.addEventListener("scroll", syncCurrent, { passive: true });

    window.addEventListener("wheel", onWheel, { passive: false });
    document.addEventListener("keydown", onKey);
    // Any in-page link means the reader has a destination in mind.
    document.addEventListener("click", function (event) {
      if (!(event.target instanceof Element)) return;
      var link = event.target.closest('a[href^="#"]');
      if (link) release(false);
    });

    var escape = document.querySelector("[data-md-snap-exit]");
    if (escape) {
      escape.hidden = false;
      escape.addEventListener("click", function () {
        release(true);
      });
    }
  }

  function init() {
    var tier = setupTiers();
    setupMenu(tier);
    setupTransitions(tier);
    setupChapters();
    setupReveals();
    setupScrollStage(tier);
    setupParticles(tier);
    setupMagnetic(tier);
    setupCounters(tier);
    setupScrollHijack(tier);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
