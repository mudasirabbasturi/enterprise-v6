import React, { useState, useMemo, useEffect, useRef } from "react";
import axios from "axios";
import { Card, Row, Col, Badge, Tag, Input, Select, Button, Space, Empty, Tooltip, Spin, Popconfirm, Modal, Checkbox, notification } from "antd";
import {
  SearchOutlined,
  CameraOutlined,
  VideoCameraOutlined,
  ReloadOutlined,
  PhoneOutlined,
  AudioOutlined,
  DesktopOutlined,
  EyeInvisibleOutlined,
  SettingOutlined,
  CheckCircleFilled,
  CloudDownloadOutlined,
  TeamOutlined,
} from "@ant-design/icons";
import dayjs from "dayjs";
import relativeTime from "dayjs/plugin/relativeTime";
import { useTrackerRealtime } from "@component/Tracker/TrackerRealtimeContext";
import ScreenshotLightbox from "@component/Tracker/ScreenshotLightbox";

dayjs.extend(relativeTime);

const PRESENCE_META = {
  online: { label: "ONLINE", color: "green" },
  idle: { label: "IDLE", color: "orange" },
  break: { label: "ON BREAK", color: "blue" },
  offline: { label: "OFFLINE", color: "gray" },
};

const LastScreenshots = () => {
  const {
    users,
    screenshots,
    latestScreenshotByUser,
    captureScreenshotNow,
    refreshData,
    deleteScreenshots,
    openLiveView,
    startVoiceCall,
    startGroupVoiceCall,
    startListenMode,
    trackerSettings,
    releases,
    setSettingsModalOpen,
  } = useTrackerRealtime();

  const latestReleaseVersion = useMemo(() => {
    const active = (releases || []).find((r) => r.is_active !== false) || (releases || [])[0];
    return active?.version ? String(active.version).replace(/^v/i, "").trim() : null;
  }, [releases]);

  const isVersionUpToDate = (installed, latest) => {
    if (!installed || !latest) return false;
    const parse = (v) => String(v).replace(/^v/i, "").trim().split(".").map((n) => parseInt(n, 10) || 0);
    const a = parse(installed);
    const b = parse(latest);
    for (let i = 0; i < Math.max(a.length, b.length); i++) {
      const av = a[i] || 0;
      const bv = b[i] || 0;
      if (av > bv) return true;
      if (av < bv) return false;
    }
    return true;
  };

  const [api, contextHolder] = notification.useNotification();
  const [updatingUserId, setUpdatingUserId] = useState(null);
  const [groupModalOpen, setGroupModalOpen] = useState(false);
  const [groupSelectedIds, setGroupSelectedIds] = useState([]);

  const onlineUsers = useMemo(
    () => (users || []).filter((u) => u.machineId && u.runnerStatus === "active_socket"),
    [users]
  );

  const handleStartGroupCall = () => {
    const picked = onlineUsers.filter((u) => groupSelectedIds.includes(u.id));
    if (picked.length === 0) {
      api.warning({ message: "Select Employees", description: "Please select at least one online employee." });
      return;
    }
    startGroupVoiceCall(picked);
    setGroupModalOpen(false);
    setGroupSelectedIds([]);
  };

  const handleForceUpdateUser = async (user) => {
    setUpdatingUserId(user.id);
    try {
      const { data } = await axios.post(`/tracker-api/users/${user.id}/force-update`);
      api.success({
        message: "Force Update Triggered",
        description: data?.message || `Force install pushed to ${user.name}.`,
        duration: 4,
      });
    } catch (err) {
      api.error({
        message: "Force Update Failed",
        description: err.response?.data?.message || err.message || "Could not push update.",
      });
    } finally {
      setUpdatingUserId(null);
    }
  };
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [lightboxUserId, setLightboxUserId] = useState(null);
  const [lightboxIndex, setLightboxIndex] = useState(0);
  const [capturingUsers, setCapturingUsers] = useState({});
  const [refreshing, setRefreshing] = useState(false);
  const [deletingShot, setDeletingShot] = useState(false);
  const captureTimersRef = useRef({});

  useEffect(() => {
    return () => {
      Object.values(captureTimersRef.current).forEach((t) => clearTimeout(t));
      captureTimersRef.current = {};
    };
  }, []);

  useEffect(() => {
    const activeEntries = Object.entries(capturingUsers);
    if (activeEntries.length === 0) return;

    const completed = [];
    for (const [uidStr, info] of activeEntries) {
      const latest = latestScreenshotByUser[Number(uidStr)] || latestScreenshotByUser[uidStr];
      if (latest?.id && latest.id !== info.prevShotId) {
        completed.push({ uid: uidStr, userName: info.userName || latest.userName });
      }
    }

    if (completed.length > 0) {
      setCapturingUsers((prev) => {
        const next = { ...prev };
        for (const item of completed) {
          delete next[item.uid];
          if (captureTimersRef.current[item.uid]) {
            clearTimeout(captureTimersRef.current[item.uid]);
            delete captureTimersRef.current[item.uid];
          }
          api.success({
            key: `cap-${item.uid}`,
            message: "Screenshot Captured!",
            description: `New live screenshot received from ${item.userName}.`,
            duration: 4,
          });
        }
        return next;
      });
    }
  }, [latestScreenshotByUser, capturingUsers, api]);

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter((u) => {
      if (statusFilter !== "all" && u.presence !== statusFilter) return false;
      if (q && !u.name.toLowerCase().includes(q) && !u.currentApp.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [users, search, statusFilter]);

  const lightboxShots = useMemo(
    () => (lightboxUserId ? screenshots.filter((s) => s.userId === lightboxUserId) : []),
    [screenshots, lightboxUserId]
  );

  const handleCapture = async (user) => {
    if (capturingUsers[user.id]) return;

    const prevShotId = latestScreenshotByUser[user.id]?.id || null;
    setCapturingUsers((prev) => ({
      ...prev,
      [user.id]: { prevShotId, userName: user.name, startedAt: Date.now() },
    }));

    const res = await captureScreenshotNow(user.id);
    if (!res.ok) {
      setCapturingUsers((prev) => {
        const next = { ...prev };
        delete next[user.id];
        return next;
      });
      api.error({
        message: "Capture Unavailable",
        description: res.reason || "Tracker machine is not reachable.",
      });
      return;
    }

    api.info({
      key: `cap-${user.id}`,
      message: "Capturing Screenshot...",
      description: `Capture signal sent to ${user.name} (${user.machineId}). Waiting for upload...`,
      duration: 6,
    });

    // Fallback refresh in case Ably event was missed, plus 20s safety timeout
    setTimeout(() => {
      refreshData();
    }, 4500);

    if (captureTimersRef.current[user.id]) {
      clearTimeout(captureTimersRef.current[user.id]);
    }
    captureTimersRef.current[user.id] = setTimeout(() => {
      setCapturingUsers((prev) => {
        if (!prev[user.id]) return prev;
        const next = { ...prev };
        delete next[user.id];
        return next;
      });
      refreshData();
    }, 20000);
  };

  const handleRefreshNow = async () => {
    setRefreshing(true);
    try {
      await refreshData();
      api.success({
        message: "Refreshed",
        description: "Latest employee screenshots and online statuses synced.",
        duration: 2.5,
      });
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16, padding: 12 }}>
      {contextHolder}
      <Card style={{ borderRadius: 12 }} styles={{ body: { padding: "14px 18px" } }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12 }}>
          <div>
            <Space align="center">
              <h2 style={{ margin: 0, fontSize: 18, fontWeight: 700 }}>Instant Monitor</h2>
              <Tag color="green">Live Ably Presence ({trackerSettings.screenshotInterval}s interval)</Tag>
            </Space>
            <div style={{ fontSize: 12, color: "#64748b", marginTop: 2 }}>
              Click any screenshot to open the fullscreen viewer with Next / Previous navigation.
            </div>
          </div>
          <Space wrap>
            <Button
              type="primary"
              style={{ background: "#16a34a", borderColor: "#16a34a" }}
              icon={<TeamOutlined />}
              disabled={onlineUsers.length === 0}
              onClick={() => {
                setGroupSelectedIds(onlineUsers.map((u) => u.id));
                setGroupModalOpen(true);
              }}
            >
              Group Call ({onlineUsers.length})
            </Button>
            <Button icon={<SettingOutlined />} onClick={() => setSettingsModalOpen(true)}>
              Tracker Settings
            </Button>
            <Button icon={<ReloadOutlined />} loading={refreshing} onClick={handleRefreshNow}>
              Refresh Now
            </Button>
          </Space>
        </div>

        <div style={{ marginTop: 12, display: "flex", gap: 10, flexWrap: "wrap" }}>
          <Input
            prefix={<SearchOutlined style={{ color: "#94a3b8" }} />}
            placeholder="Search employee or active app..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            allowClear
            style={{ width: 250 }}
          />
          <Select
            value={statusFilter}
            onChange={setStatusFilter}
            style={{ width: 150 }}
            options={[
              { label: "All Statuses", value: "all" },
              { label: "Online", value: "online" },
              { label: "Idle", value: "idle" },
              { label: "On Break", value: "break" },
              { label: "Offline", value: "offline" },
            ]}
          />
        </div>
      </Card>

      {filteredUsers.length === 0 ? (
        <Card style={{ borderRadius: 12, padding: 40 }}>
          <Empty description="No matching employees found" />
        </Card>
      ) : (
        <Row gutter={[16, 16]}>
          {filteredUsers.map((user) => {
            const shot = latestScreenshotByUser[user.id];
            const meta = PRESENCE_META[user.presence] || PRESENCE_META.offline;
            const isOnline = user.runnerStatus === "active_socket";
            const isCapturing = Boolean(capturingUsers[user.id]);

            return (
              <Col key={user.id} xs={24} sm={12} md={8} lg={6}>
                <Badge.Ribbon text={meta.label} color={meta.color}>
                  <Card
                    hoverable
                    style={{ borderRadius: 12, overflow: "hidden" }}
                    styles={{ body: { padding: 12 } }}
                    cover={
                      <div style={{ position: "relative", height: 165, background: "#0f172a", overflow: "hidden" }}>
                        {shot ? (
                          <div
                            onClick={() => {
                              setLightboxUserId(user.id);
                              setLightboxIndex(0);
                              setLightboxOpen(true);
                            }}
                            style={{ width: "100%", height: "100%", cursor: "pointer" }}
                          >
                            <img
                              src={shot.imageUrl}
                              alt={user.name}
                              style={{
                                width: "100%",
                                height: "100%",
                                objectFit: "cover",
                                filter: shot.blurred ? "blur(8px)" : "none",
                              }}
                            />
                            {shot.blurred && (
                              <Tag icon={<EyeInvisibleOutlined />} color="rgba(15,23,42,0.8)" style={{ position: "absolute", bottom: 8, left: 8, margin: 0 }}>
                                Blurred
                              </Tag>
                            )}
                          </div>
                        ) : (
                          <div
                            style={{
                              height: "100%",
                              color: "#64748b",
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "center",
                              flexDirection: "column",
                              gap: 6,
                            }}
                          >
                            <DesktopOutlined style={{ fontSize: 24 }} />
                            <span style={{ fontSize: 12 }}>No screenshot yet</span>
                          </div>
                        )}
                        {isCapturing && (
                          <div
                            style={{
                              position: "absolute",
                              inset: 0,
                              background: "rgba(15, 23, 42, 0.65)",
                              backdropFilter: "blur(2px)",
                              display: "flex",
                              flexDirection: "column",
                              alignItems: "center",
                              justifyContent: "center",
                              gap: 8,
                              color: "#ffffff",
                              zIndex: 2,
                            }}
                          >
                            <Spin />
                            <span style={{ fontSize: 12, fontWeight: 600 }}>Capturing live screenshot...</span>
                          </div>
                        )}
                      </div>
                    }
                  >
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 6 }}>
                      <span style={{ fontWeight: 700, fontSize: 14, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                        {user.name}
                      </span>
                      {user.machineId && (
                        latestReleaseVersion && isVersionUpToDate(user.appVersion, latestReleaseVersion) ? (
                          <Tooltip title={`Up to date (v${String(user.appVersion).replace(/^v/i, "")})`}>
                            <Tag color="success" icon={<CheckCircleFilled />} style={{ fontFamily: "monospace", fontSize: 10, margin: 0, fontWeight: 600, flexShrink: 0 }}>
                              v{String(user.appVersion).replace(/^v/i, "")}
                            </Tag>
                          </Tooltip>
                        ) : latestReleaseVersion ? (
                          <Popconfirm
                            title={`Force install v${latestReleaseVersion} on ${user.name}'s PC?`}
                            description={`Currently on ${user.appVersion ? "v" + String(user.appVersion).replace(/^v/i, "") : "unknown"}. Tracker will silently update & restart.`}
                            okText="Force Install"
                            onConfirm={() => handleForceUpdateUser(user)}
                          >
                            <Tooltip title={`Outdated (${user.appVersion ? "v" + String(user.appVersion).replace(/^v/i, "") : "unknown"}) — Click to Force Install v${latestReleaseVersion}`}>
                              <Button
                                size="small"
                                type="primary"
                                loading={updatingUserId === user.id}
                                icon={<CloudDownloadOutlined />}
                                style={{ fontSize: 10, height: 22, padding: "0 7px", background: "#f59e0b", borderColor: "#f59e0b", fontWeight: 600, flexShrink: 0 }}
                              >
                                {user.appVersion ? `v${String(user.appVersion).replace(/^v/i, "")} →` : "Update"}
                              </Button>
                            </Tooltip>
                          </Popconfirm>
                        ) : user.appVersion ? (
                          <Tag color="cyan" style={{ fontFamily: "monospace", fontSize: 10, margin: 0, fontWeight: 600, flexShrink: 0 }}>
                            v{String(user.appVersion).replace(/^v/i, "")}
                          </Tag>
                        ) : null
                      )}
                    </div>
                    <div style={{ fontSize: 11, color: "#64748b", marginBottom: 8 }}>
                      {user.department} · {user.machineId || "No PC paired"}
                    </div>
                    <div style={{ fontSize: 11, color: "#475569", marginBottom: 10 }}>
                      App: <strong>{user.currentApp}</strong> · {shot?.capturedAt ? dayjs(shot.capturedAt).fromNow() : "—"}
                    </div>
                    <Space size={6} wrap>
                      <Tooltip title={isCapturing ? "Capturing..." : "Capture Screenshot Now"}>
                        <Button
                          size="small"
                          type={isCapturing ? "primary" : "default"}
                          icon={<CameraOutlined />}
                          loading={isCapturing}
                          disabled={!isOnline}
                          onClick={() => handleCapture(user)}
                        >
                          {isCapturing ? "Capturing" : null}
                        </Button>
                      </Tooltip>
                      <Tooltip title="Live Screen (P2P WebRTC)">
                        <Button size="small" type="primary" ghost icon={<VideoCameraOutlined />} disabled={!isOnline} onClick={() => openLiveView(user)}>
                          Live
                        </Button>
                      </Tooltip>
                      <Tooltip title="Direct Voice Talk (2-Way)">
                        <Button
                          size="small"
                          style={isOnline ? { background: "#16a34a", borderColor: "#16a34a", color: "#fff" } : undefined}
                          icon={<PhoneOutlined />}
                          disabled={!isOnline}
                          onClick={() => startVoiceCall(user)}
                        >
                          Talk
                        </Button>
                      </Tooltip>
                      <Tooltip title="Listen (1-Way Audio — Lights Up Header Mic Icon)">
                        <Button
                          size="small"
                          style={isOnline ? { background: "#7c3aed", borderColor: "#7c3aed", color: "#fff" } : undefined}
                          icon={<AudioOutlined />}
                          disabled={!isOnline}
                          onClick={() => startListenMode(user)}
                        >
                          Listen
                        </Button>
                      </Tooltip>
                    </Space>
                  </Card>
                </Badge.Ribbon>
              </Col>
            );
          })}
        </Row>
      )}

      <Modal
        open={groupModalOpen}
        onCancel={() => setGroupModalOpen(false)}
        onOk={handleStartGroupCall}
        okText={`Start Group Call (${groupSelectedIds.length})`}
        okButtonProps={{ disabled: groupSelectedIds.length === 0, style: { background: "#16a34a", borderColor: "#16a34a" } }}
        title="Start Direct Group Voice Call"
        centered
      >
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <div style={{ fontSize: 12, color: "#64748b" }}>
            Select online employees to join a live multi-user Group Call. Everyone will hear you and each other.
          </div>
          <Checkbox
            checked={onlineUsers.length > 0 && groupSelectedIds.length === onlineUsers.length}
            indeterminate={groupSelectedIds.length > 0 && groupSelectedIds.length < onlineUsers.length}
            onChange={(e) => setGroupSelectedIds(e.target.checked ? onlineUsers.map((u) => u.id) : [])}
          >
            <strong>Select All Online ({onlineUsers.length})</strong>
          </Checkbox>
          <div style={{ maxHeight: 260, overflowY: "auto", border: "1px solid #e2e8f0", borderRadius: 8, padding: 10, display: "flex", flexDirection: "column", gap: 6 }}>
            {onlineUsers.map((u) => (
              <Checkbox
                key={u.id}
                checked={groupSelectedIds.includes(u.id)}
                onChange={(e) => {
                  setGroupSelectedIds((prev) =>
                    e.target.checked ? [...prev, u.id] : prev.filter((id) => id !== u.id)
                  );
                }}
              >
                <span style={{ fontWeight: 600 }}>{u.name}</span>{" "}
                <span style={{ fontSize: 11, color: "#64748b" }}>({u.department} · {u.machineId})</span>
              </Checkbox>
            ))}
          </div>
        </div>
      </Modal>

      <ScreenshotLightbox
        open={lightboxOpen}
        screenshots={lightboxShots}
        index={lightboxIndex}
        onClose={() => setLightboxOpen(false)}
        onIndexChange={setLightboxIndex}
        deleting={deletingShot}
        onDelete={async (id) => {
          setDeletingShot(true);
          try {
            const res = await deleteScreenshots([id]);
            api.success({
              message: "Screenshot Deleted",
              description: `Removed from database${res?.deleted_drive ? " & Google Drive" : ""}${res?.deleted_local ? " & local folder" : ""}.`,
            });
            if (lightboxShots.length <= 1) setLightboxOpen(false);
          } catch (err) {
            api.error({ message: "Delete Failed", description: err.response?.data?.message || err.message });
          } finally {
            setDeletingShot(false);
          }
        }}
      />
    </div>
  );
};

export default LastScreenshots;
