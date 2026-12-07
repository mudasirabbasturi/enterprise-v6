import React, { useState } from "react";
import { Head } from "@inertiajs/react";
import axios from "axios";
import {
  RobotOutlined,
  CheckCircleOutlined,
  CloseCircleOutlined,
  SaveOutlined,
  ApiOutlined,
  KeyOutlined,
  ThunderboltOutlined,
  SettingOutlined,
  EyeOutlined,
  EyeInvisibleOutlined,
} from "@ant-design/icons";
import { notification, Select, Button, Spin, Alert, Card, Tag } from "antd";
import styles from "./EnterpriseSettings.module.css";

const AiModelsSettings = ({ settings }) => {
  const [api, contextHolder] = notification.useNotification();
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState(null);
  const [showKey, setShowKey] = useState(false);

  const [formData, setFormData] = useState({
    openai_key: settings?.openai_key || "",
    openai_model: settings?.openai_model || "gpt-4o",
    openai_base_url: settings?.openai_base_url || "https://api.openai.com/v1",
  });

  const handleChange = (field, value) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
  };

  const handleSave = async (e) => {
    if (e) e.preventDefault();
    setSaving(true);
    try {
      const res = await axios.post("/settings/ai-models/update", formData);
      api.success({
        message: "Settings Saved",
        description: res.data?.message || "ChatGPT (OpenAI) configuration updated successfully.",
      });
    } catch (err) {
      api.error({
        message: "Save Failed",
        description: err.response?.data?.message || err.message || "Failed to update ChatGPT settings.",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleTest = async () => {
    if (!formData.openai_key?.trim()) {
      api.warning({
        message: "API Key Required",
        description: "Please enter your OpenAI API key before testing.",
      });
      return;
    }

    setTesting(true);
    setTestResult(null);
    try {
      const res = await axios.post("/settings/ai-models/test", {
        api_key: formData.openai_key,
        model: formData.openai_model,
        base_url: formData.openai_base_url,
      });

      if (res.data?.success) {
        setTestResult({ success: true, message: res.data.message });
        api.success({
          message: "ChatGPT Connected",
          description: res.data.message || "Live connection successful!",
        });
      } else {
        setTestResult({ success: false, message: res.data?.message || "Connection failed" });
        api.error({
          message: "ChatGPT Test Failed",
          description: res.data?.message || "Could not connect to OpenAI.",
        });
      }
    } catch (err) {
      const msg = err.response?.data?.message || err.message || "Request failed";
      setTestResult({ success: false, message: msg });
      api.error({
        message: "ChatGPT Test Failed",
        description: msg,
      });
    } finally {
      setTesting(false);
    }
  };

  return (
    <>
      <Head title="ChatGPT (OpenAI) Configuration" />
      {contextHolder}

      <div className={styles.container}>
        {/* Header */}
        <div className={styles.headerCard}>
          <div className={styles.headerInfo}>
            <div
              className={styles.headerIcon}
              style={{ background: "linear-gradient(135deg, #10a37f, #059669)" }}
            >
              <RobotOutlined />
            </div>
            <div>
              <h1 className={styles.headerTitle}>ChatGPT (OpenAI) Settings</h1>
              <p className={styles.headerSubtitle}>
                Configure your OpenAI API key and model for the Enterprise AI Assistant. The assistant runs strictly read-only queries on your MySQL database views.
              </p>
            </div>
          </div>
        </div>

        <div className={styles.contentGrid}>
          {/* Main Configuration Card */}
          <div className={styles.card}>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                paddingBottom: 16,
                marginBottom: 20,
                borderBottom: "1px solid #e2e8f0",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <RobotOutlined style={{ color: "#10a37f", fontSize: 20 }} />
                <div>
                  <div style={{ fontWeight: 700, fontSize: 16, color: "#0f172a" }}>
                    ChatGPT (OpenAI)
                  </div>
                  <div style={{ fontSize: 12, color: "#64748b" }}>
                    Read-only Enterprise Data Analyst
                  </div>
                </div>
              </div>
              <Tag color="success" style={{ margin: 0, fontWeight: 600 }}>
                Active Engine
              </Tag>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
              <div className={styles.formGroup}>
                <label className={styles.label}>
                  <KeyOutlined style={{ marginRight: 6 }} />
                  OpenAI API Key
                </label>
                <div style={{ display: "flex", gap: 8 }}>
                  <input
                    type={showKey ? "text" : "password"}
                    className={styles.input}
                    placeholder="sk-proj-..."
                    value={formData.openai_key}
                    onChange={(e) => handleChange("openai_key", e.target.value)}
                    style={{ flex: 1 }}
                  />
                  <Button
                    icon={showKey ? <EyeInvisibleOutlined /> : <EyeOutlined />}
                    onClick={() => setShowKey((prev) => !prev)}
                  />
                </div>
                <span style={{ fontSize: 12, color: "#94a3b8" }}>
                  Paste the secret key from platform.openai.com/api-keys. The key label/name inside OpenAI does not affect this system.
                </span>
              </div>

              <div className={styles.formGroup}>
                <label className={styles.label}>
                  <SettingOutlined style={{ marginRight: 6 }} />
                  Model Name
                </label>
                <Select
                  value={formData.openai_model}
                  onChange={(val) => handleChange("openai_model", val)}
                  style={{ width: "100%", height: 42 }}
                  options={[
                    { value: "gpt-4o", label: "gpt-4o (Recommended — Best Accuracy & SQL Tool Calling)" },
                    { value: "gpt-4o-mini", label: "gpt-4o-mini (Fast & Cost Efficient)" },
                    { value: "gpt-4.1", label: "gpt-4.1 (Latest Flagship)" },
                    { value: "gpt-4.1-mini", label: "gpt-4.1-mini (Fast Latest)" },
                    { value: "o3-mini", label: "o3-mini (Reasoning Model)" },
                  ]}
                />
              </div>

              <div className={styles.formGroup}>
                <label className={styles.label}>
                  <ApiOutlined style={{ marginRight: 6 }} />
                  Base URL (Optional / Proxy)
                </label>
                <input
                  type="text"
                  className={styles.input}
                  placeholder="https://api.openai.com/v1"
                  value={formData.openai_base_url}
                  onChange={(e) => handleChange("openai_base_url", e.target.value)}
                />
              </div>

              <div style={{ display: "flex", flexWrap: "wrap", gap: 12, alignItems: "center", marginTop: 4 }}>
                <Button
                  type="default"
                  icon={testing ? <Spin size="small" /> : <ThunderboltOutlined />}
                  loading={testing}
                  onClick={handleTest}
                >
                  Test Connection
                </Button>
                {testResult && (
                  <Tag
                    color={testResult.success ? "success" : "error"}
                    icon={testResult.success ? <CheckCircleOutlined /> : <CloseCircleOutlined />}
                    style={{ whiteSpace: "normal", padding: "4px 10px" }}
                  >
                    {testResult.message}
                  </Tag>
                )}
              </div>
            </div>

            {/* Save Button */}
            <div style={{ marginTop: 28, paddingTop: 18, borderTop: "1px solid #e2e8f0" }}>
              <Button
                type="primary"
                size="large"
                icon={<SaveOutlined />}
                loading={saving}
                onClick={handleSave}
                style={{
                  background: "#10a37f",
                  borderColor: "#10a37f",
                  padding: "0 28px",
                  height: 44,
                  fontWeight: 600,
                }}
              >
                Save ChatGPT Configuration
              </Button>
            </div>
          </div>

          {/* Right Column: Information & Architecture */}
          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            <Card title="Read-Only Security & Guardrails" bordered={false} style={{ borderRadius: 12 }}>
              <div style={{ display: "flex", flexDirection: "column", gap: 12, fontSize: 13, color: "#475569" }}>
                <div>
                  <strong style={{ color: "#0f172a" }}>🔒 Strictly Read-Only:</strong>
                  <div>
                    Only <code>SELECT</code> queries are allowed. Any <code>INSERT</code>, <code>UPDATE</code>, <code>DELETE</code>, <code>DROP</code>, or <code>ALTER</code> statement is blocked automatically, and queries run inside a read-only MySQL transaction.
                  </div>
                </div>
                <div>
                  <strong style={{ color: "#0f172a" }}>🛡️ Isolated Views Only:</strong>
                  <div>
                    ChatGPT only inspects and queries dedicated read-only views (<code>ai_projects</code>, <code>ai_employees</code>, <code>ai_attendance_days</code>, <code>ai_leave_requests</code>, etc.).
                  </div>
                </div>
                <div>
                  <strong style={{ color: "#0f172a" }}>⚡ Autonomous SQL Tool Calling:</strong>
                  <div>
                    ChatGPT checks view schemas dynamically and runs accurate SQL queries to answer HR, attendance, and project questions.
                  </div>
                </div>
              </div>
            </Card>

            <Alert
              type="info"
              showIcon
              message="Active Engine Status"
              description={
                <span>
                  The AI Assistant is configured to use{" "}
                  <strong>ChatGPT ({formData.openai_model})</strong> in read-only mode.
                </span>
              }
              style={{ borderRadius: 12 }}
            />
          </div>
        </div>
      </div>
    </>
  );
};

export default AiModelsSettings;
