import React, { useState, useEffect, useCallback } from "react";
import { Link, Breadcrumb } from "@shared/ui";
import { usePage, router } from "@inertiajs/react";
import axios from "axios";
import {
  Card,
  Row,
  Col,
  Progress,
  Select,
  Tag,
  Button,
  Modal,
  DatePicker,
  Radio,
  Alert,
  Space,
  Statistic,
  Spin,
  Empty,
  notification,
} from "antd";
import {
  CloudOutlined,
  HddOutlined,
  CameraOutlined,
  FolderOpenOutlined,
  PictureOutlined,
  FileTextOutlined,
  VideoCameraOutlined,
  SmileOutlined,
  DeleteOutlined,
  SettingOutlined,
  CheckCircleOutlined,
  WarningOutlined,
  ReloadOutlined,
} from "@ant-design/icons";
import dayjs from "dayjs";

const { RangePicker } = DatePicker;

const FOLDER_META = {
  images: { icon: <PictureOutlined style={{ fontSize: 22 }} />, color: "#6366f1", label: "Images" },
  documents: { icon: <FileTextOutlined style={{ fontSize: 22 }} />, color: "#f59e0b", label: "Documents & Installers" },
  media: { icon: <VideoCameraOutlined style={{ fontSize: 22 }} />, color: "#10b981", label: "Employee Media" },
  screenshots: { icon: <CameraOutlined style={{ fontSize: 22 }} />, color: "#2563eb", label: "Local Screenshots" },
  icons: { icon: <SmileOutlined style={{ fontSize: 22 }} />, color: "#ec4899", label: "Icons" },
};

