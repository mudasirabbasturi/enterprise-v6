import React, { useState, useEffect } from "react";
import { Head } from "@inertiajs/react";
import axios from "axios";
import {
  ThunderboltOutlined,
  CheckCircleOutlined,
  CloseCircleOutlined,
  SaveOutlined,
  SyncOutlined,
  KeyOutlined,
  LoadingOutlined,
  AppstoreOutlined,
  DesktopOutlined,
  ProjectOutlined,
  CloudServerOutlined,
} from "@ant-design/icons";
import { notification, Spin, Tabs } from "antd";
import styles from "./EnterpriseSettings.module.css";

const EnterpriseSettings = () => {
  const [api, contextHolder] = notification.useNotification();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testingProject, setTestingProject] = useState(false);
  const [testResult, setTestResult] = useState(null);

  // Form states (Pusher is used only for Project events; Desktop Tracker uses Ably)
  const [formData, setFormData] = useState({
    pusher_project_app_id: "2213858",
    pusher_project_key: "8946887373959785369f",
    pusher_project_secret: "4ce2b3c5c21f23cdac8b",
    pusher_project_cluster: "ap1",
  });

  const loadSettings = async () => {
    setLoading(true);
    try {
      const res = await axios.get("/settings/api/pusher");
      if (res.data && res.data.success && res.data.data) {
        setFormData((prev) => ({
          ...prev,
          ...res.data.data,
        }));
      }
    } catch (err) {
      api.error({
        message: "Error",
        description: err.response?.data?.message || "Failed to load Pusher real-time settings",
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSettings();
  }, []);

  const handleChange = (field, value) => {
    setFormData((prev) => ({
      ...prev,
      [field]: value,
    }));
  };

  const handleSave = async (e) => {
    if (e) e.preventDefault();
    setSaving(true);
    try {
      const res = await axios.post("/settings/api/pusher/update", formData);
      if (res.data?.success) {
        api.success({
          message: "Saved",
          description: "Pusher real-time settings saved successfully! Real-time events will use updated credentials.",
        });
        loadSettings();
      }
    } catch (err) {
      api.error({
        message: "Save Failed",
        description: err.response?.data?.message || "Could not save Pusher settings.",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleTestProject = async () => {
    setTestingProject(true);
    setTestResult(null);
    try {
      const res = await axios.post("/settings/api/pusher/test", {
        app_id: formData.pusher_project_app_id,
        key: formData.pusher_project_key,
        secret: formData.pusher_project_secret,
        cluster: formData.pusher_project_cluster,
      });

      setTestResult({
        target: "Project Pusher",
        success: true,
        message: res.data.message || "Connected to Project Pusher channel successfully!",
      });
      api.success({
        message: "Project Pusher Connected",
        description: res.data.message,
      });
    } catch (err) {
      const msg = err.response?.data?.message || err.message || "Connection failed";
      setTestResult({ target: "Project Pusher", success: false, message: msg });
      api.error({
        message: "Project Pusher Test Failed",
        description: msg,
      });
    } finally {
      setTestingProject(false);
    }
  };

  return (
    <>
      <Head title="Pusher & Real-time Settings" />
      {contextHolder}

      <div className={styles.container}>
        {/* Header Banner */}
        <div className={styles.headerCard}>
          <div className={styles.headerInfo}>
            <div className={styles.headerIcon} style={{ background: "linear-gradient(135deg, #7c3aed, #4f46e5)" }}>
              <ThunderboltOutlined />
            </div>
            <div>
              <h1 className={styles.headerTitle}>Real-time Pusher Configuration</h1>
              <p className={styles.headerSubtitle}>
                Control real-time WebSocket channels for Project updates and Desktop Tracker independently. All project actions remain 100% standalone and safe even if Pusher reaches quota.
              </p>
            </div>
          </div>
        </div>

        {loading ? (
          <div style={{ textAlign: "center", padding: "60px 0" }}>
            <Spin size="large" tip="Loading Pusher Settings..." />
          </div>
        ) : (
          <div className={styles.contentGrid}>
            {/* Left: Configuration Form */}
            <div className={styles.card}>
              <form onSubmit={handleSave} className={styles.form}>
                {/* Section 1: Project Pusher */}
                <div style={{ borderBottom: "1px solid #e2e8f0", paddingBottom: "20px", marginBottom: "20px" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "14px" }}>
                    <ProjectOutlined style={{ fontSize: "18px", color: "#4f46e5" }} />
                    <h3 style={{ margin: 0, fontSize: "16px", fontWeight: "700", color: "#0f172a" }}>
                      Project Channel Pusher Credentials
                    </h3>
                  </div>
                  <p style={{ fontSize: "13px", color: "#64748b", marginTop: "-6px", marginBottom: "16px" }}>
                    Broadcasts project creation, updates, team assignments, and status transitions across dashboards.
                  </p>

                  <div className={styles.formGroup}>
                    <label className={styles.label}>
                      <AppstoreOutlined style={{ marginRight: "6px" }} />
                      Pusher App ID
                    </label>
                    <input
                      type="text"
                      className={styles.input}
                      placeholder="e.g. 2213858"
                      value={formData.pusher_project_app_id}
                      onChange={(e) => handleChange("pusher_project_app_id", e.target.value)}
                      required
                    />
                  </div>

                  <div className={styles.formGroup}>
                    <label className={styles.label}>
                      <KeyOutlined style={{ marginRight: "6px" }} />
                      Pusher Key
                    </label>
                    <input
                      type="text"
                      className={styles.input}
                      placeholder="e.g. 8946887373959785369f"
                      value={formData.pusher_project_key}
                      onChange={(e) => handleChange("pusher_project_key", e.target.value)}
                      required
                    />
                  </div>

                  <div className={styles.formGroup}>
                    <label className={styles.label}>Pusher Secret</label>
                    <input
                      type="password"
                      className={styles.input}
                      placeholder="Enter Pusher Secret"
                      value={formData.pusher_project_secret}
                      onChange={(e) => handleChange("pusher_project_secret", e.target.value)}
                      required
                    />
                  </div>

                  <div className={styles.formGroup}>
                    <label className={styles.label}>Cluster</label>
                    <input
                      type="text"
                      className={styles.input}
                      placeholder="e.g. ap1, ap2, mt1"
                      value={formData.pusher_project_cluster}
                      onChange={(e) => handleChange("pusher_project_cluster", e.target.value)}
                      required
                    />
                  </div>

                  <div style={{ marginTop: "10px" }}>
                    <button
                      type="button"
                      className={styles.btnSecondary}
                      onClick={handleTestProject}
                      disabled={testingProject}
                    >
                      {testingProject ? <LoadingOutlined /> : <SyncOutlined />}
                      {testingProject ? "Testing..." : "Test Project Pusher"}
                    </button>
                  </div>
                </div>

                {/* Info Note: Desktop Tracker uses Ably */}
                <div
                  style={{
                    padding: "12px 14px",
                    borderRadius: "8px",
                    backgroundColor: "#f0f9ff",
                    border: "1px solid #bae6fd",
                    color: "#0369a1",
                    fontSize: "13px",
                    marginBottom: "10px",
                  }}
                >
                  <DesktopOutlined style={{ marginRight: "8px" }} />
                  <strong>Desktop Tracker Real-time:</strong> Pusher is used only for Project events. The Desktop Tracker uses <strong>Ably</strong> (configured via <code>ABLY_KEY</code> in <code>.env</code>).
                </div>

                {/* Submit Action */}
                <div className={styles.formActions} style={{ marginTop: "24px" }}>
                  <button type="submit" className={styles.btnPrimary} disabled={saving}>
                    {saving ? <LoadingOutlined /> : <SaveOutlined />}
                    {saving ? "Saving All Settings..." : "Save All Configurations"}
                  </button>
                </div>
              </form>
            </div>

            {/* Right: Diagnostic & System Notes */}
            <div className={styles.sideCol}>
              <div className={styles.card}>
                <h3 className={styles.cardTitle}>Connection Diagnostic</h3>
                <p className={styles.sideDesc}>
                  Validate real-time connectivity with Pusher WebSocket servers without affecting active users.
                </p>

                {testResult ? (
                  <div
                    className={`${styles.testResultBox} ${
                      testResult.success ? styles.testSuccess : styles.testError
                    }`}
                  >
                    <div className={styles.testHeader}>
                      {testResult.success ? (
                        <CheckCircleOutlined style={{ fontSize: "20px", color: "#059669" }} />
                      ) : (
                        <CloseCircleOutlined style={{ fontSize: "20px", color: "#dc2626" }} />
                      )}
                      <span className={styles.testResultTitle}>
                        {testResult.target}: {testResult.success ? "Connected Successfully" : "Failed"}
                      </span>
                    </div>
                    <p className={styles.testResultMsg}>{testResult.message}</p>
                  </div>
                ) : (
                  <div className={styles.emptyTestBox}>
                    <CloudServerOutlined style={{ fontSize: "24px", color: "#94a3b8", marginBottom: "8px" }} />
                    <div>Click "Test Project Pusher" or "Test Tracker Pusher" to verify keys in real-time.</div>
                  </div>
                )}
              </div>

              {/* Architecture & Failsafe Guarantee */}
              <div className={styles.card}>
                <h3 className={styles.cardTitle}>Failsafe Architecture</h3>
                <ul className={styles.stepsList} style={{ listStyleType: "disc", paddingLeft: "20px" }}>
                  <li style={{ marginBottom: "8px" }}>
                    <strong>Standalone Reliability:</strong> Project creation, assignment, and updates run independently in PHP. If Pusher ever experiences network downtime or quota limit, your Laravel actions execute 100% cleanly without halting.
                  </li>
                  <li style={{ marginBottom: "8px" }}>
                    <strong>Dynamic Configuration:</strong> Updating these keys stores them directly in the <code>enterprise_configs</code> table, immediately reflecting across all controllers and React Echo instances without restarting the server.
                  </li>
                  <li>
                    <strong>Traffic Isolation:</strong> Tracker events and Project events use distinct Pusher applications, preventing high-frequency monitoring events from interfering with project workflows.
                  </li>
                </ul>
              </div>
            </div>
          </div>
        )}
      </div>
    </>
  );
};

export default EnterpriseSettings;
