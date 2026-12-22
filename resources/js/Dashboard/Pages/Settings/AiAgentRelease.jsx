import React, { useState } from "react";
import { Head } from "@inertiajs/react";
import axios from "axios";
import {
  Card,
  Row,
  Col,
  Input,
  Select,
  Switch,
  Checkbox,
  Table,
  Button,
  Space,
  Tag,
  Upload,
  Progress,
  Popconfirm,
  Empty,
  Alert,
  notification,
} from "antd";
import {
  UploadOutlined,
  RobotOutlined,
  RocketOutlined,
  DeleteOutlined,
  DownloadOutlined,
  CheckCircleOutlined,
  SafetyCertificateOutlined,
} from "@ant-design/icons";
import dayjs from "dayjs";

const AiAgentRelease = ({ initialReleases = [], accessConfig: initialAccess = {}, users = [] }) => {
  const [api, contextHolder] = notification.useNotification();
  const [releases, setReleases] = useState(initialReleases);
  const [apiEnabled, setApiEnabled] = useState(initialAccess?.api_enabled ?? true);
  const [defaultApps, setDefaultApps] = useState(initialAccess?.default_apps || ["bluebeam", "planswift"]);
  const [userPerms, setUserPerms] = useState(initialAccess?.user_permissions || {});
  const [savingAccess, setSavingAccess] = useState(false);

  const saveAccessConfig = async () => {
    setSavingAccess(true);
    try {
      await axios.post("/settings/ai-agent-release/access-config", {
        api_enabled: apiEnabled,
        default_apps: defaultApps,
        user_permissions: userPerms,
      });
      api.success({
        message: "AI Agent Access Settings Saved",
        description: "Desktop AI Agent API status and per-user Bluebeam/PlanSwift permissions updated.",
      });
    } catch (err) {
      api.error({
        message: "Save Failed",
        description: err.response?.data?.message || err.message,
      });
    } finally {
      setSavingAccess(false);
    }
  };

  const setUserPermField = (userId, field, value) => {
    const key = String(userId);
    setUserPerms((prev) => {
      const cur = prev[key] || { enabled: true, apps: [...defaultApps] };
      return { ...prev, [key]: { ...cur, [field]: value } };
    });
  };
  const [draft, setDraft] = useState({
    version: "",
    platform: "macos",
    package_type: "dmg",
    download_url: "",
    sha256: "",
    release_notes: "",
  });
  const [file, setFile] = useState(null);
  const [publishing, setPublishing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [deletingId, setDeletingId] = useState(null);

  const activeRelease = releases[0] || null;
  const displayVersion = activeRelease?.version || "1.0.0";

  const handlePublish = async () => {
    if (!draft.version.trim()) {
      api.warning({
        message: "Version Required",
        description: "Please enter a version number (e.g. 1.0.1).",
      });
      return;
    }
    if (!file && !draft.download_url.trim()) {
      api.warning({
        message: "Package Required",
        description: "Choose a .dmg / .exe / .zip file or enter a Download URL.",
      });
      return;
    }

    setPublishing(true);
    setProgress(0);
    try {
      const form = new FormData();
      form.append("version", draft.version.trim());
      form.append("platform", draft.platform);
      form.append("package_type", draft.package_type);
      if (draft.download_url.trim()) form.append("download_url", draft.download_url.trim());
      if (draft.sha256.trim()) form.append("sha256", draft.sha256.trim());
      if (draft.release_notes.trim()) form.append("release_notes", draft.release_notes.trim());
      if (file) form.append("installer_file", file);

      const { data } = await axios.post("/settings/ai-agent-release/store", form, {
        headers: { "Content-Type": "multipart/form-data" },
        onUploadProgress: (evt) => {
          if (evt.total) {
            setProgress(Math.round((evt.loaded * 100) / evt.total));
          }
        },
      });

      if (data?.release) {
        setReleases((prev) => [data.release, ...prev]);
      }

      setDraft({
        version: "",
        platform: draft.platform,
        package_type: draft.package_type,
        download_url: "",
        sha256: "",
        release_notes: "",
      });
      setFile(null);
      setProgress(0);

      api.success({
        message: `AI Agent v${data?.release?.version || draft.version} Published`,
        description: "Desktop AI Agents will automatically detect this new version on check.",
      });
    } catch (err) {
      api.error({
        message: "Publish Failed",
        description: err.response?.data?.message || err.message,
      });
    } finally {
      setPublishing(false);
    }
  };

  const handleDelete = async (rel) => {
    setDeletingId(rel.id);
    try {
      await axios.delete(`/settings/ai-agent-release/${rel.id}`);
      setReleases((prev) => prev.filter((r) => r.id !== rel.id));
      api.success({
        message: `AI Agent v${rel.version} Deleted`,
        description: "Removed from release history.",
      });
    } catch (err) {
      api.error({
        message: "Delete Failed",
        description: err.response?.data?.message || err.message,
      });
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <>
      <Head title="AI Agent App Release & Auto-Updater" />
      {contextHolder}

      <div style={{ display: "flex", flexDirection: "column", gap: 16, padding: 12 }}>
        {/* Header Card */}
        <Card style={{ borderRadius: 12 }} styles={{ body: { padding: "16px 20px" } }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
              <div
                style={{
                  width: 44,
                  height: 44,
                  borderRadius: 10,
                  background: "linear-gradient(135deg, #7c3aed, #4f46e5)",
                  color: "#fff",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontSize: 20,
                }}
              >
                <RobotOutlined />
              </div>
              <div>
                <Space align="center" wrap>
                  <h2 style={{ margin: 0, fontSize: 18, fontWeight: 700 }}>
                    AI Agent App Release &amp; Auto-Updater
                  </h2>
                  <Tag color="purple">Latest: v{displayVersion}</Tag>
                  <Tag color="geekblue">macOS (.dmg) + Windows (.exe) + ZIP</Tag>
                </Space>
                <div style={{ fontSize: 12, color: "#64748b", marginTop: 2 }}>
                  Publish new versions of the Bidwinners AI Desktop Agent. Desktop agents poll{" "}
                  <code>/ai-agent/latest-release</code> for automatic updates.
                </div>
              </div>
            </div>

            {activeRelease?.download_url && (
              <Button icon={<DownloadOutlined />} href={activeRelease.download_url} target="_blank">
                Download Latest (v{displayVersion})
              </Button>
            )}
          </div>
        </Card>

        {/* Global API Enable + Per-User App Access Control */}
        <Card
          title={
            <Space>
              <SafetyCertificateOutlined style={{ color: "#16a34a" }} />
              <span>AI Desktop Agent API &amp; Per-User App Access (Bluebeam / PlanSwift)</span>
            </Space>
          }
          extra={
            <Button
              type="primary"
              size="small"
              loading={savingAccess}
              style={{ background: "#16a34a", borderColor: "#16a34a" }}
              onClick={saveAccessConfig}
            >
              Save Access Control
            </Button>
          }
          style={{ borderRadius: 12 }}
          styles={{ body: { padding: 16 } }}
        >
          <div style={{ display: "flex", flexWrap: "wrap", gap: 20, alignItems: "center", marginBottom: 14 }}>
            <Space>
              <Switch checked={apiEnabled} onChange={setApiEnabled} />
              <strong>Enable Desktop AI Agent API</strong>
              <Tag color={apiEnabled ? "green" : "red"}>{apiEnabled ? "ACTIVE" : "DISABLED"}</Tag>
            </Space>
            <Space>
              <span style={{ fontSize: 12, color: "#475569", fontWeight: 600 }}>Default Allowed Apps:</span>
              <Checkbox.Group
                value={defaultApps}
                onChange={setDefaultApps}
                options={[
                  { label: "Bluebeam Revu", value: "bluebeam" },
                  { label: "PlanSwift", value: "planswift" },
                ]}
              />
            </Space>
          </div>

          <Table
            size="small"
            rowKey="id"
            pagination={{ pageSize: 6 }}
            dataSource={users}
            columns={[
              {
                title: "Employee",
                key: "user",
                render: (_, u) => (
                  <div>
                    <strong>{u.name}</strong>
                    <div style={{ fontSize: 11, color: "#64748b" }}>{u.email}</div>
                  </div>
                ),
              },
              {
                title: "Desktop Agent Login",
                key: "enabled",
                width: 160,
                render: (_, u) => {
                  const row = userPerms[String(u.id)] || { enabled: true, apps: defaultApps };
                  return (
                    <Switch
                      size="small"
                      checked={row.enabled}
                      onChange={(val) => setUserPermField(u.id, "enabled", val)}
                    />
                  );
                },
              },
              {
                title: "Allowed Takeoff Apps",
                key: "apps",
                render: (_, u) => {
                  const row = userPerms[String(u.id)] || { enabled: true, apps: defaultApps };
                  return (
                    <Checkbox.Group
                      disabled={!row.enabled}
                      value={row.apps}
                      onChange={(vals) => setUserPermField(u.id, "apps", vals)}
                      options={[
                        { label: "Bluebeam Revu", value: "bluebeam" },
                        { label: "PlanSwift", value: "planswift" },
                      ]}
                    />
                  );
                },
              },
            ]}
          />
        </Card>

        {/* Upload & Publish Card */}
        <Card
          title={
            <Space>
              <UploadOutlined style={{ color: "#7c3aed" }} />
              <span>Upload &amp; Publish New AI Agent Release</span>
            </Space>
          }
          style={{ borderRadius: 12 }}
          styles={{ body: { padding: 18 } }}
        >
          <Row gutter={[12, 12]} align="middle">
            <Col xs={24} sm={8} md={5}>
              <div style={{ fontSize: 12, fontWeight: 600, color: "#475569", marginBottom: 4 }}>Version</div>
              <Input
                placeholder="e.g. 1.0.1"
                value={draft.version}
                onChange={(e) => setDraft((p) => ({ ...p, version: e.target.value }))}
              />
            </Col>

            <Col xs={24} sm={8} md={5}>
              <div style={{ fontSize: 12, fontWeight: 600, color: "#475569", marginBottom: 4 }}>Platform</div>
              <Select
                style={{ width: "100%" }}
                value={draft.platform}
                onChange={(v) =>
                  setDraft((p) => ({
                    ...p,
                    platform: v,
                    package_type: v === "macos" ? "dmg" : v === "windows" ? "exe" : "zip",
                  }))
                }
                options={[
                  { label: "macOS (Mac)", value: "macos" },
                  { label: "Windows", value: "windows" },
                  { label: "Universal (ZIP)", value: "universal" },
                ]}
              />
            </Col>

            <Col xs={24} sm={8} md={5}>
              <div style={{ fontSize: 12, fontWeight: 600, color: "#475569", marginBottom: 4 }}>Package Type</div>
              <Select
                style={{ width: "100%" }}
                value={draft.package_type}
                onChange={(v) => setDraft((p) => ({ ...p, package_type: v }))}
                options={[
                  { label: "macOS Installer (.dmg)", value: "dmg" },
                  { label: "Windows Installer (.exe)", value: "exe" },
                  { label: "ZIP Package (.zip)", value: "zip" },
                ]}
              />
            </Col>

            <Col xs={24} md={9}>
              <div style={{ fontSize: 12, fontWeight: 600, color: "#475569", marginBottom: 4 }}>
                Installer File (.dmg / .exe / .zip)
              </div>
              <Upload
                accept=".dmg,.exe,.zip"
                maxCount={1}
                fileList={file ? [file] : []}
                beforeUpload={(f) => {
                  const lower = f.name.toLowerCase();
                  const ext = lower.endsWith(".dmg") ? "dmg" : lower.endsWith(".zip") ? "zip" : "exe";
                  const plat = ext === "dmg" ? "macos" : ext === "exe" ? "windows" : "universal";
                  const verMatch = f.name.match(/v?(\d+\.\d+\.\d+)/i);
                  setFile(f);
                  setDraft((p) => ({
                    ...p,
                    package_type: ext,
                    platform: plat,
                    version: p.version.trim() ? p.version : verMatch ? verMatch[1] : p.version,
                  }));
                  return false;
                }}
                onRemove={() => setFile(null)}
              >
                <Button icon={<UploadOutlined />}>
                  {file ? "Change Package File" : "Choose .DMG / .EXE / .ZIP"}
                </Button>
              </Upload>
            </Col>

            {!file && (
              <>
                <Col xs={24} md={14}>
                  <div style={{ fontSize: 12, fontWeight: 600, color: "#475569", marginBottom: 4 }}>
                    Or External Download URL
                  </div>
                  <Input
                    placeholder="https://.../BidwinnersAIAgent_macos_v1.0.1.dmg"
                    value={draft.download_url}
                    onChange={(e) => setDraft((p) => ({ ...p, download_url: e.target.value }))}
                  />
                </Col>
                <Col xs={24} md={10}>
                  <div style={{ fontSize: 12, fontWeight: 600, color: "#475569", marginBottom: 4 }}>
                    SHA-256 Checksum (Optional)
                  </div>
                  <Input
                    placeholder="Auto-generated when uploading a file"
                    value={draft.sha256}
                    onChange={(e) => setDraft((p) => ({ ...p, sha256: e.target.value }))}
                  />
                </Col>
              </>
            )}

            {file && (
              <Col span={24}>
                <Alert
                  type="info"
                  showIcon
                  message={
                    <span>
                      Selected: <strong>{file.name}</strong> ({(file.size / (1024 * 1024)).toFixed(2)} MB) — SHA-256 will be computed automatically.
                    </span>
                  }
                />
              </Col>
            )}

            <Col xs={24} md={19}>
              <div style={{ fontSize: 12, fontWeight: 600, color: "#475569", marginBottom: 4 }}>
                Release Notes (Optional)
              </div>
              <Input
                placeholder="What's new in this AI Agent version?"
                value={draft.release_notes}
                onChange={(e) => setDraft((p) => ({ ...p, release_notes: e.target.value }))}
              />
            </Col>

            <Col xs={24} md={5} style={{ paddingTop: 18 }}>
              <Button
                type="primary"
                block
                icon={<RocketOutlined />}
                loading={publishing}
                style={{ background: "#7c3aed", borderColor: "#7c3aed" }}
                onClick={handlePublish}
              >
                {publishing ? "Publishing..." : "Publish Release"}
              </Button>
            </Col>

            {publishing && progress > 0 && (
              <Col span={24}>
                <Progress percent={progress} status="active" />
              </Col>
            )}
          </Row>
        </Card>

        {/* Published Versions List */}
        <Card
          title={
            <Space>
              <CheckCircleOutlined style={{ color: "#16a34a" }} />
              <span>Published AI Agent Versions ({releases.length})</span>
            </Space>
          }
          style={{ borderRadius: 12 }}
          styles={{ body: { padding: 16 } }}
        >
          {releases.length === 0 ? (
            <Empty description="No AI Agent releases published yet. Upload or link your first version above." />
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {releases.map((r, idx) => (
                <div
                  key={r.id}
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    flexWrap: "wrap",
                    gap: 12,
                    padding: "12px 14px",
                    borderRadius: 10,
                    border: idx === 0 ? "1px solid #c4b5fd" : "1px solid #e2e8f0",
                    background: idx === 0 ? "#f5f3ff" : "#ffffff",
                  }}
                >
                  <div style={{ minWidth: 260, flex: 1 }}>
                    <Space size={6} wrap>
                      <Tag color="purple" style={{ margin: 0, fontWeight: 700 }}>
                        v{r.version}
                      </Tag>
                      {idx === 0 && <Tag color="blue" style={{ margin: 0 }}>LATEST</Tag>}
                      <Tag color="geekblue" style={{ margin: 0 }}>
                        {String(r.platform || "universal").toUpperCase()}
                      </Tag>
                      <Tag style={{ margin: 0 }}>{String(r.package_type || "zip").toUpperCase()}</Tag>
                      {r.file_size && <Tag style={{ margin: 0 }}>{r.file_size}</Tag>}
                      {r.sha256 && (
                        <Tag icon={<SafetyCertificateOutlined />} color="green" style={{ margin: 0 }}>
                          SHA-256
                        </Tag>
                      )}
                      {r.created_at && (
                        <span style={{ fontSize: 11, color: "#64748b" }}>
                          {dayjs(r.created_at).format("MMM D, YYYY hh:mm A")}
                          {r.created_by ? ` · by ${r.created_by}` : ""}
                        </span>
                      )}
                    </Space>
                    <div style={{ fontSize: 12, color: "#334155", marginTop: 4 }}>
                      {r.release_notes || r.download_url}
                    </div>
                  </div>

                  <Space size={8}>
                    {r.download_url && (
                      <Button size="small" icon={<DownloadOutlined />} href={r.download_url} target="_blank">
                        Download
                      </Button>
                    )}
                    <Popconfirm
                      title={`Delete AI Agent v${r.version}?`}
                      description="Removes this version from release history and deletes its uploaded file."
                      onConfirm={() => handleDelete(r)}
                      okButtonProps={{ danger: true }}
                    >
                      <Button size="small" danger icon={<DeleteOutlined />} loading={deletingId === r.id}>
                        Delete
                      </Button>
                    </Popconfirm>
                  </Space>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </>
  );
};

export default AiAgentRelease;
