/* ==========================================================================
   Homepage — "Liquid Glass" runtime helpers
   --------------------------------------------------------------------------
   Dependency-free, idempotent and deliberately small. It does five things:

   1. Feature-flags backdrop-filter support (html.hp-no-backdrop).
   2. Enables a lower-GPU mode on save-data / low-core / low-memory devices,
      and when a laptop is running on a low battery (html.hp-low-power).
   3. Pauses the ambient background drift while the tab is hidden.
   4. Adds a three-mode theme selector and follows the device theme in auto
      mode.
   5. Adds a very subtle pointer parallax to the two ambient glows using
      CSS custom properties on <html>, throttled with requestAnimationFrame.

   Visual styling stays in custom.css. The theme selector is mounted beside
   Homepage's own toggle, which remains available for synchronizing React.
   ========================================================================== */

(() => {
  "use strict";

  // Guard against double execution (Next.js client navigation, HMR, etc.).
  if (window.__HOMEPAGE_GLASS_LOADED__) return;
  window.__HOMEPAGE_GLASS_LOADED__ = true;

  const root = document.documentElement;
  if (!root) return;

  const lowPowerReasons = new Set();

  const applyLowPower = () => {
    const low = lowPowerReasons.size > 0;
    root.classList.toggle("hp-low-power", low);
    if (low) {
      // Drop any parallax offset so the glows settle back to centre.
      root.style.setProperty("--hp-parallax-x", "0px");
      root.style.setProperty("--hp-parallax-y", "0px");
    }
  };

  const addLowPowerReason = (reason) => {
    lowPowerReasons.add(reason);
    applyLowPower();
  };

  const removeLowPowerReason = (reason) => {
    lowPowerReasons.delete(reason);
    applyLowPower();
  };

  root.classList.add("hp-glass");

  /* ---------------------------------------------------------------------
     1. Backdrop-filter support
     --------------------------------------------------------------------- */
  let supportsBackdrop = false;
  try {
    supportsBackdrop =
      typeof window.CSS !== "undefined" &&
      typeof window.CSS.supports === "function" &&
      (window.CSS.supports("backdrop-filter", "blur(1px)") ||
        window.CSS.supports("-webkit-backdrop-filter", "blur(1px)"));
  } catch (error) {
    supportsBackdrop = false;
  }
  root.classList.toggle("hp-no-backdrop", !supportsBackdrop);

  /* ---------------------------------------------------------------------
     2. Low-power heuristics
     --------------------------------------------------------------------- */
  const connection =
    navigator.connection || navigator.mozConnection || navigator.webkitConnection || null;

  const checkSaveData = () => {
    if (connection && connection.saveData === true) addLowPowerReason("save-data");
    else removeLowPowerReason("save-data");
  };
  checkSaveData();

  if (typeof connection !== "undefined" && connection && connection.addEventListener) {
    connection.addEventListener("change", checkSaveData);
  }

  const cores = navigator.hardwareConcurrency || 0;
  if (cores > 0 && cores <= 2) addLowPowerReason("cores");

  const memory = navigator.deviceMemory || 0;
  if (memory > 0 && memory <= 2) addLowPowerReason("memory");

  // Optional Battery API: drop the expensive layers on a low, unplugged battery.
  if (typeof navigator.getBattery === "function") {
    navigator
      .getBattery()
      .then((battery) => {
        const sync = () => {
          if (!battery.charging && battery.level <= 0.2) addLowPowerReason("battery");
          else removeLowPowerReason("battery");
        };
        sync();
        battery.addEventListener("chargingchange", sync);
        battery.addEventListener("levelchange", sync);
      })
      .catch(() => {
        /* Battery API is optional; ignore failures. */
      });
  }

  /* ---------------------------------------------------------------------
     3. Pause the ambient animation while the tab is hidden
     --------------------------------------------------------------------- */
  const syncVisibility = () => {
    root.classList.toggle("hp-page-hidden", document.visibilityState === "hidden");
  };
  syncVisibility();
  document.addEventListener("visibilitychange", syncVisibility, { passive: true });

  /* ---------------------------------------------------------------------
     4. Theme mode selector
     --------------------------------------------------------------------- */
  const darkQuery = window.matchMedia("(prefers-color-scheme: dark)");
  const themeModeKey = "hp-theme-setting";
  const themeModes = [
    {
      mode: "auto",
      label: "Auto",
      accessibleLabel: "Automatic theme",
      icon: '<rect x="3.5" y="4.5" width="17" height="13" rx="2.5"/><path d="M8 21h8m-4-3.5V21"/>',
    },
    {
      mode: "light",
      label: "Light",
      accessibleLabel: "Light theme",
      icon: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42"/>',
    },
    {
      mode: "dark",
      label: "Dark",
      accessibleLabel: "Dark theme",
      icon: '<path d="M20.2 15.1A8.5 8.5 0 0 1 8.9 3.8 8.5 8.5 0 1 0 20.2 15.1Z"/>',
    },
  ];

  const readThemeMode = () => {
    try {
      const savedMode = window.localStorage.getItem(themeModeKey);
      if (themeModes.some(({ mode }) => mode === savedMode)) return savedMode;
    } catch (error) {
      /* Storage can be disabled; keep the mode for this page session. */
    }
    return "auto";
  };
  let themeMode = readThemeMode();

  const applyThemeClasses = (dark) => {
    root.classList.toggle("dark", dark);
    root.classList.toggle("light", !dark);
    root.classList.toggle("scheme-dark", dark);
    root.classList.toggle("scheme-light", !dark);
  };

  let drivingToggle = false;

  const renderThemeControl = () => {
    document.querySelectorAll("#hp-theme-mode [data-theme-mode]").forEach((button) => {
      button.setAttribute("aria-pressed", String(button.dataset.themeMode === themeMode));
    });
  };

  const syncTheme = () => {
    const wantDark = themeMode === "auto" ? darkQuery.matches : themeMode === "dark";
    renderThemeControl();
    if (root.classList.contains("dark") === wantDark) return;

    const toggle = document.querySelector("#theme svg.cursor-pointer");
    if (toggle) {
      drivingToggle = true;
      toggle.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, view: window }));
      drivingToggle = false;
      if (root.classList.contains("dark") === wantDark) return;
    }

    // Fallback for a re-render race or a hidden toggle.
    applyThemeClasses(wantDark);
    try {
      window.localStorage.setItem("theme-mode", wantDark ? "dark" : "light");
    } catch (error) {
      /* Storage can be disabled; the class alone is still correct. */
    }
  };

  const setThemeMode = (mode) => {
    themeMode = mode;
    try {
      window.localStorage.setItem(themeModeKey, mode);
    } catch (error) {
      /* Storage can be disabled; the mode remains active for this page session. */
    }
    syncTheme();
  };

  const mountThemeControl = () => {
    const style = document.querySelector("#style");
    if (!style || style.querySelector("#hp-theme-mode")) return;

    const control = document.createElement("div");
    control.id = "hp-theme-mode";
    control.className = "hp-theme-mode";
    control.setAttribute("role", "group");
    control.setAttribute("aria-label", "Theme mode");

    for (const { mode, label, accessibleLabel, icon } of themeModes) {
      const button = document.createElement("button");
      button.type = "button";
      button.dataset.themeMode = mode;
      button.setAttribute("aria-label", accessibleLabel);
      button.setAttribute("title", accessibleLabel);
      button.setAttribute("aria-pressed", String(mode === themeMode));
      button.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">${icon}</svg><span>${label}</span>`;
      button.addEventListener("click", () => setThemeMode(mode));
      control.append(button);
    }

    const nativeToggle = style.querySelector("#theme");
    const reference = nativeToggle && nativeToggle.parentElement === style ? nativeToggle : null;
    style.insertBefore(control, reference);
    syncTheme();
  };

  // Homepage may recreate its footer after client-side renders.
  mountThemeControl();
  const footerObserver = new MutationObserver(mountThemeControl);
  if (document.body) {
    footerObserver.observe(document.body, { childList: true, subtree: true });
  }

  // React may re-apply its own theme on later renders; keep the selected mode
  // authoritative while leaving Homepage's own toggle state in sync.
  const themeObserver = new MutationObserver(() => {
    if (drivingToggle) return;
    const wantDark = themeMode === "auto" ? darkQuery.matches : themeMode === "dark";
    if (root.classList.contains("dark") !== wantDark) applyThemeClasses(wantDark);
  });
  themeObserver.observe(root, { attributes: true, attributeFilter: ["class"] });

  if (typeof darkQuery.addEventListener === "function") {
    darkQuery.addEventListener("change", syncTheme);
  } else if (typeof darkQuery.addListener === "function") {
    darkQuery.addListener(syncTheme);
  }

  syncTheme();
  // The footer is client-rendered; retry after the first paint in case the
  // toggle was not in the DOM yet.
  requestAnimationFrame(() => requestAnimationFrame(() => {
    mountThemeControl();
    syncTheme();
  }));

  /* ---------------------------------------------------------------------
     5. Pointer parallax (transform-only, desktop pointers only)
     --------------------------------------------------------------------- */
  const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
  const coarseQuery = window.matchMedia("(hover: none), (pointer: coarse)");

  let parallaxEnabled = false;
  let frame = 0;
  let targetX = 0;
  let targetY = 0;

  const resetParallax = () => {
    targetX = 0;
    targetY = 0;
    root.style.setProperty("--hp-parallax-x", "0px");
    root.style.setProperty("--hp-parallax-y", "0px");
  };

  const syncParallaxMode = () => {
    parallaxEnabled = !motionQuery.matches && !coarseQuery.matches && lowPowerReasons.size === 0;
    if (!parallaxEnabled) resetParallax();
  };

  const paintParallax = () => {
    frame = 0;
    root.style.setProperty("--hp-parallax-x", `${targetX.toFixed(2)}px`);
    root.style.setProperty("--hp-parallax-y", `${targetY.toFixed(2)}px`);
  };

  const onPointerMove = (event) => {
    // Low-power mode can be switched on after init (save-data, battery), so
    // re-check it here instead of relying on the cached flag.
    if (!parallaxEnabled || lowPowerReasons.size > 0 || event.pointerType === "touch") return;

    const width = window.innerWidth || 1;
    const height = window.innerHeight || 1;

    targetX = ((event.clientX / width) - 0.5) * 14;
    targetY = ((event.clientY / height) - 0.5) * 14;

    if (frame) return;
    frame = window.requestAnimationFrame(paintParallax);
  };

  const onPointerLeave = () => {
    if (!parallaxEnabled) return;
    targetX = 0;
    targetY = 0;
    if (frame) return;
    frame = window.requestAnimationFrame(paintParallax);
  };

  const listen = (query, handler) => {
    if (typeof query.addEventListener === "function") query.addEventListener("change", handler);
    else if (typeof query.addListener === "function") query.addListener(handler);
  };

  listen(motionQuery, syncParallaxMode);
  listen(coarseQuery, syncParallaxMode);
  syncParallaxMode();

  window.addEventListener("pointermove", onPointerMove, { passive: true });
  window.addEventListener("pointerleave", onPointerLeave, { passive: true });
  window.addEventListener("blur", onPointerLeave, { passive: true });
})();
