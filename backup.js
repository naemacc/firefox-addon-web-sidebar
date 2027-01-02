const BACKUP_FORMAT = "web-sidebar-backup";
const BACKUP_VERSION = 1;
const DOWNLOAD_URL_REVOKE_DELAY_MS = 60_000;
const BACKUP_KEYS = [
  "tabs",
  "folders",
  "active",
  "last",
  "history",
  "bar",
  "layout",
  "placement",
  "tabPos",
  "urlPos",
  "compact",
  "autohide",
  "urlbar",
  "expand",
  "hover",
  "display",
  "size",
  "essBox",
  "showToggle",
  "showBack",
  "showForward",
  "search",
];
const BACKUP_KEY_SET = new Set(BACKUP_KEYS);
const isRecord = (value) =>
  value !== null &&
  typeof value === "object" &&
  !Array.isArray(value) &&
  Object.getPrototypeOf(value) === Object.prototype;
const isWebUrl = (value) => {
  try {
    return ["http:", "https:"].includes(new URL(value).protocol);
  } catch {
    return false;
  }
};

function validBackupData(data) {
  if (
    !isRecord(data) ||
    Object.keys(data).some((key) => !BACKUP_KEY_SET.has(key))
  )
    return false;

  const enums = {
    layout: ["horizontal", "vertical"],
    placement: ["left", "right"],
    tabPos: ["top", "bottom"],
    urlPos: ["top", "bottom"],
    hover: ["none", "overlay", "push"],
    display: ["both", "icon", "name"],
    size: ["small", "medium", "large"],
    essBox: ["all", "active", "off"],
    search: ["duckduckgo", "google", "bing", "brave", "startpage", "ecosia"],
  };
  for (const [key, allowed] of Object.entries(enums))
    if (data[key] !== undefined && !allowed.includes(data[key])) return false;
  if (
    data.autohide !== undefined &&
    typeof data.autohide !== "boolean" &&
    !["none", "urlbar", "tabs", "both"].includes(data.autohide)
  )
    return false;

  for (const key of [
    "compact",
    "urlbar",
    "expand",
    "showToggle",
    "showBack",
    "showForward",
  ])
    if (data[key] !== undefined && typeof data[key] !== "boolean") return false;
  if (
    data.tabs !== undefined &&
    (!Array.isArray(data.tabs) ||
      data.tabs.some(
        (tab) =>
          !isRecord(tab) ||
          typeof tab.id !== "string" ||
          typeof tab.url !== "string" ||
          !isWebUrl(tab.url) ||
          (tab.name !== undefined && typeof tab.name !== "string") ||
          (tab.kind !== undefined &&
            !["essential", "pinned", "regular"].includes(tab.kind)) ||
          (tab.mobile !== undefined && typeof tab.mobile !== "boolean") ||
          (tab.direct !== undefined && typeof tab.direct !== "boolean") ||
          (tab.folder !== undefined &&
            tab.folder !== null &&
            typeof tab.folder !== "string"),
      ) ||
      new Set(data.tabs.map((tab) => tab.id)).size !== data.tabs.length)
  )
    return false;
  if (
    data.folders !== undefined &&
    (!Array.isArray(data.folders) ||
      data.folders.some(
        (folder) =>
          !isRecord(folder) ||
          typeof folder.id !== "string" ||
          (folder.name !== undefined && typeof folder.name !== "string"),
      ) ||
      new Set(data.folders.map((folder) => folder.id)).size !==
        data.folders.length)
  )
    return false;
  if (
    data.history !== undefined &&
    (!isRecord(data.history) ||
      Object.values(data.history).some(
        (entries) =>
          !Array.isArray(entries) ||
          entries.some(
            (entry) =>
              !isRecord(entry) ||
              typeof entry.url !== "string" ||
              !isWebUrl(entry.url) ||
              (entry.title !== undefined && typeof entry.title !== "string"),
          ),
      ))
  )
    return false;
  if (
    data.active !== undefined &&
    data.active !== null &&
    typeof data.active !== "string" &&
    typeof data.active !== "number"
  )
    return false;
  if (
    data.last !== undefined &&
    (typeof data.last !== "number" || !Number.isFinite(data.last))
  )
    return false;
  if (
    data.bar !== undefined &&
    typeof data.bar !== "string" &&
    typeof data.bar !== "boolean"
  )
    return false;
  return true;
}

class InvalidBackupError extends Error {}

async function exportBackup() {
  const data = await browser.storage.local.get(BACKUP_KEYS);
  const exportedAt = new Date().toISOString();
  const backup = {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    exportedAt,
    data,
  };
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(backup, null, 2)], {
      type: "application/json",
    }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = `web-sidebar-backup-${exportedAt.replace(
    /[:.]/g,
    "-",
  )}.json`;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(
    () => URL.revokeObjectURL(url),
    DOWNLOAD_URL_REVOKE_DELAY_MS,
  );
}

async function importBackup(file, confirmation) {
  const text = (await file.text()).replace(/^\uFEFF/, "");
  let backup;
  try {
    backup = JSON.parse(text);
  } catch {
    throw new InvalidBackupError("Invalid backup JSON");
  }
  if (
    !isRecord(backup) ||
    backup.format !== BACKUP_FORMAT ||
    backup.version !== BACKUP_VERSION ||
    !validBackupData(backup.data)
  )
    throw new InvalidBackupError("Unsupported or invalid backup");
  if (!window.confirm(confirmation)) return false;

  const current = await browser.storage.local.get(null);
  const toRemove = Object.keys(current).filter(
    (key) => !Object.hasOwn(backup.data, key),
  );
  await browser.storage.local.set(backup.data);
  if (toRemove.length) await browser.storage.local.remove(toRemove);
  return true;
}

window.WebSidebarBackup = {
  InvalidBackupError,
  exportBackup,
  importBackup,
};