const CleanupModal = ({ open, onClose, onSuccess, notify }) => {
  const [dateRange, setDateRange] = useState([dayjs().startOf("year"), dayjs()]);
  const [source, setSource] = useState("all");
  const [preview, setPreview] = useState(null);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);

  const fromDate = dateRange?.[0]?.format("YYYY-MM-DD") || null;
  const toDate = dateRange?.[1]?.format("YYYY-MM-DD") || null;

  const fetchPreview = useCallback(async () => {
    if (!fromDate || !toDate) {
      setPreview(null);
      return;
    }
    setLoadingPreview(true);
    setError(null);
    try {
      const { data } = await axios.get("/storage-manager/screenshots/preview", {
        params: { from: fromDate, to: toDate, source },
      });
      setPreview(data);
    } catch {
      setError("Could not load cleanup preview for the selected date range.");
    } finally {
      setLoadingPreview(false);
    }
  }, [fromDate, toDate, source]);

  useEffect(() => {
    if (open) {
      setDateRange([dayjs().startOf("year"), dayjs()]);
      setSource("all");
      setResult(null);
      setError(null);
    }
  }, [open]);

  useEffect(() => {
    if (open && fromDate && toDate) {
      fetchPreview();
    }
  }, [open, fromDate, toDate, source, fetchPreview]);

  const handleDelete = async () => {
    if (!preview || preview.count === 0) return;
    setDeleting(true);
    setError(null);
    try {
      const { data } = await axios.post("/storage-manager/screenshots/cleanup", {
        from: fromDate,
        to: toDate,
        source,
      });
      setResult(data);
      notify?.success({
        message: "Storage Cleaned",
        description: data?.message || "Screenshots removed successfully.",
      });
      onSuccess?.();
    } catch (e) {
      setError(e?.response?.data?.message || "Failed to delete screenshots.");
    } finally {
      setDeleting(false);
    }
  };

  return (
    <Modal
      open={open}
      onCancel={onClose}
      footer={null}
      width={560}
      centered
      destroyOnClose
      title={
        <Space>
          <DeleteOutlined style={{ color: "#dc2626" }} />
          <span style={{ fontWeight: 700 }}>Clean Up Screenshot Storage</span>
        </Space>
      }
    >
      {result ? (
        <div style={{ textAlign: "center", padding: "18px 8px" }}>
          <CheckCircleOutlined style={{ fontSize: 44, color: "#16a34a", marginBottom: 12 }} />
          <h4 style={{ margin: 0, fontWeight: 700, color: "#0f172a" }}>Cleanup Completed</h4>
          <p style={{ color: "#475569", marginTop: 6 }}>{result.message}</p>
          <Space size={12} style={{ marginTop: 8, marginBottom: 18 }}>
            <Tag color="blue">Google Drive Deleted: {result.deleted_drive ?? 0}</Tag>
            <Tag color="purple">Local Disk Deleted: {result.deleted_local ?? 0}</Tag>
            <Tag color="green">Freed: {result.freed_human}</Tag>
          </Space>
          <div>
            <Button type="primary" onClick={onClose}>
              Done
            </Button>
          </div>
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 16, paddingTop: 8 }}>
          <div>
            <div style={{ fontWeight: 600, marginBottom: 6, fontSize: 13 }}>1. Select Target Storage</div>
            <Radio.Group value={source} onChange={(e) => setSource(e.target.value)} optionType="button" buttonStyle="solid">
              <Radio.Button value="all">Both (Drive + Local)</Radio.Button>
              <Radio.Button value="google_drive">Google Drive Only</Radio.Button>
              <Radio.Button value="local">Local Folder Only</Radio.Button>
            </Radio.Group>
          </div>

          <div>
            <div style={{ fontWeight: 600, marginBottom: 6, fontSize: 13 }}>2. Select Date Range</div>
            <RangePicker
              value={dateRange}
              onChange={(vals) => setDateRange(vals)}
              style={{ width: "100%" }}
              allowClear={false}
            />
          </div>

          <Card size="small" style={{ background: "#f8fafc", borderRadius: 10 }}>
            {loadingPreview ? (
              <div style={{ textAlign: "center", padding: 14 }}>
                <Spin size="small" /> <span style={{ marginLeft: 8, color: "#64748b" }}>Calculating storage to free...</span>
              </div>
            ) : preview ? (
              <Row gutter={12}>
                <Col span={8}>
                  <Statistic title="Screenshots" value={preview.count} valueStyle={{ fontSize: 18, fontWeight: 700 }} />
                </Col>
                <Col span={8}>
                  <Statistic title="Drive / Local" value={`${preview.drive_count} / ${preview.local_count}`} valueStyle={{ fontSize: 16 }} />
                </Col>
                <Col span={8}>
                  <Statistic title="Space Freed" value={preview.size_human} valueStyle={{ fontSize: 18, color: "#dc2626", fontWeight: 700 }} />
                </Col>
              </Row>
            ) : (
              <div style={{ color: "#94a3b8", textAlign: "center" }}>Choose a date range to preview.</div>
            )}
          </Card>

          {error && <Alert type="error" message={error} showIcon />}

          <Alert
            type="warning"
            showIcon
            message="Deleted screenshots are permanently removed from the database as well as Google Drive and/or local server disk."
          />

          <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
            <Button onClick={onClose} disabled={deleting}>
              Cancel
            </Button>
            <Button
              type="primary"
              danger
              icon={<DeleteOutlined />}
              loading={deleting}
              disabled={!preview || preview.count === 0}
              onClick={handleDelete}
            >
              Delete {preview?.count ?? 0} Screenshot(s)
            </Button>
          </div>
        </div>
      )}
    </Modal>
  );
};

