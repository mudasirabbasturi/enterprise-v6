import React, { useState, useMemo, useRef, useEffect, useCallback } from "react";
import { router } from "@inertiajs/react";
import axios from "axios";
import { Card, Tag, Button, Space, Switch, Select, Modal, Input, InputNumber, Tooltip, Popconfirm, Empty, Checkbox, DatePicker, Spin, notification } from "antd";
import { AgGridReact } from "ag-grid-react";
import { gridTheme } from "@agConfig/AgGridConfig";
import {
  PictureOutlined,
  CameraOutlined,
  VideoCameraOutlined,
  PhoneOutlined,
  AudioOutlined,
  LogoutOutlined,
  LoginOutlined,
  GlobalOutlined,
  SettingOutlined,
  DeleteOutlined,
  PlusOutlined,
  DisconnectOutlined,
  LockOutlined,
  UnlockOutlined,
  LineChartOutlined,
  CheckSquareOutlined,
} from "@ant-design/icons";
import dayjs from "dayjs";
import SimpleBar from "simplebar-react";
import "simplebar-react/dist/simplebar.min.css";
import { useTrackerRealtime } from "@component/Tracker/TrackerRealtimeContext";
import ScreenshotLightbox from "@component/Tracker/ScreenshotLightbox";

const { RangePicker } = DatePicker;

const PRESENCE_COLORS = { online: "green", idle: "orange", break: "blue", offline: "default" };

