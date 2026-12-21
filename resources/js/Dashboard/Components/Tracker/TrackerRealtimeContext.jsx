import React, { createContext, useContext, useState, useEffect, useCallback, useMemo, useRef } from "react";
import axios from "axios";
import dayjs from "dayjs";
import { connectEnterpriseAbly } from "./ablyRealtime";

const TrackerRealtimeContext = createContext(null);

const DEFAULT_SETTINGS = {
  screenshotInterval: 120,
  standbyPollIntervalSec: 30,
  webpQuality: 75,
  deduplicationEnabled: true,
  multiMonitorMode: "combined",
  screenshotStorage: "google_drive_fallback",
  callMode: "auto_connect",
  notificationRetentionDays: 7,
  notificationSoundEnabled: true,
  notificationSound: "chime",
  remoteApiBaseUrl: "",
  ablyApiKey: "",
  idleThresholdMins: 5,
  breakThresholdMins: 15,
  adminLogoutPassword: "",
  allowedIPs: [],
  sensitiveApps: ["1Password", "Bitwarden", "KeePass"],
};

function mapUser(u) {
  const machines = u.tracker_machines || u.trackerMachines || [];
  const primary = machines[0] || null;
  const ipPol = u.ip_policy || {};
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    department: u.department?.name || "General",
    role: u.role?.name || "Employee",
    machineId: primary?.machine_id || null,
    deviceId: primary?.machine_id || null,
    device: primary?.hostname || "Unassigned PC",
    macAddress: primary?.mac_address || "Not Paired",
    ip: primary?.ip_address || "—",
    appVersion: primary?.app_version || null,
    runnerStatus: primary?.runner_status || "unassigned",
    uiMode: "with_ui",
    captureMode: u.capture_mode || "combined",
    logoutProtected: u.logout_restriction !== undefined ? Boolean(u.logout_restriction) : true,
    screenshotConsent: u.action_modes?.periodic_screenshot || u.screenshot_consent || "silent",
    actionModes: {
      periodic_screenshot: u.action_modes?.periodic_screenshot || u.screenshot_consent || "silent",
      instant_screenshot: u.action_modes?.instant_screenshot || u.screenshot_consent || "silent",
      live_screen: u.action_modes?.live_screen || "silent",
      voice_call: u.action_modes?.voice_call || "silent",
      remote_listen: u.action_modes?.remote_listen || "silent",
    },
    screenshotIntervalOverride:
      u.screenshot_interval_override !== undefined && u.screenshot_interval_override !== null
        ? Number(u.screenshot_interval_override)
        : null,
    preferredInputDevice: u.preferred_input_device || "auto",
    preferredOutputDevice: u.preferred_output_device || "auto",
    allowBreak: u.allow_break !== undefined ? Boolean(u.allow_break) : true,
    audioInfo: u.audio_info || null,
    privacyBlur: Boolean(u.privacy_blur),
    ipPolicy: {
      mode: ipPol.mode || "office_only",
      inheritGlobalIps: ipPol.inherit_global_ips !== undefined ? Boolean(ipPol.inherit_global_ips) : true,
      userAllowedIps: Array.isArray(ipPol.user_allowed_ips) ? ipPol.user_allowed_ips : [],
    },
    queueStatus: {
      pending: primary?.queue_pending || 0,
      failed: primary?.queue_failed || 0,
      state:
        (primary?.queue_failed || 0) > 0
          ? "retrying"
          : (primary?.queue_pending || 0) > 0
          ? "uploading"
          : "synced",
    },
    currentApp: "Desktop",
    currentWindow: "Waiting for activity...",
  };
}

function mapShot(s) {
  return {
    id: s.id,
    screenshotId: s.screenshot_id,
    userId: s.user_id,
    userName: s.user_name || `User #${s.user_id}`,
    deviceId: s.machine_id,
    capturedAt: s.captured_at,
    app: s.app_name || "Desktop",
    title: s.window_title || "",
    captureMode: s.capture_mode || "combined",
    monitor: s.monitor || 1,
    sizeKB: s.size_kb || 60,
    clicks: s.clicks || 0,
    keystrokes: s.keystrokes || 0,
    activityPct: s.activity_pct || 0,
    blurred: Boolean(s.blurred),
    imageUrl: s.image_url || "",
  };
}

