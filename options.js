const DEFAULTS = {
  layout: "horizontal",
  placement: "left",
  tabPos: "top",
  urlPos: "top",
  compact: false,
  autohide: "none",
  urlbar: true,
  expand: true,
  hover: "overlay",
  display: "both",
  size: "medium",
  essBox: "all",
  showToggle: true,
  showBack: true,
  showForward: true,
  search: "duckduckgo",
};
const i18n = (key) => browser.i18n.getMessage(key) || key;
document.documentElement.lang = browser.i18n.getUILanguage().replace("-", "_");
for (const el of document.querySelectorAll("[data-i18n]")) {
  el.textContent = i18n(el.dataset.i18n);
}
const form = document.getElementById("f");
const $ = (id) => document.getElementById(id);
const radios = (name) => [...form.querySelectorAll(`input[name="${name}"]`)];
// older versions stored a boolean
const norm = (v) =>
  v === true ? "tabs" : ["urlbar", "tabs", "both"].includes(v) ? v : "none";

async function load() {
  const s = await browser.storage.local.get([...Object.keys(DEFAULTS), "bar"]);
  const v = { ...DEFAULTS };
  for (const k of Object.keys(DEFAULTS)) if (s[k] !== undefined) v[k] = s[k];
  // older versions (until background.js migrates them)
  if (s.bar !== undefined) {
    v.compact = s.bar === "compact";
    v.autohide = s.bar === "hidden";
  }
  v.autohide = norm(v.autohide);
  if (s.hover === "none") {
    v.hover = "overlay";
    if (s.expand === undefined) v.expand = false;
  }
  const autohide = !v.urlbar
    ? v.autohide === "urlbar"
      ? "none"
      : v.autohide === "both"
        ? "tabs"
        : v.autohide
    : v.autohide;

  for (const k of [
    "layout",
    "placement",
    "tabPos",
    "urlPos",
    "hover",
    "display",
    "size",
    "essBox",
    "search",
  ])
    for (const r of radios(k)) r.checked = r.value === v[k];
  for (const r of radios("autohide")) r.checked = r.value === autohide;
  for (const k of [
    "compact",
    "expand",
    "urlbar",
    "showToggle",
    "showBack",
    "showForward",
  ])
    form.elements[k].checked = v[k] === true;
  $("autoH").checked = autohide !== "none";
  $("autoHText").textContent = i18n(
    v.urlbar ? "auto_hide_both" : "tab_bar_only",
  );

  // Only offer controls that change something for the current combination.
  const horiz = v.layout === "horizontal";
  const iconRail = !horiz && v.display === "icon";
  $("fsPlacement").disabled = horiz;
  $("fsTabPos").disabled = !horiz;
  $("fsUrlPos").disabled = !v.urlbar;
  form.elements.compact.disabled = horiz || iconRail;
  form.elements.expand.disabled = horiz || iconRail || !v.compact;
  form.elements.showToggle.disabled = iconRail;
  // Vertical bars hide independently; horizontal bars share one switch.
  $("fsAutoV").hidden = horiz;
  $("lblAutoH").hidden = !horiz;
  $("hintAutoH").hidden = !horiz || !v.urlbar;
  for (const r of radios("autohide"))
    if (r.value === "urlbar" || r.value === "both") r.disabled = !v.urlbar;
  $("fsHover").disabled = !(
    autohide !== "none" ||
    (!horiz && !iconRail && v.compact && v.expand)
  );
}

form.addEventListener("change", (e) => {
  const t = e.target;
  if (t.id === "autoH")
    browser.storage.local.set({
      autohide: t.checked
        ? form.elements.urlbar.checked
          ? "both"
          : "tabs"
        : "none",
    });
  else if (t.type === "radio") browser.storage.local.set({ [t.name]: t.value });
  else if (t.type === "checkbox")
    browser.storage.local.set({ [t.name]: t.checked });
});

browser.storage.onChanged.addListener((_c, area) => {
  if (area === "local") load();
});

load();
