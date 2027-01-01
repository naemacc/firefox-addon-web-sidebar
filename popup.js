const i18n = (key) => browser.i18n.getMessage(key) || key;

document.documentElement.lang = browser.i18n.getUILanguage().replace("-", "_");
for (const element of document.querySelectorAll("[data-i18n]"))
  element.textContent = i18n(element.dataset.i18n);
for (const element of document.querySelectorAll("[data-i18n-aria]"))
  element.setAttribute("aria-label", i18n(element.dataset.i18nAria));
for (const element of document.querySelectorAll("[data-i18n-title]"))
  element.title = i18n(element.dataset.i18nTitle);

document.getElementById("version").textContent =
  `v${browser.runtime.getManifest().version}`;

document.getElementById("open-options").addEventListener("click", async () => {
  try {
    await browser.runtime.openOptionsPage();
    window.close();
  } catch (error) {
    console.error("Could not open Web Sidebar options", error);
    const status = document.getElementById("error");
    status.textContent = i18n("popup_open_options_error");
    status.hidden = false;
  }
});

const backupStatus = document.getElementById("backup-status");
function showBackupStatus(message, isError = false) {
  backupStatus.textContent = i18n(message);
  backupStatus.setAttribute("role", isError ? "alert" : "status");
  backupStatus.dataset.error = String(isError);
  backupStatus.hidden = false;
}

document
  .getElementById("export-backup")
  .addEventListener("click", async () => {
    try {
      await window.WebSidebarBackup.exportBackup();
      showBackupStatus("backup_export_success");
    } catch (error) {
      console.error("Could not export Web Sidebar backup", error);
      showBackupStatus("backup_operation_error", true);
    }
  });

document
  .getElementById("choose-backup")
  .addEventListener("click", async () => {
    try {
      await browser.tabs.create({
        url: browser.runtime.getURL("options.html#backupHeading"),
      });
      window.close();
    } catch (error) {
      console.error("Could not open backup import in Options", error);
      showBackupStatus("popup_open_options_error", true);
    }
  });