const UserTracking = () => {
  const {
    users,
    screenshots,
    pendingAuthActions,
    updateUserPolicy,
    captureScreenshotNow,
    remoteLogoutDevice,
    remoteLoginDevice,
    unassignMachineFromUser,
    deleteScreenshots,
    openLiveView,
    startVoiceCall,
    startListenMode,
    setSettingsModalOpen,
    trackerSettings,
    refreshData,
  } = useTrackerRealtime();

  const [api, contextHolder] = notification.useNotification();
  const [quickFilter, setQuickFilter] = useState("");
  const [capturingUserId, setCapturingUserId] = useState(null);
  const [loggingInUserId, setLoggingInUserId] = useState(null);
  const [capturedPreview, setCapturedPreview] = useState(null);
  const screenshotsRef = useRef(screenshots);
  useEffect(() => {
    screenshotsRef.current = screenshots;
  }, [screenshots]);
  const usersRef = useRef(users);
  useEffect(() => {
    usersRef.current = users;
  }, [users]);

  // 92vw Archive Modal with in-modal Employee Switcher, Date Range, Pagination & Select All
  const [archiveUserId, setArchiveUserId] = useState(null);
  const [archiveDateRange, setArchiveDateRange] = useState(null);
  const [archiveShots, setArchiveShots] = useState([]);
  const [archiveTotal, setArchiveTotal] = useState(0);
  const [archivePage, setArchivePage] = useState(1);
  const [archiveHasMore, setArchiveHasMore] = useState(false);
  const [archiveLoading, setArchiveLoading] = useState(false);
  const [archiveDeleting, setArchiveDeleting] = useState(false);
  const [selectedShotIds, setSelectedShotIds] = useState([]);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [lightboxIdx, setLightboxIdx] = useState(0);

  // Per-User IP Policy Modal
  const [ipModalUser, setIpModalUser] = useState(null);
  const [ipDraft, setIpDraft] = useState({ mode: "office_only", inheritGlobalIps: true, userAllowedIps: [] });
  const [userIpInput, setUserIpInput] = useState("");

  // Per-User Action Modes Modal (Periodic/Instant Screenshots, Live Screen, Voice Call, Remote Listen)
  const [modesModalUser, setModesModalUser] = useState(null);
  const [modesDraft, setModesDraft] = useState({
    periodic_screenshot: "silent",
    instant_screenshot: "silent",
    live_screen: "silent",
    voice_call: "notify",
    remote_listen: "notify",
  });
  const [savingModes, setSavingModes] = useState(false);

  const archiveUser = useMemo(() => users.find((u) => u.id === archiveUserId) || null, [users, archiveUserId]);

  const fetchArchiveShots = useCallback(async (uid, page = 1, range = null, append = false) => {
    if (!uid) return;
    setArchiveLoading(true);
    try {
      const params = { user_id: uid, page, per_page: 36 };
      if (range?.[0] && range?.[1]) {
        params.start_date = range[0].format("YYYY-MM-DD");
        params.end_date = range[1].format("YYYY-MM-DD");
      }
      const { data } = await axios.get("/api/track/screenshots", { params });
      const mapped = (data.data || []).map((s) => ({
        id: s.id,
        userId: uid,
        userName: users.find((u) => u.id === uid)?.name || `User #${uid}`,
        imageUrl: s.image_url || s.url || "",
        app: s.app_name || "Desktop",
        capturedAt: s.captured_at || (s.date && s.time ? `${s.date} ${s.time}` : null),
        blurred: Boolean(s.blurred),
      }));
      setArchiveShots((prev) => (append ? [...prev, ...mapped] : mapped));
      setArchiveTotal(data.total || mapped.length);
      setArchivePage(page);
      setArchiveHasMore(Boolean(data.next_page_url));
    } catch (e) {
      api.error({ message: "Failed to load screenshots", description: e.response?.data?.message || e.message });
    } finally {
      setArchiveLoading(false);
    }
  }, [users, api]);

  useEffect(() => {
    if (archiveUserId) {
      setSelectedShotIds([]);
      fetchArchiveShots(archiveUserId, 1, archiveDateRange, false);
    } else {
      setArchiveShots([]);
      setSelectedShotIds([]);
    }
  }, [archiveUserId, archiveDateRange, fetchArchiveShots]);

  const handleRemoteLogin = useCallback(async (user) => {
    if (!user?.id || loggingInUserId === user.id) return;
    setLoggingInUserId(user.id);
    try {
      const res = await remoteLoginDevice(user.id);
      if (!res?.ok) {
        api.error({
          message: "Remote Login Failed",
          description: res?.reason || "Could not send remote login command.",
          placement: "topRight",
          duration: 5,
        });
        return;
      }

      const startedAt = Date.now();
      let connected = false;
      let refreshedMid = false;
      while (Date.now() - startedAt < 3800) {
        const liveUser = usersRef.current.find((u) => u.id === user.id);
        if (liveUser?.runnerStatus === "active_socket") {
          connected = true;
          break;
        }
        await new Promise((r) => setTimeout(r, 350));
        if (!refreshedMid && Date.now() - startedAt >= 1800) {
          refreshedMid = true;
          await refreshData();
        }
      }

      if (connected || usersRef.current.find((u) => u.id === user.id)?.runnerStatus === "active_socket") {
        api.success({
          message: "Remote Login Connected",
          description: `${user.name} (${user.machineId}) logged in and is now online.`,
          placement: "topRight",
          duration: 4,
        });
      } else {
        api.info({
          message: "Remote Login Queued",
          description: `Command saved in Queue Logs for ${user.name} (${user.machineId}). The PC will auto-connect on its next standby poll.`,
          placement: "topRight",
          duration: 6,
        });
      }
    } finally {
      setLoggingInUserId(null);
    }
  }, [loggingInUserId, remoteLoginDevice, refreshData, api]);

  const handleCapture = async (user) => {
    if (capturingUserId === user.id) return;
    const prevShotId = screenshotsRef.current.find((s) => s.userId === user.id)?.id || null;
    setCapturingUserId(user.id);
    try {
      const res = await captureScreenshotNow(user.id);
      if (!res?.ok) {
        api.error({ message: "Capture Unavailable", description: res?.reason || "Could not reach tracker." });
        return;
      }

      const startedAt = Date.now();
      let foundShot = null;
      let refreshedMid = false;
      while (Date.now() - startedAt < 3000) {
        await new Promise((r) => setTimeout(r, 450));
        const latest = screenshotsRef.current.find((s) => s.userId === user.id);
        if (latest && latest.id !== prevShotId) {
          foundShot = latest;
          break;
        }
        if (!refreshedMid && Date.now() - startedAt >= 1400) {
          refreshedMid = true;
          await refreshData();
          const after = screenshotsRef.current.find((s) => s.userId === user.id);
          if (after && after.id !== prevShotId) {
            foundShot = after;
            break;
          }
        }
      }

      if (!foundShot) {
        await refreshData();
        const finalShot = screenshotsRef.current.find((s) => s.userId === user.id);
        if (finalShot && finalShot.id !== prevShotId) foundShot = finalShot;
      }

      if (foundShot) {
        setCapturedPreview({ user, shot: foundShot });
        api.success({ message: "Screenshot Captured", description: `Fresh screenshot received from ${user.name}.` });
      } else {
        api.info({
          message: "Capture Requested — Waiting for Upload",
          description: `Capture command sent to ${user.name}. It will appear in their archive shortly.`,
        });
      }
    } finally {
      setCapturingUserId(null);
    }
  };

  const openIpModal = (user) => {
    setIpModalUser(user);
    setIpDraft({
      mode: user.ipPolicy?.mode || "office_only",
      inheritGlobalIps: user.ipPolicy?.inheritGlobalIps ?? true,
      userAllowedIps: [...(user.ipPolicy?.userAllowedIps || [])],
    });
    setUserIpInput("");
  };

  const handleSaveIpPolicy = async () => {
    if (!ipModalUser) return;
    await updateUserPolicy(ipModalUser.id, {
      ipPolicy: {
        mode: ipDraft.mode,
        inheritGlobalIps: ipDraft.mode === "office_only" || ipDraft.mode === "global_plus_custom",
        userAllowedIps: ["global_plus_custom", "custom_only"].includes(ipDraft.mode) ? ipDraft.userAllowedIps : [],
      },
    });
    api.success({ message: "User IP Policy Pushed", description: `Updated policy for ${ipModalUser.name}.` });
    setIpModalUser(null);
  };

  const openActionModesModal = (user) => {
    const am = user.actionModes || {};
    setModesModalUser(user);
    setModesDraft({
      periodic_screenshot: am.periodic_screenshot || "silent",
      instant_screenshot: am.instant_screenshot || "silent",
      live_screen: am.live_screen || "silent",
      voice_call: am.voice_call || "silent",
      remote_listen: am.remote_listen || "silent",
      screenshot_interval_override: user.screenshotIntervalOverride ?? null,
      preferred_input_device: user.preferredInputDevice || "auto",
      preferred_output_device: user.preferredOutputDevice || "auto",
      allow_break: user.allowBreak !== false,
    });
  };

  const saveActionModesModal = async () => {
    if (!modesModalUser) return;
    setSavingModes(true);
    try {
      const {
        screenshot_interval_override,
        preferred_input_device,
        preferred_output_device,
        allow_break,
        ...actionModesOnly
      } = modesDraft;
      await updateUserPolicy(modesModalUser.id, {
        actionModes: actionModesOnly,
        screenshotIntervalOverride: screenshot_interval_override,
        preferredInputDevice: preferred_input_device || "auto",
        preferredOutputDevice: preferred_output_device || "auto",
        allowBreak: allow_break !== false,
      });
      api.success({
        message: "Settings Saved & Pushed",
        description: `Updated action modes, screenshot interval & audio devices for ${modesModalUser.name} live via Ably.`,
        duration: 4,
      });
      setModesModalUser(null);
    } catch (err) {
      api.error({ message: "Save Failed", description: err.response?.data?.message || err.message });
    } finally {
      setSavingModes(false);
    }
  };

  const cols = useMemo(
    () => [
      { headerName: "Employee", field: "name", minWidth: 160, pinned: "left" },
      { headerName: "Department", field: "department", minWidth: 120 },
      {
        headerName: "Live Status",
        field: "presence",
        width: 115,
        cellRenderer: ({ value }) => <Tag color={PRESENCE_COLORS[value] || "default"}>{String(value || "offline").toUpperCase()}</Tag>,
      },
      {
        headerName: "Machine ID",
        field: "machineId",
        minWidth: 150,
        cellRenderer: ({ value, data }) =>
          value ? (
            <Space size={4}>
              <Tag color="geekblue" style={{ fontFamily: "monospace", margin: 0 }}>
                {value}
              </Tag>
              <Popconfirm
                title={
                  data.runnerStatus === "active_socket"
                    ? `${data.name} is currently LOGGED IN! Unassigning will force-logout their PC. Continue?`
                    : `Unassign ${value} from ${data.name}?`
                }
                okButtonProps={{ danger: true }}
                okText="Unassign"
                onConfirm={() => unassignMachineFromUser(data.id)}
              >
                <Tooltip title="Unassign PC">
                  <Button size="small" type="text" danger icon={<DisconnectOutlined />} />
                </Tooltip>
              </Popconfirm>
            </Space>
          ) : (
            <Tag color="default">Unassigned</Tag>
          ),
      },
      {
        headerName: "Tracker Version",
        field: "appVersion",
        width: 125,
        cellRenderer: ({ value, data }) =>
          data.machineId && value ? (
            <Tag color="cyan" style={{ fontFamily: "monospace", margin: 0, fontWeight: 600 }}>
              v{String(value).replace(/^v/i, "")}
            </Tag>
          ) : (
            <Tag color="default" style={{ margin: 0 }}>—</Tag>
          ),
      },
      {
        headerName: "Logout Lock",
        field: "logoutProtected",
        width: 118,
        cellRenderer: ({ data }) => (
          <Switch
            size="small"
            checked={data.logoutProtected !== false}
            checkedChildren={<span><LockOutlined /> Lock</span>}
            unCheckedChildren={<span><UnlockOutlined /> Free</span>}
            onChange={async (checked) => {
              await updateUserPolicy(data.id, { logoutProtected: checked });
              api.success({
                message: checked ? "Logout Locked" : "Logout Unlocked",
                description: `${data.name}'s tracker ${checked ? "now requires Admin password to logout." : "can now logout without Admin password."}`,
                duration: 3,
              });
            }}
          />
        ),
      },
      {
        headerName: "Action Modes",
        field: "actionModes",
        width: 155,
        cellRenderer: ({ data }) => {
          const am = data.actionModes || {};
          const askCount = [am.periodic_screenshot, am.instant_screenshot, am.live_screen, am.voice_call, am.remote_listen].filter((m) => m === "ask").length;
          return (
            <Button size="small" icon={<SettingOutlined />} onClick={() => openActionModesModal(data)}>
              {askCount > 0 ? `Modes (${askCount} Ask)` : "Action Modes"}
            </Button>
          );
        },
      },
      {
        headerName: "IP Policy",
        width: 125,
        cellRenderer: ({ data }) => (
          <Button size="small" icon={<GlobalOutlined />} onClick={() => openIpModal(data)}>
            {data.ipPolicy?.mode === "wfh_anywhere" ? "WFH" : "Office IP"}
          </Button>
        ),
      },
      {
        headerName: "Actions",
        minWidth: 410,
        pinned: "right",
        sortable: false,
        filter: false,
        cellRenderer: ({ data }) => {
          const isActive = data.runnerStatus === "active_socket";
          const isStandby = data.runnerStatus === "standby_polling";
          const pending = pendingAuthActions?.[data.id];

          return (
            <Space size={5}>
              <Tooltip title="Screenshot Archive">
                <Button
                  size="small"
                  type="primary"
                  icon={<PictureOutlined />}
                  onClick={() => {
                    setArchiveDateRange(null);
                    setArchiveUserId(data.id);
                    setSelectedShotIds([]);
                  }}
                />
              </Tooltip>
              <Tooltip title="View User Activity">
                <Button
                  size="small"
                  style={{ background: "#0ea5e9", borderColor: "#0ea5e9", color: "#fff" }}
                  icon={<LineChartOutlined />}
                  onClick={() => router.visit(`/user-activity/${data.id}`)}
                />
              </Tooltip>
              <Tooltip title={isActive ? "Take Instant Screenshot Now" : "Tracker not active"}>
                <Button
                  size="small"
                  style={isActive ? { background: "#f59e0b", borderColor: "#f59e0b", color: "#fff", fontWeight: 600 } : undefined}
                  icon={<CameraOutlined />}
                  loading={capturingUserId === data.id}
                  disabled={!isActive || capturingUserId === data.id}
                  onClick={() => handleCapture(data)}
                >
                  Instant
                </Button>
              </Tooltip>
              <Tooltip title={isActive ? "Live Screen" : "Tracker not active"}>
                <Button size="small" type="primary" ghost icon={<VideoCameraOutlined />} disabled={!isActive} onClick={() => openLiveView(data)} />
              </Tooltip>
              <Tooltip title={isActive ? "Direct Voice Talk (2-Way)" : "Tracker not active"}>
                <Button
                  size="small"
                  style={isActive ? { background: "#16a34a", borderColor: "#16a34a", color: "#fff" } : undefined}
                  icon={<PhoneOutlined />}
                  disabled={!isActive}
                  onClick={() => startVoiceCall(data)}
                />
              </Tooltip>
              <Tooltip title={isActive ? "Listen to User (1-Way Audio — Lights Up Header Mic Icon)" : "Tracker not active"}>
                <Button
                  size="small"
                  style={isActive ? { background: "#7c3aed", borderColor: "#7c3aed", color: "#fff" } : undefined}
                  icon={<AudioOutlined />}
                  disabled={!isActive}
                  onClick={() => startListenMode(data)}
                />
              </Tooltip>

              {isActive ? (
                <Popconfirm
                  title={`Force Logout ${data.name}?`}
                  onConfirm={() => remoteLogoutDevice(data.id)}
                  okButtonProps={{ danger: true }}
                  disabled={!!pending}
                >
                  <Button size="small" danger icon={<LogoutOutlined />} loading={pending === "logging_out"} disabled={!!pending}>
                    Logout
                  </Button>
                </Popconfirm>
              ) : isStandby ? (
                <Button
                  size="small"
                  type="primary"
                  style={!pending && loggingInUserId !== data.id ? { background: "#16a34a", borderColor: "#16a34a" } : undefined}
                  icon={<LoginOutlined />}
                  loading={pending === "logging_in" || loggingInUserId === data.id}
                  disabled={!!pending || loggingInUserId === data.id}
                  onClick={() => handleRemoteLogin(data)}
                >
                  Remote Login
                </Button>
              ) : (
                <Button size="small" disabled>
                  No PC
                </Button>
              )}
            </Space>
          );
        },
      },
    ],
    [pendingAuthActions, capturingUserId, loggingInUserId, updateUserPolicy, remoteLogoutDevice, handleRemoteLogin, unassignMachineFromUser, openLiveView, startVoiceCall, startListenMode]
  );

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14, padding: 12 }}>
      {contextHolder}
      <Card style={{ borderRadius: 12 }} styles={{ body: { padding: "14px 18px" } }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12 }}>
          <div>
            <h2 style={{ margin: 0, fontSize: 18, fontWeight: 700 }}>User Tracking & Live Control</h2>
            <div style={{ fontSize: 12, color: "#64748b", marginTop: 2 }}>
              100% Ably Live Presence · Remote Login / Force Logout · Show/Hide UI · Direct Voice Talk & IP Policies
            </div>
          </div>
          <Space wrap>
            <Input
              placeholder="Quick search employees or PC ID..."
              value={quickFilter}
              onChange={(e) => setQuickFilter(e.target.value)}
              allowClear
              style={{ width: 230 }}
            />
            <Button icon={<SettingOutlined />} onClick={() => setSettingsModalOpen(true)}>
              Tracker Settings
            </Button>
          </Space>
        </div>
      </Card>

      <Card style={{ borderRadius: 12 }} styles={{ body: { padding: 12 } }}>
        <div style={{ width: "100%", height: 560 }}>
          <AgGridReact
            theme={gridTheme}
            rowData={users}
            columnDefs={cols}
            quickFilterText={quickFilter}
            defaultColDef={{ sortable: true, resizable: true, filter: true }}
            pagination
            paginationPageSize={15}
            animateRows
          />
        </div>
      </Card>

      {/* Bigger 92vw Screenshot Archive Modal with In-Modal Employee Switcher, Date Filter & Select All */}
      <Modal
        open={Boolean(archiveUser)}
        onCancel={() => setArchiveUserId(null)}
        footer={null}
        width="92vw"
        centered
        title={
          <Space wrap>
            <PictureOutlined style={{ color: "#1677ff" }} />
            <span>Screenshot Archive</span>
            <Select
              showSearch
              optionFilterProp="label"
              value={archiveUserId}
              onChange={(id) => {
                setArchiveUserId(id);
                setSelectedShotIds([]);
              }}
              style={{ width: 220 }}
              options={users.map((u) => ({ label: `${u.name} (${u.department})`, value: u.id }))}
            />
            <RangePicker
              size="small"
              value={archiveDateRange}
              onChange={(vals) => setArchiveDateRange(vals)}
              placeholder={["From date", "To date"]}
              allowClear
            />
            {archiveShots.length > 0 && (
              <Button
                size="small"
                icon={<CheckSquareOutlined />}
                onClick={() => {
                  const allSelected = selectedShotIds.length === archiveShots.length && archiveShots.length > 0;
                  setSelectedShotIds(allSelected ? [] : archiveShots.map((s) => s.id));
                }}
              >
                {selectedShotIds.length === archiveShots.length && archiveShots.length > 0
                  ? "Deselect All"
                  : `Select All (${archiveShots.length})`}
              </Button>
            )}
            {archiveTotal > 0 && (
              <Tag color="blue" style={{ margin: 0 }}>
                Showing {archiveShots.length} of {archiveTotal}
              </Tag>
            )}
            {selectedShotIds.length > 0 && (
              <Popconfirm
                title={`Delete ${selectedShotIds.length} selected screenshot(s) from Google Drive & Local Disk?`}
                okButtonProps={{ danger: true }}
                onConfirm={async () => {
                  setArchiveDeleting(true);
                  try {
                    const res = await deleteScreenshots(selectedShotIds);
                    setArchiveShots((prev) => prev.filter((s) => !selectedShotIds.includes(s.id)));
                    setArchiveTotal((prev) => Math.max(0, prev - selectedShotIds.length));
                    setSelectedShotIds([]);
                    api.success({
                      message: "Screenshots Deleted",
                      description: `Deleted ${res?.deleted ?? selectedShotIds.length} screenshot(s) from database & storage.`,
                    });
                  } catch (e) {
                    api.error({ message: "Delete Failed", description: e.response?.data?.message || e.message });
                  } finally {
                    setArchiveDeleting(false);
                  }
                }}
              >
                <Button size="small" danger loading={archiveDeleting} icon={<DeleteOutlined />}>
                  Delete ({selectedShotIds.length})
                </Button>
              </Popconfirm>
            )}
          </Space>
        }
      >
        {archiveLoading && archiveShots.length === 0 ? (
          <div style={{ textAlign: "center", padding: 56 }}>
            <Spin size="large" />
          </div>
        ) : archiveShots.length === 0 ? (
          <Empty description="No screenshots found for this employee" style={{ padding: 48 }} />
        ) : (
          <div style={{ maxHeight: "74vh", overflowY: "auto" }}>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(230px, 1fr))", gap: 12 }}>
              {archiveShots.map((s, idx) => (
                <div
                  key={s.id}
                  style={{
                    border: selectedShotIds.includes(s.id) ? "2px solid #1677ff" : "1px solid #e2e8f0",
                    borderRadius: 10,
                    overflow: "hidden",
                    background: "#fff",
                  }}
                >
                  <div style={{ position: "relative", height: 145, background: "#0f172a", cursor: "pointer" }}>
                    <img
                      src={s.imageUrl}
                      alt={s.app}
                      onClick={() => {
                        setLightboxIdx(idx);
                        setLightboxOpen(true);
                      }}
                      style={{ width: "100%", height: "100%", objectFit: "cover", filter: s.blurred ? "blur(8px)" : "none" }}
                    />
                    <Checkbox
                      checked={selectedShotIds.includes(s.id)}
                      onChange={(e) =>
                        setSelectedShotIds((prev) => (e.target.checked ? [...prev, s.id] : prev.filter((x) => x !== s.id)))
                      }
                      style={{ position: "absolute", top: 6, left: 8 }}
                    />
                  </div>
                  <div style={{ padding: "8px 10px", fontSize: 11 }}>
                    <div style={{ fontWeight: 700 }}>{s.app}</div>
                    <div style={{ color: "#64748b" }}>{s.capturedAt ? dayjs(s.capturedAt).format("MMM D, hh:mm:ss A") : "—"}</div>
                  </div>
                </div>
              ))}
            </div>
            {archiveHasMore && (
              <div style={{ textAlign: "center", padding: "14px 0 4px" }}>
                <Button
                  loading={archiveLoading}
                  onClick={() => fetchArchiveShots(archiveUserId, archivePage + 1, archiveDateRange, true)}
                >
                  Load More Screenshots
                </Button>
              </div>
            )}
          </div>
        )}
      </Modal>

      <ScreenshotLightbox
        open={lightboxOpen}
        screenshots={archiveShots}
        index={lightboxIdx}
        onClose={() => setLightboxOpen(false)}
        onIndexChange={setLightboxIdx}
        onDelete={async (id) => {
          await deleteScreenshots([id]);
          setArchiveShots((prev) => prev.filter((s) => s.id !== id));
          setArchiveTotal((prev) => Math.max(0, prev - 1));
          api.success({ message: "Screenshot Deleted" });
          if (archiveShots.length <= 1) setLightboxOpen(false);
        }}
      />

      {/* Instant Captured Screenshot Popup */}
      <Modal
        open={Boolean(capturedPreview)}
        onCancel={() => setCapturedPreview(null)}
        width={900}
        centered
        title={
          capturedPreview ? (
            <Space wrap>
              <CameraOutlined style={{ color: "#1677ff" }} />
              <span>Captured Screenshot — {capturedPreview.user.name}</span>
              <Tag color="geekblue">{capturedPreview.user.machineId}</Tag>
              {capturedPreview.shot?.capturedAt && <Tag>{dayjs(capturedPreview.shot.capturedAt).format("MMM D, hh:mm:ss A")}</Tag>}
            </Space>
          ) : null
        }
        footer={
          capturedPreview
            ? [
                <Button
                  key="archive"
                  icon={<PictureOutlined />}
                  onClick={() => {
                    const uid = capturedPreview.user.id;
                    setCapturedPreview(null);
                    setArchiveUserId(uid);
                  }}
                >
                  Open Full Archive
                </Button>,
                <Button key="close" type="primary" onClick={() => setCapturedPreview(null)}>
                  Close
                </Button>,
              ]
            : null
        }
      >
        {capturedPreview?.shot && (
          <div style={{ textAlign: "center", background: "#0f172a", borderRadius: 10, padding: 8 }}>
            <img
              src={capturedPreview.shot.imageUrl}
              alt={capturedPreview.user.name}
              style={{ maxWidth: "100%", maxHeight: "72vh", borderRadius: 6, objectFit: "contain" }}
            />
          </div>
        )}
      </Modal>

      {/* Per-User Action Modes, Standalone Interval & Audio Control Modal */}
      <Modal
        open={Boolean(modesModalUser)}
        onCancel={() => setModesModalUser(null)}
        onOk={saveActionModesModal}
        confirmLoading={savingModes}
        okText="Save & Push Live"
        width={560}
        centered
        styles={{ body: { padding: "8px 0" } }}
        title={`Device & Action Settings — ${modesModalUser?.name || ""}`}
      >
        <style>{`
          .tracker-modal-simplebar .simplebar-scrollbar::before {
            border-radius: 0 !important;
            opacity: 0.55 !important;
          }
          .tracker-modal-simplebar .simplebar-track.simplebar-vertical {
            width: 8px;
            background: #f1f5f9;
          }
        `}</style>
        <SimpleBar
          className="tracker-modal-simplebar"
          autoHide={false}
          style={{ maxHeight: "65vh", paddingRight: 14 }}
        >
        <div style={{ display: "flex", flexDirection: "column", gap: 14, paddingTop: 6 }}>
          {/* Allow / Lock Take Break Button */}
          <div style={{ background: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: 10, padding: 12, display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
            <div>
              <div style={{ fontWeight: 600 }}>Allow "Take Break" (Pause Tracking)</div>
              <div style={{ fontSize: 11, color: "#64748b" }}>
                Turn OFF to hide the Take Break button so this employee cannot pause screenshots.
              </div>
            </div>
            <Switch
              checked={modesDraft.allow_break !== false}
              checkedChildren="Allowed"
              unCheckedChildren="Locked"
              onChange={(checked) => setModesDraft((p) => ({ ...p, allow_break: checked }))}
            />
          </div>

          {/* Standalone Auto-Screenshot Interval */}
          <div style={{ background: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: 10, padding: 12 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
              <span style={{ fontWeight: 600 }}>Auto-Screenshot Interval (Standalone)</span>
              <Tag color={modesDraft.screenshot_interval_override ? "blue" : "default"} style={{ margin: 0 }}>
                {modesDraft.screenshot_interval_override
                  ? `Custom: ${modesDraft.screenshot_interval_override}s`
                  : `Inherits Global (${trackerSettings?.screenshotInterval || 120}s)`}
              </Tag>
            </div>
            <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
              <InputNumber
                min={15}
                max={3600}
                style={{ flex: 1 }}
                placeholder={`Leave empty to inherit Global (${trackerSettings?.screenshotInterval || 120}s)`}
                value={modesDraft.screenshot_interval_override}
                onChange={(v) => setModesDraft((p) => ({ ...p, screenshot_interval_override: v ?? null }))}
                addonAfter="sec"
              />
              {modesDraft.screenshot_interval_override !== null && modesDraft.screenshot_interval_override !== undefined && (
                <Button
                  size="small"
                  onClick={() => setModesDraft((p) => ({ ...p, screenshot_interval_override: null }))}
                >
                  Use Global
                </Button>
              )}
            </div>
            <div style={{ fontSize: 11, color: "#64748b", marginTop: 4 }}>
              Set a custom interval (15–3600s) for this employee, or leave blank to inherit the Global interval automatically.
            </div>
          </div>

          {/* Audio & Microphone Diagnostics + Remote Device Control */}
          <div style={{ background: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: 10, padding: 12 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
              <span style={{ fontWeight: 600 }}>Microphone &amp; Speaker Control</span>
              {(() => {
                const ai = modesModalUser?.audioInfo;
                if (!ai) return <Tag color="default" style={{ margin: 0 }}>Awaiting PC Sync</Tag>;
                if (ai.mic_status === "ok") {
                  return <Tag color="green" style={{ margin: 0 }}>Mic OK: {ai.active_input || "Active"}</Tag>;
                }
                if (ai.mic_status === "muted_or_privacy_blocked") {
                  return <Tag color="orange" style={{ margin: 0 }}>Muted / Win Privacy Blocked</Tag>;
                }
                if (ai.mic_status === "no_mic") {
                  return <Tag color="red" style={{ margin: 0 }}>No Mic Detected</Tag>;
                }
                return <Tag color="red" style={{ margin: 0 }}>Mic Error</Tag>;
              })()}
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <div>
                <div style={{ fontSize: 12, fontWeight: 600, color: "#475569", marginBottom: 4 }}>
                  Microphone Input Device
                </div>
                <Select
                  style={{ width: "100%" }}
                  value={modesDraft.preferred_input_device || "auto"}
                  onChange={(v) => setModesDraft((p) => ({ ...p, preferred_input_device: v }))}
                  options={[
                    { label: "Auto (Plugged Headset/USB → Default Internal Mic)", value: "auto" },
                    ...((modesModalUser?.audioInfo?.input_devices || []).map((name) => ({
                      label: name,
                      value: name,
                    }))),
                  ]}
                />
              </div>
              <div>
                <div style={{ fontSize: 12, fontWeight: 600, color: "#475569", marginBottom: 4 }}>
                  Speaker Output Device
                </div>
                <Select
                  style={{ width: "100%" }}
                  value={modesDraft.preferred_output_device || "auto"}
                  onChange={(v) => setModesDraft((p) => ({ ...p, preferred_output_device: v }))}
                  options={[
                    { label: "Auto (Windows Default Speaker)", value: "auto" },
                    ...((modesModalUser?.audioInfo?.output_devices || []).map((name) => ({
                      label: name,
                      value: name,
                    }))),
                  ]}
                />
              </div>
            </div>
          </div>

          <div>
            <div style={{ fontWeight: 600, marginBottom: 4 }}>Periodic Screenshots (Auto Interval)</div>
            <Select
              style={{ width: "100%" }}
              value={modesDraft.periodic_screenshot}
              onChange={(v) => setModesDraft((p) => ({ ...p, periodic_screenshot: v }))}
              options={[
                { label: "Silent (Default — no popup toast)", value: "silent" },
                { label: "Notify (3-second corner toast)", value: "notify" },
                { label: "Ask (Prompt employee Yes/No)", value: "ask" },
              ]}
            />
          </div>
          <div>
            <div style={{ fontWeight: 600, marginBottom: 4 }}>Instant Screenshots (Admin Priority Capture)</div>
            <Select
              style={{ width: "100%" }}
              value={modesDraft.instant_screenshot}
              onChange={(v) => setModesDraft((p) => ({ ...p, instant_screenshot: v }))}
              options={[
                { label: "Silent (Default — no popup toast)", value: "silent" },
                { label: "Notify (3-second corner toast)", value: "notify" },
                { label: "Ask (Prompt employee Yes/No)", value: "ask" },
              ]}
            />
          </div>
          <div>
            <div style={{ fontWeight: 600, marginBottom: 4 }}>Live Screen Viewing</div>
            <Select
              style={{ width: "100%" }}
              value={modesDraft.live_screen}
              onChange={(v) => setModesDraft((p) => ({ ...p, live_screen: v }))}
              options={[
                { label: "Silent (Default — no popup toast)", value: "silent" },
                { label: "Notify (3.5-second corner toast)", value: "notify" },
                { label: "Ask (Prompt employee before viewing)", value: "ask" },
              ]}
            />
          </div>
          <div>
            <div style={{ fontWeight: 600, marginBottom: 4 }}>Direct Voice Talk (2-Way Call)</div>
            <Select
              style={{ width: "100%" }}
              value={modesDraft.voice_call}
              onChange={(v) => setModesDraft((p) => ({ ...p, voice_call: v }))}
              options={[
                { label: "Silent (Default — auto-connects silently)", value: "silent" },
                { label: "Notify (Auto-connects with visible Call bar + Header 🎙)", value: "notify" },
                { label: "Ask (Rings & prompts employee to accept)", value: "ask" },
              ]}
            />
          </div>
          <div>
            <div style={{ fontWeight: 600, marginBottom: 4 }}>Remote Listen (1-Way Audio)</div>
            <Select
              style={{ width: "100%" }}
              value={modesDraft.remote_listen}
              onChange={(v) => setModesDraft((p) => ({ ...p, remote_listen: v }))}
              options={[
                { label: "Silent (Default — auto-connects silently)", value: "silent" },
                { label: "Notify (Auto-connects & lights up Header 🎙 icon)", value: "notify" },
                { label: "Ask (Prompts employee to accept first)", value: "ask" },
              ]}
            />
          </div>
        </div>
        </SimpleBar>
      </Modal>

      {/* Per-User IP Policy Modal */}
      <Modal
        open={Boolean(ipModalUser)}
        onCancel={() => setIpModalUser(null)}
        onOk={handleSaveIpPolicy}
        okText="Save & Push Policy"
        title={`IP Policy — ${ipModalUser?.name || ""}`}
      >
        <Space direction="vertical" style={{ width: "100%" }} size={12}>
          <Select
            style={{ width: "100%" }}
            value={ipDraft.mode}
            onChange={(mode) => setIpDraft((p) => ({ ...p, mode }))}
            options={[
              { label: "Global Office IPs Only", value: "office_only" },
              { label: "Global Office IPs + Custom User IPs", value: "global_plus_custom" },
              { label: "Custom User IPs Only", value: "custom_only" },
              { label: "Work From Home (Allow Any IP)", value: "wfh_anywhere" },
            ]}
          />
          {["global_plus_custom", "custom_only"].includes(ipDraft.mode) && (
            <>
              <Space.Compact style={{ width: "100%" }}>
                <Input placeholder="e.g. 182.185.44.10" value={userIpInput} onChange={(e) => setUserIpInput(e.target.value)} />
                <Button
                  icon={<PlusOutlined />}
                  onClick={() => {
                    const v = userIpInput.trim();
                    if (v && !ipDraft.userAllowedIps.includes(v)) {
                      setIpDraft((p) => ({ ...p, userAllowedIps: [...p.userAllowedIps, v] }));
                      setUserIpInput("");
                    }
                  }}
                >
                  Add
                </Button>
              </Space.Compact>
              <Space wrap>
                {ipDraft.userAllowedIps.map((ip) => (
                  <Tag
                    key={ip}
                    color="blue"
                    closable
                    onClose={() => setIpDraft((p) => ({ ...p, userAllowedIps: p.userAllowedIps.filter((x) => x !== ip) }))}
                  >
                    {ip}
                  </Tag>
                ))}
              </Space>
            </>
          )}
        </Space>
      </Modal>
    </div>
  );
};

export default UserTracking;
