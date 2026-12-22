// Kinex 0.1.8 enhanced scroll hijack.
// One gesture advances exactly one section; four escape routes always work.
const root = document.documentElement;
const STORAGE_KEY = "kinex:snap-off";

function reduced(): boolean {
  return (
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

function disabledByUser(): boolean {
  try {
    return sessionStorage.getItem(STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

function rememberExit(): void {
  try {
    sessionStorage.setItem(STORAGE_KEY, "1");
  } catch {
    // Storage may be unavailable; exit still works for this page.
  }
}

function initSnap() {
  if (!root.hasAttribute("data-kinex-snap")) return;
  if (reduced() || disabledByUser()) return;

  const sections = Array.from(
    document.querySelectorAll<HTMLElement>("main > section[data-kx-section]"),
  );
  if (sections.length < 2) return;

  const exit = document.querySelector<HTMLElement>("[data-kx-snap-exit]");
  const progress = document.querySelector<HTMLElement>("[data-kx-snap-progress]");
  const dots = Array.from(
    document.querySelectorAll<HTMLElement>("[data-kx-snap-target]"),
  );

  let current = 0;
  let active = true;
  let locked = false;
  let accumulated = 0;
  let lastWheel = 0;
  let touchStartY: number | null = null;

  const pad = (n: number) => String(n + 1).padStart(2, "0");

  function sync() {
    if (progress) progress.textContent = `${pad(current)} / ${pad(sections.length - 1)}`;
    dots.forEach((dot, index) => {
      dot.classList.toggle("is-current", index === current);
      if (index === current) dot.setAttribute("aria-current", "true");
      else dot.removeAttribute("aria-current");
    });
    sections.forEach((section, index) => {
      section.classList.toggle("is-current", index === current);
    });
  }

  function goTo(index: number) {
    const clamped = Math.max(0, Math.min(sections.length - 1, index));
    current = clamped;
    sections[clamped].scrollIntoView({ behavior: "smooth", block: "start" });
    sync();
    locked = true;
    window.setTimeout(() => {
      locked = false;
    }, 760);
  }

  function step(direction: 1 | -1) {
    const next = current + direction;
    if (next < 0 || next >= sections.length) {
      // At an edge, hand scrolling back to the browser.
      exitSnap();
      return;
    }
    goTo(next);
  }

  function exitSnap() {
    if (!active) return;
    active = false;
    root.classList.remove("kx-snap-on");
    root.classList.add("kx-snap-off");
    if (exit) exit.hidden = true;
    rememberExit();
  }

  function enterSnap() {
    active = true;
    root.classList.add("kx-snap-on");
    root.classList.remove("kx-snap-off");
    if (exit) exit.hidden = false;
    sync();
  }

  function inNestedScroller(target: EventTarget | null): boolean {
    if (!(target instanceof Element)) return false;
    return Boolean(
      target.closest("[data-kx-snap-free], [data-kx-scroll], pre, table, textarea, select"),
    );
  }

  window.addEventListener(
    "wheel",
    (event) => {
      if (!active || locked || event.ctrlKey || inNestedScroller(event.target)) return;
      const now = Date.now();
      if (now - lastWheel > 260) accumulated = 0;
      lastWheel = now;
      accumulated += event.deltaY;
      if (Math.abs(accumulated) < 42) return;
      event.preventDefault();
      accumulated = 0;
      step(event.deltaY > 0 ? 1 : -1);
    },
    { passive: false },
  );

  window.addEventListener(
    "keydown",
    (event) => {
      if (!active) return;
      if (event.key === "Escape") {
        exitSnap();
        return;
      }
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
      const target = event.target;
      if (target instanceof Element && target.closest("input, textarea, select, [contenteditable]")) return;

      if (event.key === "PageDown" || event.key === "ArrowDown") {
        event.preventDefault();
        step(1);
      } else if (event.key === "PageUp" || event.key === "ArrowUp") {
        event.preventDefault();
        step(-1);
      } else if (event.key === "Home") {
        event.preventDefault();
        goTo(0);
      } else if (event.key === "End") {
        event.preventDefault();
        goTo(sections.length - 1);
      } else if (/^[1-9]$/.test(event.key)) {
        const index = Number(event.key) - 1;
        if (index < sections.length) {
          event.preventDefault();
          goTo(index);
        }
      }
    },
    { passive: false },
  );

  window.addEventListener("touchstart", (event) => {
    if (!active || event.touches.length !== 1 || inNestedScroller(event.target)) return;
    touchStartY = event.touches[0].clientY;
  }, { passive: true });

  window.addEventListener("touchend", (event) => {
    if (!active || touchStartY === null || locked) return;
    const end = event.changedTouches[0]?.clientY;
    if (typeof end !== "number") return;
    const delta = touchStartY - end;
    touchStartY = null;
    if (Math.abs(delta) > 56) step(delta > 0 ? 1 : -1);
  }, { passive: true });

  document.addEventListener("click", (event) => {
    if (!(event.target instanceof Element)) return;
    const anchor = event.target.closest<HTMLAnchorElement>('a[href^="#"]');
    if (anchor) {
      exitSnap();
      const id = anchor.getAttribute("href")?.slice(1);
      const target = id ? document.getElementById(id) : null;
      if (target) {
        event.preventDefault();
        target.scrollIntoView({ behavior: "smooth", block: "start" });
      }
      return;
    }
    const targetDot = event.target.closest<HTMLElement>("[data-kx-snap-target]");
    if (targetDot) {
      const index = Number(targetDot.getAttribute("data-kx-snap-target"));
      if (Number.isFinite(index)) {
        event.preventDefault();
        goTo(index);
      }
    }
  });

  exit?.addEventListener("click", exitSnap);

  // Keep the index honest when the reader scrolls natively (after exiting,
  // dragging the scrollbar, or following a deep link).
  let scrollTick = false;
  window.addEventListener("scroll", () => {
    if (scrollTick) return;
    scrollTick = true;
    requestAnimationFrame(() => {
      scrollTick = false;
      const viewport = window.innerHeight || 1;
      let best = 0;
      let bestDistance = Infinity;
      sections.forEach((section, index) => {
        const rect = section.getBoundingClientRect();
        const distance = Math.abs(rect.top - viewport * 0.15);
        if (distance < bestDistance) {
          bestDistance = distance;
          best = index;
        }
      });
      current = best;
      sync();
    });
  }, { passive: true });

  enterSnap();
}

initSnap();
