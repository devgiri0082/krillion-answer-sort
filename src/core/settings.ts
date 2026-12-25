export const STORAGE_KEY_ENABLED = "enabled";
export const ENABLED_DATA_ATTR = "data-kr-sort-enabled";
export const BRIDGE_SOURCE = "krillion-answer-sort-bridge";

export interface EnabledStateMessage {
  source: typeof BRIDGE_SOURCE;
  type: "set-enabled";
  enabled: boolean;
}

export function isEnabledStateMessage(data: unknown): data is EnabledStateMessage {
  if (!data || typeof data !== "object") return false;
  const msg = data as Record<string, unknown>;
  return (
    msg.source === BRIDGE_SOURCE &&
    msg.type === "set-enabled" &&
    typeof msg.enabled === "boolean"
  );
}
