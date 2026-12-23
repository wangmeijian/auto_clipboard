const escapeText = (str = "") =>
  String(str).replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[char]);

const pickChange = (change, locale) => {
  if (locale && Object.prototype.hasOwnProperty.call(change, locale)) return change[locale];
  const language = String(locale || "").split("-")[0].toLowerCase();
  if (language === "zh") return change.zh_CN || change.en || "";
  return change.en || change.zh_CN || "";
};

const ChangelogPage = {
  render(releases, locale, currentVersion) {
    const container = document.getElementById("releases");
    if (!container) return;
    container.innerHTML = releases
      .map((release) => {
        const isCurrent = release.version === currentVersion;
        const items = release.changes
          .map((change) => `<li>${escapeText(pickChange(change, locale))}</li>`)
          .join("");
        return `
          <article class="release${isCurrent ? " release--current" : ""}">
            <header class="release__header">
              <h2 class="release__version">v${escapeText(release.version)}</h2>
              ${isCurrent ? `<span class="release__badge">${escapeText(I18n.t("changelogCurrent"))}</span>` : ""}
            </header>
            <ul class="release__list">${items}</ul>
          </article>
        `;
      })
      .join("");
  },

  async init() {
    await I18n.init().catch(() => {});
    await Theme.init().catch(() => {});
    const currentVersion = chrome.runtime.getManifest().version;
    document.title = `${I18n.t("changelogTitle")} · ${chrome.i18n.getMessage("extName") || "Auto Clipboard"}`;
    document.getElementById("changelogTitle").textContent = I18n.t("changelogTitle");
    document.getElementById("changelogSubtitle").textContent = I18n.t("changelogSubtitle");
    document.getElementById("confirmBtn").textContent = I18n.t("changelogConfirm");

    const render = () => this.render(ChangelogData.RELEASES, I18n.getLocale(), currentVersion);
    render();
    I18n.onChange(render);

    document.getElementById("confirmBtn").addEventListener("click", async () => {
      try {
        const tab = await chrome.tabs.getCurrent();
        if (tab && typeof tab.id === "number") {
          await chrome.tabs.remove(tab.id);
          return;
        }
      } catch (e) {}
      window.close();
    });
  },
};

ChangelogPage.init();

if (typeof module !== "undefined" && module.exports) {
  module.exports = ChangelogPage;
}
