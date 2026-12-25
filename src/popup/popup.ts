import { STORAGE_KEY_ENABLED } from "../core/settings";

const toggle = document.getElementById("enabled-toggle") as HTMLInputElement;
const statusText = document.getElementById("status-text") as HTMLSpanElement;
const versionEl = document.getElementById("version") as HTMLSpanElement;

function render(enabled: boolean): void {
  toggle.checked = enabled;
  statusText.textContent = enabled ? "On" : "Off";
  statusText.setAttribute("data-enabled", enabled ? "true" : "false");
}

const manifest = chrome.runtime.getManifest();
versionEl.textContent = `v${manifest.version}`;

chrome.storage.local.get({ [STORAGE_KEY_ENABLED]: true }, (result) => {
  render(Boolean(result[STORAGE_KEY_ENABLED]));
});

toggle.addEventListener("change", () => {
  const next = toggle.checked;
  render(next);
  void chrome.storage.local.set({ [STORAGE_KEY_ENABLED]: next });
});
