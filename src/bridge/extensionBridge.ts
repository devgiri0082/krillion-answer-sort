import {
  BRIDGE_SOURCE,
  ENABLED_DATA_ATTR,
  STORAGE_KEY_ENABLED,
  type EnabledStateMessage,
} from "../core/settings";

function publishEnabled(enabled: boolean): void {
  document.documentElement.setAttribute(ENABLED_DATA_ATTR, enabled ? "1" : "0");
  const message: EnabledStateMessage = {
    source: BRIDGE_SOURCE,
    type: "set-enabled",
    enabled,
  };
  window.postMessage(message, window.location.origin);
}

// Read persisted state immediately (defaults to enabled = true on first install).
chrome.storage.local.get({ [STORAGE_KEY_ENABLED]: true }, (result) => {
  publishEnabled(Boolean(result[STORAGE_KEY_ENABLED]));
});

// Relay live toggle updates from the popup to the MAIN world script.
chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName !== "local") return;
  const change = changes[STORAGE_KEY_ENABLED];
  if (!change) return;
  publishEnabled(Boolean(change.newValue));
});
