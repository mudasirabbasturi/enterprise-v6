import React, { useEffect, useState } from "react";
import { Modal, Form, Input, InputNumber, Select, Switch, Button, Space, Tag, Tabs, Row, Col, Upload, Popconfirm, notification } from "antd";
import {
  SettingOutlined,
  GlobalOutlined,
  LockOutlined,
  PlusOutlined,
  SafetyOutlined,
  PhoneOutlined,
  CloudDownloadOutlined,
  RocketOutlined,
  KeyOutlined,
  UploadOutlined,
  HddOutlined,
  BellOutlined,
  DeleteOutlined,
} from "@ant-design/icons";
import { useTrackerRealtime } from "./TrackerRealtimeContext";

const TrackerSettingsModal = () => {
  const {
    settingsModalOpen,
    setSettingsModalOpen,
    trackerSettings,
    updateTrackerSettings,
    releases,
    publishTrackerRelease,
    uploadTrackerReleaseChunked,
    pushTrackerUpdate,
    deleteTrackerRelease,
  } = useTrackerRealtime();

  const [api, contextHolder] = notification.useNotification();
  const [form] = Form.useForm();
  const [saving, setSaving] = useState(false);
  const [ipInput, setIpInput] = useState("");
  const [allowedIPs, setAllowedIPs] = useState([]);
  const [sensitiveInput, setSensitiveInput] = useState("");
  const [sensitiveApps, setSensitiveApps] = useState([]);
  const [relDraft, setRelDraft] = useState({ version: "", package_type: "exe", download_url: "", sha256: "", release_notes: "", update_mode: "notify" });
  const [releaseFile, setReleaseFile] = useState(null);
  const [publishingRel, setPublishingRel] = useState(false);
  const [uploadPct, setUploadPct] = useState(0);
  const [pushingRelId, setPushingRelId] = useState(null);
  const [deletingRelId, setDeletingRelId] = useState(null);

  useEffect(() => {
    if (settingsModalOpen) {
      setAllowedIPs(trackerSettings.allowedIPs || []);
      setSensitiveApps(trackerSettings.sensitiveApps || []);
      setIpInput("");
      setSensitiveInput("");
      setReleaseFile(null);
      form.setFieldsValue(trackerSettings);
    }
  }, [settingsModalOpen, trackerSettings, form]);

  const handleFinish = async (values) => {
    setSaving(true);
    try {
      await updateTrackerSettings({
        ...trackerSettings,
        ...values,
        allowedIPs,
        sensitiveApps,
      });
      api.success({
        message: "Enterprise Tracker Settings Saved",
        description: "Pushed live to all connected employee PCs.",
      });
      setSettingsModalOpen(false);
    } catch (err) {
      api.error({ message: "Save Failed", description: err.response?.data?.message || err.message });
    } finally {
      setSaving(false);
    }
  };

  const handlePublishRelease = async () => {
    if (!relDraft.version.trim()) {
      api.warning({ message: "Version Required", description: "Please enter a version number (e.g. 3.2.4)." });
      return;
    }
    if (!releaseFile && !relDraft.download_url.trim()) {
      api.warning({
        message: "Package Required",
        description: "Select an .exe / .zip installer file from your PC or enter a Download URL.",
      });
      return;
    }
    setPublishingRel(true);
    setUploadPct(0);
    try {
      let res;
      if (releaseFile) {
        res = await uploadTrackerReleaseChunked({
          file: releaseFile,
          version: relDraft.version.trim(),
          packageType: relDraft.package_type,
          sha256: relDraft.sha256.trim(),
          releaseNotes: relDraft.release_notes.trim(),
          updateMode: relDraft.update_mode,
          onProgress: (pct) => setUploadPct(pct),
        });
      } else {
        res = await publishTrackerRelease({
          version: relDraft.version.trim(),
          package_type: relDraft.package_type,
          download_url: relDraft.download_url.trim(),
          sha256: relDraft.sha256.trim() || undefined,
          release_notes: relDraft.release_notes.trim() || undefined,
          update_mode: relDraft.update_mode,
        });
      }

      setRelDraft({ version: "", package_type: "exe", download_url: "", sha256: "", release_notes: "", update_mode: "notify" });
      setReleaseFile(null);
      setUploadPct(0);

      if (res?.pushed) {
        const isForce = res.update_mode === "force";
        api.success({
          message: isForce
            ? `Release v${res.release?.version || relDraft.version} Force-Install Sent`
            : `Release v${res.release?.version || relDraft.version} Published & Notified`,
          description: isForce
            ? `Force install via Ably: ${res.ably_delivered} PC(s) · Queued for offline PCs: ${res.queued_for_poll} PC(s).`
            : `Install Update button shown via Ably on ${res.ably_delivered} online PC(s). Offline PCs will see it on restart.`,
          duration: 6,
        });
      } else {
        api.success({ message: "Tracker Release Saved", description: "Ready to notify or force-install anytime from the list below." });
      }
    } catch (err) {
      api.error({ message: "Publish Failed", description: err.response?.data?.message || err.message });
    } finally {
      setPublishingRel(false);
    }
  };

  const handlePushUpdateAll = async (releaseId, mode = "notify") => {
    setPushingRelId(`${releaseId || "latest"}:${mode}`);
    try {
      const res = await pushTrackerUpdate({ releaseId, machineId: "all", mode });
      api.success({
        message: mode === "force" ? `Force Install v${res.version} Dispatched` : `Update v${res.version} Notification Sent`,
        description:
          mode === "force"
            ? `Ably Live: ${res.ably_delivered} PC(s) · Queued for offline PCs: ${res.queued_for_poll} PC(s).`
            : `Install Update button shown on ${res.ably_delivered} online PC(s). Offline PCs will see it on restart.`,
      });
    } catch (err) {
      api.error({ message: "Push Update Failed", description: err.response?.data?.message || err.message });
    } finally {
      setPushingRelId(null);
    }
  };

  const handleDeleteRelease = async (release) => {
    setDeletingRelId(release.id);
    try {
      const res = await deleteTrackerRelease(release.id);
      api.success({
        message: `Release v${release.version} Deleted`,
        description: res?.deleted_file ? "Removed from database and server storage." : "Removed from release history.",
      });
    } catch (err) {
      api.error({ message: "Delete Failed", description: err.response?.data?.message || err.message });
    } finally {
      setDeletingRelId(null);
    }
  };

  return (
    <>
      {contextHolder}
      <Modal
        open={settingsModalOpen}
        onCancel={() => setSettingsModalOpen(false)}
        onOk={() => form.submit()}
        okText="Save & Push to All PCs"
        confirmLoading={saving}
        width={820}
        centered
        destroyOnClose
        style={{ top: "2.5vh", paddingBottom: 0 }}
        styles={{
          content: {
            height: "95vh",
            maxHeight: "95vh",
            display: "flex",
            flexDirection: "column",
            padding: "18px 22px",
          },
          header: { flexShrink: 0, marginBottom: 8 },
          body: { flex: 1, minHeight: 0, overflowY: "auto", paddingRight: 6 },
          footer: { flexShrink: 0, marginTop: 10 },
        }}
        title={
          <Space>
            <SettingOutlined style={{ color: "#1677ff" }} />
            <span style={{ fontWeight: 700 }}>Enterprise Tracker Settings, Storage, Ably & Updater</span>
          </Space>
        }
      >
      <Form form={form} layout="vertical" onFinish={handleFinish} style={{ marginTop: 8 }}>
        <Tabs
          items={[
            {
              key: "general",
              label: (
                <Space size={6}>
                  <SafetyOutlined />
                  <span>Capture</span>
                </Space>
              ),
              children: (
                <>
                  <Row gutter={12}>
                    <Col xs={24} sm={12}>
                      <Form.Item label="Screenshot Interval (Sec)" name="screenshotInterval">
                        <InputNumber min={15} max={1800} addonAfter="sec" style={{ width: "100%" }} />
                      </Form.Item>
                    </Col>
                    <Col xs={24} sm={12}>
                      <Form.Item label="Standby Runner Poll (Sec)" name="standbyPollIntervalSec">
                        <InputNumber min={10} max={300} addonAfter="sec" style={{ width: "100%" }} />
                      </Form.Item>
                    </Col>
                    <Col xs={24} sm={12}>
                      <Form.Item label="WebP Quality (%)" name="webpQuality">
                        <InputNumber min={30} max={100} addonAfter="%" style={{ width: "100%" }} />
                      </Form.Item>
                    </Col>
                    <Col xs={24} sm={12}>
                      <Form.Item label="Default Multi-Monitor Mode" name="multiMonitorMode">
                        <Select
                          options={[
                            { label: "Combined Single Image", value: "combined" },
                            { label: "Separate per Monitor", value: "separate" },
                          ]}
                        />
                      </Form.Item>
                    </Col>
                    <Col xs={24} sm={12}>
                      <Form.Item label="Idle Threshold (mins)" name="idleThresholdMins">
                        <InputNumber min={1} max={30} addonAfter="min" style={{ width: "100%" }} />
                      </Form.Item>
                    </Col>
                    <Col xs={24} sm={12}>
                      <Form.Item label="Break Threshold (mins)" name="breakThresholdMins">
                        <InputNumber min={5} max={60} addonAfter="min" style={{ width: "100%" }} />
                      </Form.Item>
                    </Col>
                    <Col xs={24}>
                      <Form.Item
                        label={
                          <Space size={6}>
                            <HddOutlined />
                            <span>Screenshot Storage Destination</span>
                          </Space>
                        }
                        name="screenshotStorage"
                        tooltip="Auto-Fallback checks Google Drive remaining quota and saves to your local server folder automatically if Drive is full or unconfigured."
                      >
                        <Select
                          options={[
                            {
                              label: "Google Drive (Auto-Fallback to Local Folder if Drive Full)",
                              value: "google_drive_fallback",
                            },
                            {
                              label: "Local Server Folder Only (public/uploads/screenshots)",
                              value: "local",
                            },
                          ]}
                        />
                      </Form.Item>
                    </Col>
                  </Row>
                  <Form.Item label="Smart Screen Deduplication" name="deduplicationEnabled" valuePropName="checked">
                    <Switch />
                  </Form.Item>
                </>
              ),
            },
            {
              key: "ip",
              label: (
                <Space size={6}>
                  <GlobalOutlined />
                  <span>IP Policy</span>
                </Space>
              ),
              children: (
                <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                  <Space.Compact style={{ width: "100%" }}>
                    <Input
                      placeholder="e.g. 203.99.180.14"
                      value={ipInput}
                      onChange={(e) => setIpInput(e.target.value)}
                      onPressEnter={(e) => {
                        e.preventDefault();
                        const v = ipInput.trim();
                        if (v && !allowedIPs.includes(v)) {
                          setAllowedIPs([...allowedIPs, v]);
                          setIpInput("");
                        }
                      }}
                    />
                    <Button
                      icon={<PlusOutlined />}
                      onClick={() => {
                        const v = ipInput.trim();
                        if (v && !allowedIPs.includes(v)) {
                          setAllowedIPs([...allowedIPs, v]);
                          setIpInput("");
                        }
                      }}
                    >
                      Add IP
                    </Button>
                  </Space.Compact>
                  <Space wrap>
                    {allowedIPs.length === 0 ? (
                      <span style={{ fontSize: 12, color: "#94a3b8" }}>No global IPs configured (all IPs allowed).</span>
                    ) : (
                      allowedIPs.map((ip) => (
                        <Tag key={ip} color="blue" closable onClose={() => setAllowedIPs(allowedIPs.filter((x) => x !== ip))}>
                          {ip}
                        </Tag>
                      ))
                    )}
                  </Space>
                </div>
              ),
            },
            {
              key: "voice",
              label: (
                <Space size={6}>
                  <PhoneOutlined />
                  <span>Voice Calls</span>
                </Space>
              ),
              children: (
                <>
                  <Form.Item
                    label="Direct Voice Call Mode"
                    name="callMode"
                    tooltip="Controls whether Admin direct voice calls connect instantly or ring for employee acceptance."
                  >
                    <Select
                      options={[
                        { label: "Auto-Connect (Instant Talk)", value: "auto_connect" },
                        { label: "Ring to Accept (Ask Employee)", value: "ring_to_accept" },
                      ]}
                    />
                  </Form.Item>
                </>
              ),
            },
            {
              key: "notifications",
              label: (
                <Space size={6}>
                  <BellOutlined />
                  <span>Notifications</span>
                </Space>
              ),
              children: (
                <>
                  <Form.Item
                    label="Auto-Delete PC Notifications After (Days)"
                    name="notificationRetentionDays"
                    tooltip="Automatically purges expired company notifications from employee PCs after this many days."
                  >
                    <InputNumber min={1} max={365} addonAfter="days" style={{ width: "100%" }} />
                  </Form.Item>
                  <Row gutter={12}>
                    <Col span={12}>
                      <Form.Item label="Notification Sound" name="notificationSoundEnabled" valuePropName="checked">
                        <Switch checkedChildren="Sound ON" unCheckedChildren="Muted" />
                      </Form.Item>
                    </Col>
                    <Col span={12}>
                      <Form.Item label="Default Sound Preset" name="notificationSound">
                        <Select
                          options={[
                            { label: "Chime (Default)", value: "chime" },
                            { label: "Subtle Tone", value: "subtle" },
                            { label: "Urgent Double Beep", value: "urgent" },
                            { label: "Muted", value: "muted" },
                          ]}
                        />
                      </Form.Item>
                    </Col>
                  </Row>
                </>
              ),
            },
            {
              key: "security",
              label: (
                <Space size={6}>
                  <LockOutlined />
                  <span>Security & Ably</span>
                </Space>
              ),
              children: (
                <>
                  <Form.Item
                    label="Ably API Key (Tracker Realtime — Separate from Pusher)"
                    name="ablyApiKey"
                    tooltip="Change your Ably key anytime here without editing .env."
                  >
                    <Input.Password prefix={<KeyOutlined />} placeholder="AppId.KeyId:Secret" />
                  </Form.Item>
                  <Form.Item label="Admin Logout Password" name="adminLogoutPassword">
                    <Input.Password />
                  </Form.Item>
                  <div style={{ fontWeight: 600, fontSize: 13, marginBottom: 6 }}>Sensitive Apps (Auto-Pause Capture)</div>
                  <Space.Compact style={{ width: "100%", marginBottom: 8 }}>
                    <Input
                      placeholder="e.g. 1Password, bank.com"
                      value={sensitiveInput}
                      onChange={(e) => setSensitiveInput(e.target.value)}
                    />
                    <Button
                      icon={<PlusOutlined />}
                      onClick={() => {
                        const v = sensitiveInput.trim();
                        if (v && !sensitiveApps.includes(v)) {
                          setSensitiveApps([...sensitiveApps, v]);
                          setSensitiveInput("");
                        }
                      }}
                    >
                      Add
                    </Button>
                  </Space.Compact>
                  <Space wrap>
                    {sensitiveApps.map((app) => (
                      <Tag key={app} color="purple" closable onClose={() => setSensitiveApps(sensitiveApps.filter((x) => x !== app))}>
                        {app}
                      </Tag>
                    ))}
                  </Space>
                </>
              ),
            },
            {
              key: "updater",
              label: (
                <Space size={6}>
                  <CloudDownloadOutlined />
                  <span>Updater & Domain</span>
                </Space>
              ),
              children: (
                <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                  <Form.Item
                    label="Remote API Domain Migration URL (Optional)"
                    name="remoteApiBaseUrl"
                    tooltip="PCs verify /api/ping on the new domain before switching."
                    style={{ marginBottom: 4 }}
                  >
                    <Input placeholder="e.g. https://enterprise.yourdomain.com" />
                  </Form.Item>
                  <div style={{ padding: 14, borderRadius: 10, background: "#f8fafc", border: "1px solid #e2e8f0" }}>
                    <div style={{ fontWeight: 700, fontSize: 13, marginBottom: 10 }}>
                      Upload &amp; Publish New Tracker Release
                    </div>
                    <Row gutter={[10, 10]} align="middle">
                      <Col xs={24} sm={8}>
                        <Input
                          placeholder="Version (e.g. 3.2.4)"
                          value={relDraft.version}
                          onChange={(e) => setRelDraft((p) => ({ ...p, version: e.target.value }))}
                        />
                      </Col>
                      <Col xs={24} sm={8}>
                        <Select
                          style={{ width: "100%" }}
                          value={relDraft.package_type}
                          onChange={(v) => setRelDraft((p) => ({ ...p, package_type: v }))}
                          options={[
                            { label: "EXE Installer (.exe)", value: "exe" },
                            { label: "ZIP Package (.zip)", value: "zip" },
                          ]}
                        />
                      </Col>
                      <Col xs={24} sm={8}>
                        <Upload
                          accept=".exe,.zip"
                          maxCount={1}
                          fileList={releaseFile ? [releaseFile] : []}
                          beforeUpload={(file) => {
                            const ext = file.name.toLowerCase().endsWith(".zip") ? "zip" : "exe";
                            const verMatch = file.name.match(/v?(\d+\.\d+\.\d+)/i);
                            setReleaseFile(file);
                            setRelDraft((p) => ({
                              ...p,
                              package_type: ext,
                              version: p.version.trim() ? p.version : (verMatch ? verMatch[1] : p.version),
                            }));
                            return false;
                          }}
                          onRemove={() => setReleaseFile(null)}
                        >
                          <Button icon={<UploadOutlined />} block>
                            {releaseFile ? "Change File" : "Choose .EXE / .ZIP"}
                          </Button>
                        </Upload>
                      </Col>

                      {!releaseFile && (
                        <>
                          <Col xs={24} sm={14}>
                            <Input
                              placeholder="Or paste Download URL (https://.../Setup.exe or .zip)"
                              value={relDraft.download_url}
                              onChange={(e) => setRelDraft((p) => ({ ...p, download_url: e.target.value }))}
                            />
                          </Col>
                          <Col xs={24} sm={10}>
                            <Input
                              placeholder="SHA-256 (optional)"
                              value={relDraft.sha256}
                              onChange={(e) => setRelDraft((p) => ({ ...p, sha256: e.target.value }))}
                            />
                          </Col>
                        </>
                      )}

                      {releaseFile && (
                        <Col span={24}>
                          <div style={{ fontSize: 12, color: "#0369a1", background: "#e0f2fe", padding: "6px 10px", borderRadius: 6 }}>
                            Selected file: <strong>{releaseFile.name}</strong> ({(releaseFile.size / (1024 * 1024)).toFixed(2)} MB) — SHA-256 will be generated automatically &amp; synced to User Profile Download.
                          </div>
                        </Col>
                      )}

                      <Col xs={24} sm={10}>
                        <Input
                          placeholder="Release notes (optional)"
                          value={relDraft.release_notes}
                          onChange={(e) => setRelDraft((p) => ({ ...p, release_notes: e.target.value }))}
                        />
                      </Col>
                      <Col xs={14} sm={8}>
                        <Select
                          style={{ width: "100%" }}
                          value={relDraft.update_mode}
                          onChange={(v) => setRelDraft((p) => ({ ...p, update_mode: v }))}
                          options={[
                            { label: "Notify PCs (Show Install Btn)", value: "notify" },
                            { label: "Force Install All PCs Now", value: "force" },
                            { label: "Save Only (No Push)", value: "none" },
                          ]}
                        />
                      </Col>
                      <Col xs={10} sm={6}>
                        <Button type="primary" block loading={publishingRel} onClick={handlePublishRelease}>
                          {publishingRel
                            ? uploadPct > 0
                              ? `Uploading ${uploadPct}%`
                              : "Uploading..."
                            : releaseFile
                            ? "Upload & Publish"
                            : "Publish"}
                        </Button>
                      </Col>
                    </Row>
                  </div>
                  <div style={{ display: "flex", flexDirection: "column", gap: 6, maxHeight: 240, overflowY: "auto" }}>
                    {(releases || []).length === 0 ? (
                      <div style={{ fontSize: 12, color: "#94a3b8" }}>No tracker releases published yet.</div>
                    ) : (
                      releases.map((r) => (
                        <div
                          key={r.id}
                          style={{
                            display: "flex",
                            justifyContent: "space-between",
                            alignItems: "center",
                            padding: "8px 10px",
                            borderRadius: 8,
                            border: "1px solid #e2e8f0",
                            background: "#fff",
                          }}
                        >
                          <div>
                            <Space size={6}>
                              <Tag color="geekblue" style={{ margin: 0 }}>
                                v{r.version}
                              </Tag>
                              <Tag style={{ margin: 0 }}>{String(r.package_type || "zip").toUpperCase()}</Tag>
                              {r.sha256 && (
                                <Tag color="green" style={{ margin: 0 }}>
                                  SHA-256
                                </Tag>
                              )}
                            </Space>
                            <div style={{ fontSize: 11, color: "#64748b", marginTop: 2 }}>{r.release_notes || r.download_url}</div>
                          </div>
                          <Space size={6}>
                            <Button
                              size="small"
                              type="primary"
                              icon={<BellOutlined />}
                              loading={pushingRelId === `${r.id}:notify`}
                              onClick={() => handlePushUpdateAll(r.id, "notify")}
                            >
                              Notify PCs
                            </Button>
                            <Popconfirm
                              title={`Force Install v${r.version} on all PCs?`}
                              description="Downloads & restarts online PCs via Ably and queues offline PCs."
                              onConfirm={() => handlePushUpdateAll(r.id, "force")}
                            >
                              <Button
                                size="small"
                                style={{ background: "#f59e0b", borderColor: "#f59e0b", color: "#fff" }}
                                icon={<RocketOutlined />}
                                loading={pushingRelId === `${r.id}:force`}
                              >
                                Force Install
                              </Button>
                            </Popconfirm>
                            <Popconfirm
                              title={`Delete v${r.version}?`}
                              description="Removes this version from release history (and server file if uploaded here)."
                              onConfirm={() => handleDeleteRelease(r)}
                              okButtonProps={{ danger: true }}
                            >
                              <Button
                                size="small"
                                danger
                                icon={<DeleteOutlined />}
                                loading={deletingRelId === r.id}
                              />
                            </Popconfirm>
                          </Space>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              ),
            },
          ]}
        />
      </Form>
    </Modal>
    </>
  );
};

export default TrackerSettingsModal;
