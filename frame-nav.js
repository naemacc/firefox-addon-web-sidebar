// Runs inside pages framed by the sidebar (registered by background.js for
// hosts the user granted). It stays idle until the sidebar page sends a
// "hello" message, so it does nothing in normal tabs or in other sites' frames.
//
// For tabs set to the mobile site it also makes navigator.userAgent match the header.
//
// It reports whether Back/Forward are possible (using the Navigation API when
// the browser has it) and performs back/forward when asked.
(() => {
  "use strict";
  if (window === window.top) {
    returnButton();
    return;
  }

  // When a tab is opened as a full page, the sidebar itself shows the site and nothing of the
  // wrapper is left. Add a small edge tab that brings the wrapper back. Normal browser tabs are
  // excluded by the background script (it only says yes for the sidebar's top document).
  function returnButton() {
    Promise.resolve(browser.runtime.sendMessage({ ssb: "isDirect" }))
      .then((yes) => {
        if (yes !== true) return;
        const host = document.createElement("div");
        host.style.cssText =
          "all:initial;position:fixed;left:0;top:50%;z-index:2147483647";
        const root = host.attachShadow({ mode: "closed" });
        const style = document.createElement("style");
        style.textContent = `
            button{all:unset;box-sizing:border-box;display:grid;place-items:center;
              width:18px;height:56px;margin-top:-28px;border-radius:0 8px 8px 0;
              background:#3b6bff;border:1px solid #fff;border-left:0;opacity:.85;
              cursor:pointer;color:#fff;font:600 18px system-ui,sans-serif}
            button:hover,button:focus-visible{width:28px;opacity:1}`;
        const btn = document.createElement("button");
        const label =
          browser.i18n.getMessage("back_to_sidebar") ||
          "Back to Web Sidebar tabs";
        btn.title = label;
        btn.setAttribute("aria-label", label);
        btn.textContent = "\u2039";
        btn.onclick = () =>
          browser.runtime
            .sendMessage({ ssb: "home" })
            .catch((err) =>
              console.debug("Could not return to sidebar tabs", err),
            );
        root.append(style, btn);

        const add = () => {
          if (document.documentElement && !host.isConnected)
            document.documentElement.appendChild(host);
        };
        add();
        document.addEventListener("DOMContentLoaded", add);
        window.addEventListener("load", add);
      })
      .catch((err) =>
        console.debug("Could not verify sidebar top document", err),
      );
  }

  // Sidebar-managed mobile tabs set this name so navigator.* matches the request User-Agent.
  if (window.name === "ssb-mobile") {
    try {
      const v = /Firefox\/(\d+)/.exec(navigator.userAgent)?.[1] || "142";
      const fake = {
        userAgent: `Mozilla/5.0 (Android 14; Mobile; rv:${v}.0) Gecko/${v}.0 Firefox/${v}.0`,
        appVersion: "5.0 (Android 14)",
        platform: "Linux armv81",
      };
      const proto = Object.getPrototypeOf(window.wrappedJSObject.navigator);
      for (const [key, value] of Object.entries(fake))
        Object.defineProperty(proto, key, {
          get: exportFunction(() => value, window),
          configurable: true,
          enumerable: true,
        });
    } catch {}
  }

  const EXT = browser.runtime.getURL("").replace(/\/$/, ""); // moz-extension://<uuid>
  let id = null;
  let last = "";
  let timer = null;

  function snapshot() {
    const nav = window.navigation;
    const native = !!nav && typeof nav.canGoBack === "boolean";
    let index = -1;
    let length = 0;
    if (native) {
      try {
        index = nav.currentEntry ? nav.currentEntry.index : -1;
        length = nav.entries().length;
      } catch {}
    }
    return {
      native,
      canBack: native && nav.canGoBack === true,
      canForward: native && nav.canGoForward === true,
      index,
      length,
      url: location.href,
      title: document.title,
    };
  }

  function report(force) {
    if (!id) return;
    const s = snapshot();
    const sig = JSON.stringify(s);
    if (force !== true && sig === last) return;
    last = sig;
    // targetOrigin limits delivery to our own sidebar page.
    window.parent.postMessage({ ssb: "nav", id, ...s }, EXT);
  }

  function step(dir) {
    const nav = window.navigation;
    if (!nav) return;
    try {
      const r =
        dir === "back"
          ? nav.canGoBack && nav.back()
          : nav.canGoForward && nav.forward();
      if (r) {
        r.committed?.catch(() => {});
        r.finished?.catch(() => {});
      }
    } catch {}
    setTimeout(report, 150);
  }

  // Hard reload: a script cannot ask location.reload() to skip the cache, so first fetch the page
  // and every file it has loaded so far with cache: "reload". That makes the browser skip its
  // stored copy and save the fresh one, and the normal reload that follows picks those up.
  // Only addresses this page already loaded are fetched; nothing is read or sent anywhere.
  async function hardReload() {
    // A service worker or Cache Storage entry keeps serving an old copy however often the page is
    // reloaded, so remove this site's workers and caches first. Logins and settings are kept.
    try {
      const regs = (await navigator.serviceWorker?.getRegistrations?.()) || [];
      await Promise.all(regs.map((r) => r.unregister()));
    } catch {}
    try {
      const keys = (await window.caches?.keys?.()) || [];
      await Promise.all(keys.map((k) => window.caches.delete(k)));
    } catch {}
    const urls = new Set([location.href]);
    try {
      for (const r of performance.getEntriesByType("resource"))
        if (/^https?:/.test(r.name) && urls.size < 400) urls.add(r.name);
    } catch {}
    const one = (u) =>
      fetch(u, {
        cache: "reload",
        credentials: "include",
        mode: u.startsWith(location.origin) ? "same-origin" : "no-cors",
        signal: AbortSignal.timeout(6000),
      }).catch(() => {});
    try {
      await Promise.all([...urls].map(one));
    } catch {}
    location.reload();
  }

  window.addEventListener("message", (e) => {
    if (e.origin !== EXT) return; // only our sidebar page may talk to us
    const m = e.data;
    if (!m || typeof m !== "object") return;

    if (m.ssb === "hello" && typeof m.id === "string") {
      id = m.id;
      report(true);
      if (!timer) {
        timer = setInterval(report, 400);
        window.addEventListener("pagehide", () => {
          if (id)
            window.parent.postMessage(
              { ssb: "bye", id, url: location.href },
              EXT,
            );
        });
        window.navigation?.addEventListener?.("currententrychange", () =>
          report(),
        );
      }
    } else if (m.ssb === "back" || m.ssb === "forward") {
      step(m.ssb);
    } else if (m.ssb === "reload") {
      if (m.hard === true) hardReload();
      else location.reload(); // reloads in place without adding a history entry
    }
  });
})();
