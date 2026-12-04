import { createClient } from "@ably/pubsub-device";
import axios from "axios";

const CHANNEL_PREFIX = "tenant:1";

function parsePresenceMember(member) {
  let payload = member?.data;
  if (typeof payload === "string") {
    try {
      payload = JSON.parse(payload);
    } catch {
      payload = {};
    }
  }
  if (!payload || typeof payload !== "object") {
    payload = {};
  }

  let userId = payload.user_id ?? payload.userId ?? null;
  let machineId = payload.machine_id ?? payload.machineId ?? null;
  const clientId = String(member?.clientId || "");

  if (!userId && clientId.startsWith("user-")) {
    const parts = clientId.split("-");
    const parsed = Number(parts[1]);
    if (!Number.isNaN(parsed) && parsed > 0) {
      userId = parsed;
      if (!machineId && parts.length > 2) {
        machineId = parts.slice(2).join("-");
      }
    }
  }

  if (!userId) return null;

  const validStates = ["online", "idle", "break"];
  const rawState = payload.state || payload.status || "online";
  const presence = validStates.includes(rawState) ? rawState : "online";

  return {
    userId: Number(userId),
    machineId: machineId || "",
    presence,
    currentApp: payload.app || "Desktop",
    currentWindow: payload.title || "",
    updatedAt: Date.now(),
  };
}

export function connectEnterpriseAbly({ onPresenceMap, onScreenshotUploaded, onStatusChange }) {
  let client = null;
  let monitorChannel = null;
  let closed = false;

  const start = async () => {
    try {
      const { data: tokenRequest } = await axios.get("/tracker-api/ably-token");
      if (closed || tokenRequest?.configured === false) {
        onStatusChange?.("unconfigured");
        return;
      }

      client = createClient({
        authCallback: async (_params, callback) => {
          try {
            const res = await axios.get("/tracker-api/ably-token");
            if (res.data?.configured === false) {
              callback(new Error(res.data?.message || "Ably not configured"), null);
              return;
            }
            callback(null, res.data);
          } catch (err) {
            callback(err, null);
          }
        },
      });

      monitorChannel = client.channels.get(`${CHANNEL_PREFIX}:monitor`);

      const emitPresence = async () => {
        try {
          const members = await monitorChannel.presence.get();
          const map = {};
          for (const member of members || []) {
            const parsed = parsePresenceMember(member);
            if (parsed) {
              map[parsed.userId] = parsed;
            }
          }
          onPresenceMap?.(map);
        } catch {
          /* ignore transient blip */
        }
      };

      monitorChannel.presence.subscribe(["enter", "update", "leave", "present"], emitPresence);
      monitorChannel.on("attached", emitPresence);
      monitorChannel.subscribe("screenshot_uploaded", (msg) => {
        if (msg?.data) onScreenshotUploaded?.(msg.data);
      });

      client.connection.on("connected", () => {
        onStatusChange?.("connected");
        emitPresence();
      });
      client.connection.on(["disconnected", "suspended", "failed"], () => {
        onStatusChange?.("disconnected");
        onPresenceMap?.({});
      });

      await monitorChannel.attach();
      await emitPresence();
    } catch (e) {
      console.warn("[EnterpriseAbly] Connect error:", e);
      onStatusChange?.("error");
    }
  };

  start();

  return {
    get client() {
      return client;
    },
    close() {
      closed = true;
      try {
        monitorChannel?.unsubscribe();
        monitorChannel?.presence?.unsubscribe();
        client?.close();
      } catch {
        /* ignore */
      }
    },
  };
}