function mapMachine(m) {
  return {
    machineId: m.machine_id,
    hostname: m.hostname || "WORKSTATION",
    os: m.os || "Windows",
    macAddress: m.mac_address || "—",
    ip: m.ip_address || "—",
    appVersion: m.app_version || "3.2.1",
    runnerStatus: m.runner_status || "standby_polling",
    installedAt: m.created_at ? dayjs(m.created_at).format("YYYY-MM-DD HH:mm") : "—",
    lastPingAt: m.last_ping_at ? dayjs(m.last_ping_at).format("hh:mm:ss A") : "—",
  };
}

export const TrackerRealtimeProvider = ({ enabled = false, children }) => {
  const [loading, setLoading] = useState(false);
  const [ablyStatus, setAblyStatus] = useState("idle");
  const [rawUsers, setRawUsers] = useState([]);
  const [livePresenceMap, setLivePresenceMap] = useState({});
  const [screenshots, setScreenshots] = useState([]);
  const [unassignedMachines, setUnassignedMachines] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [commandQueue, setCommandQueue] = useState([]);
  const [releases, setReleases] = useState([]);
  const [trackerSettings, setTrackerSettings] = useState(DEFAULT_SETTINGS);
  const [pendingAuthActions, setPendingAuthActions] = useState({});
  const [liveViewUser, setLiveViewUser] = useState(null);
  const [voiceCallParticipants, setVoiceCallParticipants] = useState([]);
  const [voiceCallMode, setVoiceCallMode] = useState("audio_only");
  const [incomingCallQueue, setIncomingCallQueue] = useState([]);
  const [settingsModalOpen, setSettingsModalOpen] = useState(false);
  const ablyConnRef = useRef(null);
  const voiceParticipantsRef = useRef([]);
  voiceParticipantsRef.current = voiceCallParticipants;
  const voiceCallUser = voiceCallParticipants[0] || null;

  const refreshData = useCallback(async () => {
    if (!enabled) return;
    setLoading(true);
    try {
      const { data } = await axios.get("/tracker-api/bootstrap");
      const mappedUsers = (data.users || []).map(mapUser);
      const userMap = Object.fromEntries(mappedUsers.map((u) => [u.id, u]));

      setRawUsers(mappedUsers);
      setScreenshots((data.screenshots || []).map(mapShot));
      setUnassignedMachines((data.unassigned_machines || []).map(mapMachine));
      setNotifications(
        (data.notifications || []).map((n) => ({
          id: n.id,
          title: n.title,
          message: n.message,
          priority: n.priority || "info",
          sound: n.sound || "default",
          showOnTop: Boolean(n.show_on_top),
          deliveryStatus: n.delivery_status || "broadcasted",
          targetType: n.target_type || "all",
          targetUserIds: n.target_user_ids || [],
          createdBy: n.created_by || "Admin",
          createdAt: n.created_at,
          expiresAt: n.expires_at,
        }))
      );
      setCommandQueue(
        (data.command_queue || []).map((q) => ({
          id: q.id,
          machineId: q.machine_id,
          userId: q.user_id,
          userName: q.user?.name || userMap[q.user_id]?.name || "Unassigned",
          action: q.action,
          channel: q.channel || "poll",
          status: q.status || "pending",
          triggeredBy: q.triggered_by || "Admin",
          createdAt: q.created_at,
          deliveredAt: q.delivered_at,
        }))
      );
      setReleases(data.releases || []);

      const ts = data.tracker_settings;
      if (ts) {
        setTrackerSettings({
          screenshotInterval: ts.screenshot_interval ?? 120,
          standbyPollIntervalSec: ts.standby_poll_interval_sec ?? 30,
          webpQuality: ts.webp_quality ?? 75,
          deduplicationEnabled: Boolean(ts.deduplication_enabled ?? true),
          multiMonitorMode: ts.default_capture_mode || "combined",
          screenshotStorage: ts.screenshot_storage || "google_drive_fallback",
          callMode: ts.call_mode || "auto_connect",
          notificationRetentionDays: ts.notification_retention_days ?? 7,
          notificationSoundEnabled: ts.notification_sound_enabled ?? true,
          notificationSound: ts.notification_sound || "chime",
          remoteApiBaseUrl: ts.remote_api_base_url || "",
          ablyApiKey: ts.ably_api_key || "",
          idleThresholdMins: ts.idle_threshold_mins ?? 5,
          breakThresholdMins: ts.break_threshold_mins ?? 15,
          adminLogoutPassword: ts.admin_logout_password || "Admin@2026",
          allowedIPs: ts.global_allowed_ips || [],
          sensitiveApps: ts.sensitive_apps || [],
        });
      }
    } catch (e) {
      console.warn("[EnterpriseTracker] bootstrap error:", e?.message);
    } finally {
      setLoading(false);
    }
  }, [enabled]);

  useEffect(() => {
    if (!enabled) return;
    refreshData();
    const conn = connectEnterpriseAbly({
      onPresenceMap: (map) => setLivePresenceMap(map),
      onScreenshotUploaded: (shot) => {
        setScreenshots((prev) => {
          if (prev.some((s) => s.id === shot.id)) return prev;
          return [mapShot(shot), ...prev].slice(0, 250);
        });
      },
      onStatusChange: (st) => setAblyStatus(st),
    });
    ablyConnRef.current = conn;

    // Subscribe Super Admin to Employee -> Admin call requests on tenant:1:admin-calls
    const client = conn?.client;
    let adminCallsCh = null;
    const publishDeviceCallStatus = (machineId, payload) => {
      if (!client || !machineId) return;
      try {
        const devCh = client.channels.get(`tenant:1:device:${machineId}`);
        devCh.publish("call-status", payload).catch(() => {});
      } catch {
        /* ignore */
      }
    };

    const onCallRequest = (msg) => {
      let raw = msg?.data;
      if (typeof raw === "string") {
        try { raw = JSON.parse(raw); } catch { raw = {}; }
      }
      if (!raw || !raw.machine_id) return;
      const reqId = String(raw.request_id || `req-${Date.now()}`);
      const inActiveCall = voiceParticipantsRef.current.length > 0;

      setIncomingCallQueue((prev) => {
        if (prev.some((r) => r.request_id === reqId || r.machine_id === raw.machine_id)) {
          return prev;
        }
        const status = inActiveCall ? "queued" : "ringing";
        const position = prev.length + 1;
        publishDeviceCallStatus(raw.machine_id, {
          request_id: reqId,
          status,
          position,
          message:
            status === "queued"
              ? `Admin is on another call — You are #${position} in queue, please hold...`
              : "Ringing Super Admin...",
        });
        return [
          ...prev,
          {
            request_id: reqId,
            user_id: raw.user_id,
            user_name: raw.user_name || "Employee",
            machine_id: raw.machine_id,
            status,
            requested_at: raw.requested_at || new Date().toISOString(),
          },
        ];
      });
    };

    const onCallCancel = (msg) => {
      let raw = msg?.data;
      if (typeof raw === "string") {
        try { raw = JSON.parse(raw); } catch { raw = {}; }
      }
      if (!raw) return;
      setIncomingCallQueue((prev) =>
        prev.filter(
          (r) =>
            (raw.request_id ? r.request_id !== String(raw.request_id) : true) &&
            (raw.machine_id ? r.machine_id !== raw.machine_id : true)
        )
      );
    };

    if (client) {
      try {
        adminCallsCh = client.channels.get("tenant:1:admin-calls");
        adminCallsCh.subscribe("call-request", onCallRequest);
        adminCallsCh.subscribe("call-cancel", onCallCancel);
      } catch (e) {
        console.warn("[EnterpriseTracker] admin-calls subscribe error:", e?.message);
      }
    }

    return () => {
      try {
        adminCallsCh?.unsubscribe("call-request", onCallRequest);
        adminCallsCh?.unsubscribe("call-cancel", onCallCancel);
      } catch {
        /* ignore */
      }
      conn?.close();
      ablyConnRef.current = null;
    };
  }, [enabled, refreshData]);

  // 100% Ably Presence for Live Status (never MySQL!)
  const users = useMemo(
    () =>
      rawUsers.map((u) => {
        const live = livePresenceMap[u.id];
        if (live) {
          return {
            ...u,
            presence: live.presence || "online",
            currentApp: live.currentApp || u.currentApp,
            currentWindow: live.currentWindow || u.currentWindow,
            runnerStatus: "active_socket",
          };
        }
        return {
          ...u,
          presence: "offline",
          runnerStatus: u.machineId ? "standby_polling" : "unassigned",
        };
      }),
    [rawUsers, livePresenceMap]
  );

  const latestScreenshotByUser = useMemo(() => {
    const map = {};
    for (const s of screenshots) {
      if (!map[s.userId]) map[s.userId] = s;
    }
    return map;
  }, [screenshots]);

  const updateUserPolicy = useCallback(
    async (userId, patch) => {
      const payload = {};
      if (patch.uiMode !== undefined) payload.ui_mode = patch.uiMode;
      if (patch.captureMode !== undefined) payload.capture_mode = patch.captureMode;
      if (patch.logoutProtected !== undefined) payload.logout_protected = patch.logoutProtected;
      if (patch.screenshotConsent !== undefined) payload.screenshot_consent = patch.screenshotConsent;
      if (patch.actionModes !== undefined) payload.action_modes = patch.actionModes;
      if (patch.screenshotIntervalOverride !== undefined) {
        payload.screenshot_interval_override = patch.screenshotIntervalOverride;
      }
      if (patch.preferredInputDevice !== undefined) {
        payload.preferred_input_device = patch.preferredInputDevice;
      }
      if (patch.preferredOutputDevice !== undefined) {
        payload.preferred_output_device = patch.preferredOutputDevice;
      }
      if (patch.allowBreak !== undefined) {
        payload.allow_break = Boolean(patch.allowBreak);
      }
      if (patch.privacyBlur !== undefined) payload.privacy_blur = patch.privacyBlur;
      if (patch.ipPolicy !== undefined) {
        payload.ip_policy = {
          mode: patch.ipPolicy.mode,
          inherit_global_ips: patch.ipPolicy.inheritGlobalIps,
          user_allowed_ips: patch.ipPolicy.userAllowedIps,
        };
      }
      await axios.patch(`/tracker-api/users/${userId}`, payload);
      await refreshData();
    },
    [refreshData]
  );

  const captureScreenshotNow = useCallback(
    async (userId) => {
      const u = users.find((x) => x.id === userId);
      if (!u || !u.machineId) return { ok: false, reason: "No tracker machine bound to this employee." };
      try {
        await axios.post("/tracker-api/remote-command", { machine_id: u.machineId, action: "capture_now" });
        return { ok: true, commandId: "Ably-Live" };
      } catch (err) {
        return { ok: false, reason: err.response?.data?.message || err.message };
      }
    },
    [users]
  );

  const remoteLogoutDevice = useCallback(
    async (userId) => {
      const u = users.find((x) => x.id === userId);
      if (!u?.machineId) return;
      setPendingAuthActions((p) => ({ ...p, [userId]: "logging_out" }));
      try {
        await axios.post("/tracker-api/remote-command", { machine_id: u.machineId, action: "force_logout" });
        await refreshData();
      } finally {
        setTimeout(() => {
          setPendingAuthActions((p) => {
            const c = { ...p };
            delete c[userId];
            return c;
          });
        }, 5000);
      }
    },
    [users, refreshData]
  );

  const remoteLoginDevice = useCallback(
    async (userId) => {
      const u = users.find((x) => x.id === userId);
      if (!u?.machineId) return { ok: false, reason: "No assigned PC for this user." };
      setPendingAuthActions((p) => ({ ...p, [userId]: "logging_in" }));
      try {
        const { data } = await axios.post("/tracker-api/remote-command", { machine_id: u.machineId, action: "remote_login" });
        await refreshData();
        return { ok: true, data };
      } catch (e) {
        setPendingAuthActions((p) => {
          const c = { ...p };
          delete c[userId];
          return c;
        });
        return { ok: false, reason: e.response?.data?.message || e.message || "Failed to send remote login command." };
      } finally {
        setTimeout(() => {
          setPendingAuthActions((p) => {
            const c = { ...p };
            delete c[userId];
            return c;
          });
        }, 4000);
      }
    },
    [users, refreshData]
  );

  const assignMachineToUser = useCallback(
    async (machineId, userId, { uiMode = "with_ui", autoLogin = true } = {}) => {
      await axios.post("/tracker-api/machines/assign", {
        machine_id: machineId,
        user_id: userId,
        ui_mode: uiMode,
        auto_login: autoLogin,
      });
      await refreshData();
      return true;
    },
    [refreshData]
  );

  const unassignMachineFromUser = useCallback(
    async (userId) => {
      const u = users.find((x) => x.id === userId);
      if (!u?.machineId) return false;
      await axios.post(`/tracker-api/machines/${encodeURIComponent(u.machineId)}/unassign`);
      await refreshData();
      return true;
    },
    [users, refreshData]
  );

  const deleteScreenshots = useCallback(
    async (ids) => {
      if (!ids?.length) return null;
      const { data } = await axios.post("/tracker-api/screenshots/delete", { ids });
      await refreshData();
      return data;
    },
    [refreshData]
  );

  const updateTrackerSettings = useCallback(
    async (next) => {
      await axios.post("/tracker-api/settings", {
        screenshot_interval: next.screenshotInterval,
        standby_poll_interval_sec: next.standbyPollIntervalSec,
        webp_quality: next.webpQuality,
        deduplication_enabled: next.deduplicationEnabled,
        default_capture_mode: next.multiMonitorMode,
        screenshot_storage: next.screenshotStorage || "google_drive_fallback",
        call_mode: next.callMode || "auto_connect",
        notification_retention_days: next.notificationRetentionDays ?? 7,
        notification_sound_enabled: next.notificationSoundEnabled ?? true,
        notification_sound: next.notificationSound || "chime",
        remote_api_base_url: next.remoteApiBaseUrl ? next.remoteApiBaseUrl.trim() : null,
        ably_api_key: next.ablyApiKey ? next.ablyApiKey.trim() : undefined,
        idle_threshold_mins: next.idleThresholdMins,
        break_threshold_mins: next.breakThresholdMins,
        admin_logout_password: next.adminLogoutPassword,
        global_allowed_ips: next.allowedIPs,
        sensitive_apps: next.sensitiveApps,
      });
      await refreshData();
    },
    [refreshData]
  );

  const sendCompanyNotification = useCallback(
    async (payload) => {
      const { data } = await axios.post("/tracker-api/notifications", payload);
      await refreshData();
      return data;
    },
    [refreshData]
  );

  const deleteCompanyNotification = useCallback(
    async (id) => {
      await axios.delete(`/tracker-api/notifications/${id}`);
      await refreshData();
    },
    [refreshData]
  );

  const purgeCompanyNotifications = useCallback(
    async (olderThan) => {
      const { data } = await axios.post("/tracker-api/notifications/purge", olderThan ? { older_than: olderThan } : {});
      await refreshData();
      return data;
    },
    [refreshData]
  );

  const cancelQueuedCommand = useCallback(
    async (id) => {
      await axios.post(`/tracker-api/queue-logs/${id}/cancel`);
      await refreshData();
    },
    [refreshData]
  );

  const deleteQueuedCommands = useCallback(
    async (ids) => {
      if (!ids?.length) return;
      await axios.post("/tracker-api/queue-logs/delete", { ids });
      await refreshData();
    },
    [refreshData]
  );

  const publishTrackerRelease = useCallback(
    async (payload) => {
      const isForm = typeof FormData !== "undefined" && payload instanceof FormData;
      const { data } = await axios.post(
        "/tracker-api/releases",
        payload,
        isForm ? { headers: { "Content-Type": "multipart/form-data" } } : undefined
      );
      await refreshData();
      return data;
    },
    [refreshData]
  );

  const uploadTrackerReleaseChunked = useCallback(
    async ({ file, version, packageType = "exe", sha256 = "", releaseNotes = "", updateMode = "notify", pushNow = true, onProgress }) => {
      const CHUNK_SIZE = 1536 * 1024; // 1.5 MB chunks — works even on strict 2M/8M PHP servers
      const totalChunks = Math.max(1, Math.ceil(file.size / CHUNK_SIZE));
      const uploadId = `rel_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

      let lastData = null;
      for (let i = 0; i < totalChunks; i++) {
        const start = i * CHUNK_SIZE;
        const end = Math.min(file.size, start + CHUNK_SIZE);
        const blob = file.slice(start, end);

        const fd = new FormData();
        fd.append("upload_id", uploadId);
        fd.append("chunk_index", String(i));
        fd.append("total_chunks", String(totalChunks));
        fd.append("filename", file.name);
        fd.append("chunk", blob, `chunk_${i}.part`);

        if (i === totalChunks - 1) {
          fd.append("version", version);
          fd.append("package_type", packageType);
          if (sha256) fd.append("sha256", sha256);
          if (releaseNotes) fd.append("release_notes", releaseNotes);
          fd.append("update_mode", updateMode || (pushNow ? "notify" : "none"));
          fd.append("push_now", updateMode === "none" ? "0" : "1");
        }

        const { data } = await axios.post("/tracker-api/releases/upload-chunk", fd, {
          headers: { "Content-Type": "multipart/form-data" },
        });
        lastData = data;

        if (typeof onProgress === "function") {
          onProgress(Math.round(((i + 1) * 100) / totalChunks));
        }
      }

      await refreshData();
      return lastData;
    },
    [refreshData]
  );

  const pushTrackerUpdate = useCallback(
    async ({ releaseId = null, machineId = "all", mode = "notify" } = {}) => {
      const { data } = await axios.post("/tracker-api/releases/push", {
        release_id: releaseId,
        machine_id: machineId,
        mode,
      });
      await refreshData();
      return data;
    },
    [refreshData]
  );

  const deleteTrackerRelease = useCallback(
    async (releaseId) => {
      const { data } = await axios.delete(`/tracker-api/releases/${releaseId}`);
      await refreshData();
      return data;
    },
    [refreshData]
  );

  const getAblyClient = useCallback(() => ablyConnRef.current?.client || null, []);

  const sendCallStatusToDevice = useCallback((machineId, payload) => {
    const client = ablyConnRef.current?.client;
    if (!client || !machineId) return;
    try {
      client.channels.get(`tenant:1:device:${machineId}`).publish("call-status", payload).catch(() => {});
    } catch {
      /* ignore */
    }
  }, []);

  const acceptQueuedCall = useCallback(
    (req, joinMode = "replace") => {
      if (!req?.machine_id) return;
      setIncomingCallQueue((prev) => prev.filter((r) => r.request_id !== req.request_id));
      sendCallStatusToDevice(req.machine_id, {
        request_id: req.request_id,
        status: "accepted",
        message: joinMode === "group" ? "Super Admin added you to the Group Call." : "Super Admin accepted your call.",
      });
      const existingUser = users.find((u) => Number(u.id) === Number(req.user_id) || u.machineId === req.machine_id);
      const targetUser = {
        ...(existingUser || {}),
        id: existingUser?.id || req.user_id || req.machine_id,
        name: existingUser?.name || req.user_name || "Employee",
        machineId: existingUser?.machineId || req.machine_id,
        employeeInitiated: true,
      };
      setLiveViewUser(null);
      setVoiceCallMode("audio_only");
      if (joinMode === "group") {
        setVoiceCallParticipants((prev) =>
          prev.some((p) => p.machineId === targetUser.machineId) ? prev : [...prev, targetUser]
        );
      } else {
        setVoiceCallParticipants([targetUser]);
      }
    },
    [users, sendCallStatusToDevice]
  );

  const holdQueuedCall = useCallback(
    (req) => {
      if (!req?.machine_id) return;
      setIncomingCallQueue((prev) => {
        const idx = prev.findIndex((r) => r.request_id === req.request_id);
        const pos = idx >= 0 ? idx + 1 : 1;
        sendCallStatusToDevice(req.machine_id, {
          request_id: req.request_id,
          status: "queued",
          position: pos,
          message: `Super Admin placed you on hold (Queue #${pos}) — please wait...`,
        });
        return prev.map((r) => (r.request_id === req.request_id ? { ...r, status: "queued" } : r));
      });
    },
    [sendCallStatusToDevice]
  );

  const declineQueuedCall = useCallback(
    (req) => {
      if (!req?.machine_id) return;
      setIncomingCallQueue((prev) => prev.filter((r) => r.request_id !== req.request_id));
      sendCallStatusToDevice(req.machine_id, {
        request_id: req.request_id,
        status: "declined",
        message: "Super Admin declined or is unavailable right now.",
      });
    },
    [sendCallStatusToDevice]
  );

  const value = {
    loading,
    ablyStatus,
    users,
    screenshots,
    latestScreenshotByUser,
    unassignedMachines,
    notifications,
    commandQueue,
    releases,
    trackerSettings,
    pendingAuthActions,
    liveViewUser,
    voiceCallUser,
    voiceCallParticipants,
    voiceCallMode,
    incomingCallQueue,
    settingsModalOpen,
    setSettingsModalOpen,
    refreshData,
    updateUserPolicy,
    captureScreenshotNow,
    remoteLogoutDevice,
    remoteLoginDevice,
    assignMachineToUser,
    unassignMachineFromUser,
    deleteScreenshots,
    updateTrackerSettings,
    sendCompanyNotification,
    deleteCompanyNotification,
    purgeCompanyNotifications,
    cancelQueuedCommand,
    deleteQueuedCommands,
    publishTrackerRelease,
    uploadTrackerReleaseChunked,
    pushTrackerUpdate,
    deleteTrackerRelease,
    openLiveView: (u) => {
      setVoiceCallParticipants([]);
      setLiveViewUser(u);
    },
    closeLiveView: () => setLiveViewUser(null),
    startVoiceCall: (u) => {
      setLiveViewUser(null);
      setVoiceCallMode("audio_only");
      setVoiceCallParticipants(u ? [u] : []);
    },
    startGroupVoiceCall: (usersList = []) => {
      const valid = (usersList || []).filter((u) => u && u.machineId);
      if (valid.length === 0) return;
      setLiveViewUser(null);
      setVoiceCallMode("audio_only");
      setVoiceCallParticipants(valid);
    },
    addUserToGroupCall: (u) => {
      if (!u?.machineId) return;
      setLiveViewUser(null);
      setVoiceCallMode("audio_only");
      setVoiceCallParticipants((prev) =>
        prev.some((p) => p.machineId === u.machineId) ? prev : [...prev, u]
      );
    },
    removeUserFromGroupCall: (machineId) => {
      setVoiceCallParticipants((prev) => prev.filter((p) => p.machineId !== machineId));
    },
    startListenMode: (u) => {
      setLiveViewUser(null);
      setVoiceCallMode("listen_only");
      setVoiceCallParticipants(u ? [u] : []);
    },
    endVoiceCall: () => {
      setVoiceCallParticipants([]);
      setVoiceCallMode("audio_only");
    },
    acceptQueuedCall,
    holdQueuedCall,
    declineQueuedCall,
    getAblyClient,
  };

  return <TrackerRealtimeContext.Provider value={value}>{children}</TrackerRealtimeContext.Provider>;
};

export const useTrackerRealtime = () => {
  const ctx = useContext(TrackerRealtimeContext);
  if (!ctx) throw new Error("useTrackerRealtime must be used inside TrackerRealtimeProvider");
  return ctx;
};
