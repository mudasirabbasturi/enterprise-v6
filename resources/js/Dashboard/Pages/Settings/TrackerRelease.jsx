import React, { useState, useEffect } from "react";
import { Head } from "@inertiajs/react";
import axios from "axios";
import {
  Card,
  Row,
  Col,
  Input,
  Select,
  Switch,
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
  CloudDownloadOutlined,
  RocketOutlined,
  DeleteOutlined,
  DownloadOutlined,
  CheckCircleOutlined,
  SafetyCertificateOutlined,
  ClockCircleOutlined,
  BellOutlined,
} from "@ant-design/icons";
import dayjs from "dayjs";
import { useTrackerRealtime } from "@component/Tracker/TrackerRealtimeContext";

const TrackerRelease = ({
  currentVersion,
  downloadUrl,
  fileExists,
  fileSize,
  lastModified,
  initialReleases = [],
}) => {
  const trackerCtx = useTrackerRealtime();
  const [api, contextHolder] = notification.useNotification();

  const [releases, setReleases] = useState(
    trackerCtx?.releases?.length ? trackerCtx.releases : initialReleases
  );
  const [relDraft, setRelDraft] = useState({
    version: "",
    package_type: "exe",
    download_url: "",
    sha256: "",
    release_notes: "",
    update_mode: "notify",
  });
  const [releaseFile, setReleaseFile] = useState(null);
  const [publishingRel, setPublishingRel] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [pushingRelId, setPushingRelId] = useState(null);
  const [deletingRelId, setDeletingRelId] = useState(null);

  useEffect(() => {
    if (trackerCtx?.releases && trackerCtx.releases.length > 0) {
      setReleases(trackerCtx.releases);
    }
  }, [trackerCtx?.releases]);

  const activeRelease = releases[0] || null;
  const displayVersion = activeRelease?.version || currentVersion || "3.2.4";
  const displayDownloadUrl = activeRelease?.download_url || downloadUrl;

  const handlePublishRelease = async () => {
    if (!relDraft.version.trim()) {
      api.warning({
        message: "Version Required",
        description: "Please enter a version number (e.g. 3.2.4).",
      });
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
    setUploadProgress(0);
    try {
      let res;
      if (releaseFile) {
        res = await trackerCtx.uploadTrackerReleaseChunked({
          file: releaseFile,
          version: relDraft.version.trim(),
          packageType: relDraft.package_type,
          sha256: relDraft.sha256.trim(),
          releaseNotes: relDraft.release_notes.trim(),
          updateMode: relDraft.update_mode,
          onProgress: (pct) => setUploadProgress(pct),
        });
      } else {
        const { data } = await axios.post("/tracker-api/releases", {
          version: relDraft.version.trim(),
          package_type: relDraft.package_type,
          download_url: relDraft.download_url.trim(),
          sha256: relDraft.sha256.trim() || undefined,
          release_notes: relDraft.release_notes.trim() || undefined,
          update_mode: relDraft.update_mode,
        });
        res = data;
      }

      if (res?.release) {
        setReleases((prev) => [res.release, ...prev.filter((r) => r.id !== res.release.id)]);
      }
      if (trackerCtx?.refreshData) {
        await trackerCtx.refreshData();
      }

      setRelDraft({
        version: "",
        package_type: "exe",
        download_url: "",
        sha256: "",
        release_notes: "",
        update_mode: "notify",
      });
      setReleaseFile(null);
      setUploadProgress(0);

      if (res?.pushed) {
        const isForce = res.update_mode === "force";
        api.success({
          message: isForce
            ? `Release v${res.release?.version || relDraft.version} Force-Install Sent`
            : `Release v${res.release?.version || relDraft.version} Published & Notified`,
          description: isForce
            ? `Force install sent via Ably to ${res.ably_delivered} PC(s) · Queued for offline PCs: ${res.queued_for_poll} PC(s).`
            : `Install Update button shown via Ably on ${res.ably_delivered} online PC(s). Offline PCs will see it automatically on restart.`,
          duration: 6,
        });
      } else {
        api.success({
          message: "Tracker Release Saved",
          description: "Ready to notify or force-install anytime from the versions list below.",
          duration: 5,
        });
      }
    } catch (err) {
      api.error({
        message: "Publish Failed",
        description: err.response?.data?.message || err.message || "Failed to publish release.",
      });
    } finally {
      setPublishingRel(false);
    }
  };

  const handlePushUpdateAll = async (releaseId, mode = "notify") => {
    setPushingRelId(`${releaseId}:${mode}`);
    try {
      const { data } = await axios.post("/tracker-api/releases/push", {
        release_id: releaseId,
        machine_id: "all",
        mode,
      });
      if (trackerCtx?.refreshData) {
        await trackerCtx.refreshData();
      }
      api.success({
        message: mode === "force" ? `Force Install v${data.version} Dispatched` : `Update v${data.version} Notification Sent`,
        description:
          mode === "force"
            ? `Ably Live: ${data.ably_delivered} PC(s) · Queued for offline PCs: ${data.queued_for_poll} PC(s).`
            : `Install Update button shown on ${data.ably_delivered} online PC(s). Offline PCs will see it automatically on restart.`,
        duration: 5,
      });
    } catch (err) {
      api.error({
        message: "Push Update Failed",
        description: err.response?.data?.message || err.message,
      });
    } finally {
      setPushingRelId(null);
    }
  };

  const handleDeleteRelease = async (release) => {
    setDeletingRelId(release.id);
    try {
      const { data } = await axios.delete(`/tracker-api/releases/${release.id}`);
      setReleases((prev) => prev.filter((r) => r.id !== release.id));
      if (trackerCtx?.refreshData) {
        await trackerCtx.refreshData();
      }
      api.success({
        message: `Release v${release.version} Deleted`,
        description: data?.deleted_file
          ? "Removed from release history and deleted the installer file from server."
          : "Removed from release history.",
        duration: 4,
      });
    } catch (err) {
      api.error({
        message: "Delete Failed",
        description: err.response?.data?.message || err.message,
      });
    } finally {
      setDeletingRelId(null);
    }
  };

  return (
    <>
      <Head title="Tracker App Release & Auto-Updater" />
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
                  background: "linear-gradient(135deg, #0284c7, #2563eb)",
                  color: "#fff",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontSize: 20,
                }}
              >
                <CloudDownloadOutlined />
              </div>
              <div>
                <Space align="center" wrap>
                  <h2 style={{ margin: 0, fontSize: 18, fontWeight: 700 }}>Tracker App Release &amp; Auto-Updater</h2>
                  <Tag color="geekblue">Latest: v{displayVersion}</Tag>
                  <Tag color="green">Ably Realtime + Poll Fallback</Tag>
                </Space>
                <div style={{ fontSize: 12, color: "#64748b", marginTop: 2 }}>
                  Upload a new Windows Installer (.exe) or ZIP package, publish it with auto-generated SHA-256, and push live updates to all employee PCs.
                </div>
              </div>
            </div>

            {displayDownloadUrl && (fileExists || activeRelease) && (
              <Button
                type="default"
                icon={<DownloadOutlined />}
                href={displayDownloadUrl}
                target="_blank"
              >
                Download Latest (v{displayVersion})
              </Button>
            )}
          </div>
        </Card>

        {/* Upload & Publish Form (Matches Tracker Settings Modal Updater Tab) */}
        <Card
          title={
            <Space>
              <UploadOutlined style={{ color: "#1677ff" }} />
              <span>Upload &amp; Publish New Tracker Release</span>
            </Space>
          }
          style={{ borderRadius: 12 }}
          styles={{ body: { padding: 18 } }}
        >
          <Row gutter={[12, 12]} align="middle">
            <Col xs={24} sm={8} md={6}>
              <div style={{ fontSize: 12, fontWeight: 600, color: "#475569", marginBottom: 4 }}>Version Number</div>
              <Input
                placeholder="e.g. 3.2.4"
                value={relDraft.version}
                onChange={(e) => setRelDraft((p) => ({ ...p, version: e.target.value }))}
              />
            </Col>

            <Col xs={24} sm={8} md={6}>
              <div style={{ fontSize: 12, fontWeight: 600, color: "#475569", marginBottom: 4 }}>Package Type</div>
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

            <Col xs={24} sm={8} md={12}>
              <div style={{ fontSize: 12, fontWeight: 600, color: "#475569", marginBottom: 4 }}>Installer File (.exe / .zip)</div>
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
                    version: p.version.trim() ? p.version : verMatch ? verMatch[1] : p.version,
                  }));
                  return false;
                }}
                onRemove={() => setReleaseFile(null)}
              >
                <Button icon={<UploadOutlined />}>
                  {releaseFile ? "Change .EXE / .ZIP File" : "Choose .EXE / .ZIP from PC"}
                </Button>
              </Upload>
            </Col>

            {!releaseFile && (
              <>
                <Col xs={24} md={14}>
                  <div style={{ fontSize: 12, fontWeight: 600, color: "#475569", marginBottom: 4 }}>Or External Download URL</div>
                  <Input
                    placeholder="https://.../BidwinnersTracker_Setup_v3.2.4.exe"
                    value={relDraft.download_url}
                    onChange={(e) => setRelDraft((p) => ({ ...p, download_url: e.target.value }))}
                  />
                </Col>
                <Col xs={24} md={10}>
                  <div style={{ fontSize: 12, fontWeight: 600, color: "#475569", marginBottom: 4 }}>SHA-256 Checksum (Optional)</div>
                  <Input
                    placeholder="Auto-generated when uploading a file"
                    value={relDraft.sha256}
                    onChange={(e) => setRelDraft((p) => ({ ...p, sha256: e.target.value }))}
                  />
                </Col>
              </>
            )}

            {releaseFile && (
              <Col span={24}>
                <Alert
                  type="info"
                  showIcon
                  message={
                    <span>
                      Selected file: <strong>{releaseFile.name}</strong> ({(releaseFile.size / (1024 * 1024)).toFixed(2)} MB) — SHA-256 will be computed automatically and synced to the employee profile download link.
                    </span>
                  }
                />
              </Col>
            )}

            <Col xs={24} md={11}>
              <div style={{ fontSize: 12, fontWeight: 600, color: "#475569", marginBottom: 4 }}>Release Notes (Optional)</div>
              <Input
                placeholder="What's new in this version? (e.g. Centered header card, faster reconnect)"
                value={relDraft.release_notes}
                onChange={(e) => setRelDraft((p) => ({ ...p, release_notes: e.target.value }))}
              />
            </Col>

            <Col xs={24} sm={14} md={8}>
              <div style={{ fontSize: 12, fontWeight: 600, color: "#475569", marginBottom: 4 }}>After Publish Action</div>
              <Select
                style={{ width: "100%" }}
                value={relDraft.update_mode}
                onChange={(v) => setRelDraft((p) => ({ ...p, update_mode: v }))}
                options={[
                  { label: "Notify PCs (Show Install Update Button)", value: "notify" },
                  { label: "Force Auto-Install on All PCs Now", value: "force" },
                  { label: "Save Only (Do Not Notify Yet)", value: "none" },
                ]}
              />
            </Col>

            <Col xs={24} sm={10} md={5} style={{ paddingTop: 18 }}>
              <Button
                type="primary"
                block
                size="middle"
                icon={<RocketOutlined />}
                loading={publishingRel}
                onClick={handlePublishRelease}
              >
                {publishingRel ? "Uploading..." : releaseFile ? "Upload & Publish" : "Publish Release"}
              </Button>
            </Col>

            {publishingRel && uploadProgress > 0 && (
              <Col span={24}>
                <Progress percent={uploadProgress} status="active" />
              </Col>
            )}
          </Row>
        </Card>

        {/* All Published Versions List with Push & Delete */}
        <Card
          title={
            <Space>
              <CheckCircleOutlined style={{ color: "#16a34a" }} />
              <span>All Published Versions ({releases.length})</span>
            </Space>
          }
          extra={
            lastModified ? (
              <span style={{ fontSize: 12, color: "#64748b" }}>
                <ClockCircleOutlined style={{ marginRight: 4 }} />
                Active EXE ({fileSize}) updated {lastModified}
              </span>
            ) : null
          }
          style={{ borderRadius: 12 }}
          styles={{ body: { padding: 16 } }}
        >
          {releases.length === 0 ? (
            <Empty description="No tracker releases published yet. Upload your first installer above." />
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
                    border: idx === 0 ? "1px solid #93c5fd" : "1px solid #e2e8f0",
                    background: idx === 0 ? "#f0f9ff" : "#ffffff",
                  }}
                >
                  <div style={{ minWidth: 260, flex: 1 }}>
                    <Space size={6} wrap>
                      <Tag color="geekblue" style={{ margin: 0, fontWeight: 700 }}>
                        v{r.version}
                      </Tag>
                      {idx === 0 && (
                        <Tag color="blue" style={{ margin: 0 }}>
                          LATEST
                        </Tag>
                      )}
                      <Tag style={{ margin: 0 }}>{String(r.package_type || "exe").toUpperCase()}</Tag>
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

                  <Space size={8} wrap>
                    {r.download_url && (
                      <Button size="small" icon={<DownloadOutlined />} href={r.download_url} target="_blank">
                        Download
                      </Button>
                    )}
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
                      title={`Force Install v${r.version} on ALL PCs?`}
                      description="Immediately downloads & installs on online PCs via Ably, and queues offline PCs for their next poll."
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
                      title={`Delete Release v${r.version}?`}
                      description="This removes the version from release history (and deletes its uploaded file from server)."
                      onConfirm={() => handleDeleteRelease(r)}
                      okButtonProps={{ danger: true }}
                    >
                      <Button
                        size="small"
                        danger
                        icon={<DeleteOutlined />}
                        loading={deletingRelId === r.id}
                      >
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

export default TrackerRelease;