const StorageManager = () => {
  const {
    folders = [],
    storageMode: initialMode = "google_drive_fallback",
    localSummary = { total_files: 0, size_human: "0 B" },
    screenshotStats = { total_count: 0, local_count: 0, drive_count: 0, drive_size_human: "0 B" },
    driveQuota = null,
  } = usePage().props;

  const [api, contextHolder] = notification.useNotification();
  const [modalOpen, setModalOpen] = useState(false);
  const [storageMode, setStorageMode] = useState(initialMode);
  const [savingMode, setSavingMode] = useState(false);

  useEffect(() => {
    setStorageMode(initialMode);
  }, [initialMode]);

  const handleStorageModeChange = async (value) => {
    setStorageMode(value);
    setSavingMode(true);
    try {
      await axios.post("/storage-manager/storage-mode", { screenshot_storage: value });
      api.success({
        message: "Storage Policy Updated",
        description:
          value === "local"
            ? "New screenshots will be saved directly to the Local Server Folder."
            : "New screenshots will upload to Google Drive and auto-fallback to Local Server Folder if full.",
      });
    } catch (err) {
      setStorageMode(initialMode);
      api.error({ message: "Update Failed", description: err.response?.data?.message || err.message });
    } finally {
      setSavingMode(false);
    }
  };

  const handleSuccess = () => {
    router.reload({ only: ["folders", "localSummary", "screenshotStats", "driveQuota"] });
  };

  const maxFolderBytes = Math.max(1, ...folders.map((f) => Number(f.size_bytes || 0)));

  return (
    <div style={{ padding: 16, display: "flex", flexDirection: "column", gap: 16 }}>
      {contextHolder}

      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12 }}>
        <Breadcrumb
          className="breadCrumb"
          items={[
            { title: <Link href="/">Home</Link> },
            { title: "Storage Manager" },
          ]}
        />
        <Space wrap>
          <Button icon={<ReloadOutlined />} onClick={handleSuccess}>
            Refresh Stats
          </Button>
          <Button type="primary" danger icon={<DeleteOutlined />} onClick={() => setModalOpen(true)}>
            Clean Up Screenshots
          </Button>
        </Space>
      </div>

      {/* Top Policy Bar */}
      <Card style={{ borderRadius: 12 }} styles={{ body: { padding: "14px 18px" } }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12 }}>
          <div>
            <Space align="center">
              <HddOutlined style={{ fontSize: 18, color: "#2563eb" }} />
              <span style={{ fontSize: 17, fontWeight: 700, color: "#0f172a" }}>Enterprise Storage Manager</span>
              <Tag color={storageMode === "local" ? "purple" : "green"}>
                {storageMode === "local" ? "Local Server Mode" : "Google Drive + Local Auto-Fallback"}
              </Tag>
            </Space>
            <div style={{ fontSize: 12, color: "#64748b", marginTop: 2 }}>
              Monitor Google Drive quota, local disk folders, and purge old screenshots from both cloud &amp; server storage.
            </div>
          </div>

          <Space wrap>
            <span style={{ fontSize: 13, fontWeight: 600, color: "#334155" }}>Screenshot Upload Target:</span>
            <Select
              value={storageMode}
              loading={savingMode}
              onChange={handleStorageModeChange}
              style={{ minWidth: 310 }}
              options={[
                { label: "Google Drive (Auto-Fallback to Local if Full)", value: "google_drive_fallback" },
                { label: "Local Server Folder Only (public/uploads/screenshots)", value: "local" },
              ]}
            />
          </Space>
        </div>
      </Card>

      {/* Summary Row */}
      <Row gutter={[16, 16]}>
        <Col xs={24} md={8}>
          <Card
            style={{ borderRadius: 12, height: "100%" }}
            title={
              <Space>
                <CloudOutlined style={{ color: "#16a34a" }} />
                <span>Google Drive Quota</span>
              </Space>
            }
            extra={
              <Link href="/settings/google-drive">
                <Button size="small" type="link" icon={<SettingOutlined />}>
                  Configure
                </Button>
              </Link>
            }
          >
            {driveQuota?.configured ? (
              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <span style={{ fontSize: 12, color: "#64748b" }}>{driveQuota.email || "Connected Drive Account"}</span>
                  {driveQuota.is_full ? (
                    <Tag icon={<WarningOutlined />} color="error">
                      Full — Fallback Active
                    </Tag>
                  ) : (
                    <Tag icon={<CheckCircleOutlined />} color="success">
                      Healthy
                    </Tag>
                  )}
                </div>
                {driveQuota.limit_bytes ? (
                  <Progress
                    percent={driveQuota.percent_used}
                    status={driveQuota.is_full ? "exception" : driveQuota.percent_used > 85 ? "active" : "normal"}
                    strokeColor={driveQuota.percent_used > 85 ? "#dc2626" : "#16a34a"}
                  />
                ) : (
                  <Tag color="blue">Unlimited Drive Storage</Tag>
                )}
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, color: "#475569" }}>
                  <span>Used: <strong>{driveQuota.usage_human}</strong> / {driveQuota.limit_human}</span>
                  <span>Free: <strong>{driveQuota.free_human}</strong></span>
                </div>
              </div>
            ) : (
              <Alert
                type="warning"
                showIcon
                message="Google Drive not connected or unreachable"
                description="Screenshots automatically fall back to local server storage until Drive credentials are configured."
              />
            )}
          </Card>
        </Col>

        <Col xs={24} md={8}>
          <Card
            style={{ borderRadius: 12, height: "100%" }}
            title={
              <Space>
                <HddOutlined style={{ color: "#6366f1" }} />
                <span>Local Server Disk (public/uploads)</span>
              </Space>
            }
          >
            <Row gutter={12}>
              <Col span={12}>
                <Statistic title="Total Size" value={localSummary.size_human} valueStyle={{ fontWeight: 700, color: "#0f172a" }} />
              </Col>
              <Col span={12}>
                <Statistic title="Total Files" value={localSummary.total_files} valueStyle={{ fontWeight: 700, color: "#6366f1" }} />
              </Col>
            </Row>
            <div style={{ fontSize: 12, color: "#64748b", marginTop: 12 }}>
              Includes local fallback screenshots, user avatars/documents, and desktop tracker installers.
            </div>
          </Card>
        </Col>

        <Col xs={24} md={8}>
          <Card
            style={{ borderRadius: 12, height: "100%" }}
            title={
              <Space>
                <CameraOutlined style={{ color: "#2563eb" }} />
                <span>Screenshots Distribution</span>
              </Space>
            }
          >
            <Row gutter={12}>
              <Col span={8}>
                <Statistic title="Total" value={screenshotStats.total_count} valueStyle={{ fontSize: 20, fontWeight: 700 }} />
              </Col>
              <Col span={8}>
                <Statistic title="Google Drive" value={screenshotStats.drive_count} valueStyle={{ fontSize: 20, color: "#16a34a" }} />
              </Col>
              <Col span={8}>
                <Statistic title="Local Disk" value={screenshotStats.local_count} valueStyle={{ fontSize: 20, color: "#2563eb" }} />
              </Col>
            </Row>
            <div style={{ fontSize: 12, color: "#64748b", marginTop: 12 }}>
              Estimated Cloud Screenshots Size: <strong>{screenshotStats.drive_size_human}</strong>
            </div>
          </Card>
        </Col>
      </Row>

      {/* Local Upload Folders */}
      <Card
        style={{ borderRadius: 12 }}
        title={
          <Space>
            <FolderOpenOutlined style={{ color: "#2563eb" }} />
            <span>Local Storage Folders</span>
            <Tag color="blue">{folders.length}</Tag>
          </Space>
        }
      >
        {folders.length === 0 ? (
          <Empty description="No folders found in public/uploads" />
        ) : (
          <Row gutter={[16, 16]}>
            {folders.map((folder) => {
              const key = folder.name.toLowerCase();
              const meta = FOLDER_META[key] || {
                icon: <FolderOpenOutlined style={{ fontSize: 22 }} />,
                color: "#64748b",
                label: folder.name,
              };
              const isScreenshots = key === "screenshots";
              const pct = Math.min(100, Math.round(((folder.size_bytes || 0) / maxFolderBytes) * 100));

              return (
                <Col key={folder.name} xs={24} sm={12} md={8} lg={6}>
                  <Card
                    hoverable
                    size="small"
                    style={{ borderRadius: 12, borderTop: `4px solid ${meta.color}`, height: "100%" }}
                    styles={{ body: { display: "flex", flexDirection: "column", gap: 10, height: "100%" } }}
                  >
                    <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                      <div
                        style={{
                          width: 44,
                          height: 44,
                          borderRadius: 10,
                          background: `${meta.color}18`,
                          color: meta.color,
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          flexShrink: 0,
                        }}
                      >
                        {meta.icon}
                      </div>
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontWeight: 700, fontSize: 14, color: "#0f172a" }}>{meta.label}</div>
                        <div style={{ fontSize: 11, color: "#64748b", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                          {folder.path}
                        </div>
                      </div>
                    </div>

                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 12 }}>
                      <span style={{ color: "#475569" }}>
                        {folder.file_count} {folder.file_count === 1 ? "file" : "files"}
                      </span>
                      <Tag color="default" style={{ margin: 0, fontWeight: 600 }}>
                        {folder.size_human}
                      </Tag>
                    </div>

                    <Progress percent={folder.file_count > 0 ? Math.max(4, pct) : 0} showInfo={false} strokeColor={meta.color} size="small" />

                    {isScreenshots && (
                      <Button
                        danger
                        type="primary"
                        size="small"
                        icon={<DeleteOutlined />}
                        onClick={() => setModalOpen(true)}
                        block
                        style={{ marginTop: "auto" }}
                      >
                        Clean Up Space (Cloud &amp; Local)
                      </Button>
                    )}
                  </Card>
                </Col>
              );
            })}
          </Row>
        )}
      </Card>

      <CleanupModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        onSuccess={handleSuccess}
        notify={api}
      />
    </div>
  );
};

export default StorageManager;
