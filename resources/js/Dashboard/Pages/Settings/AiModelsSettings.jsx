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
import { notification, Tabs, Radio, Select, Button, Spin, Alert, Card, Tag } from "antd";
import styles from "./EnterpriseSettings.module.css";

const AiModelsSettings = ({ settings }) => {
  const [api, contextHolder] = notification.useNotification();
  const [saving, setSaving] = useState(false);
  const [activeTab, setActiveTab] = useState("openai");
  const [testing, setTesting] = useState({ openai: false, deepseek: false, claude: false });
  const [testResults, setTestResults] = useState({});

  const [formData, setFormData] = useState({
    active_provider: settings?.active_provider || "openai",

    openai_key: settings?.openai_key || "",
    openai_model: settings?.openai_model || "gpt-4o",
    openai_base_url: settings?.openai_base_url || "https://api.openai.com/v1",

    deepseek_key: settings?.deepseek_key || "",
    deepseek_model: settings?.deepseek_model || "deepseek-chat",
    deepseek_base_url: settings?.deepseek_base_url || "https://api.deepseek.com",

    claude_key: settings?.claude_key || "",
    claude_model: settings?.claude_model || "claude-3-7-sonnet-20250219",
  });

  const [showKeys, setShowKeys] = useState({
    openai: false,
    deepseek: false,
    claude: false,
  });

  const handleChange = (field, value) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
  };

  const toggleShowKey = (provider) => {
    setShowKeys((prev) => ({ ...prev, [provider]: !prev[provider] }));
  };

  const handleSave = async (e) => {
    if (e) e.preventDefault();
    setSaving(true);
    try {
      const res = await axios.post("/settings/ai-models/update", formData);
      api.success({
        message: "Settings Saved",
        description: res.data?.message || "AI Models configuration successfully updated.",
      });
    } catch (err) {
      api.error({
        message: "Save Failed",
        description: err.response?.data?.message || err.message || "Failed to update AI settings.",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleTest = async (provider) => {
    const keyMap = {
      openai: formData.openai_key,
      deepseek: formData.deepseek_key,
      claude: formData.claude_key,
    };
    const modelMap = {
      openai: formData.openai_model,
      deepseek: formData.deepseek_model,
      claude: formData.claude_model,
    };

    const apiKey = keyMap[provider];
    if (!apiKey) {
      api.warning({
        message: "API Key Required",
        description: `Please enter an API key for ${provider.toUpperCase()} before testing.`,
      });
      return;
    }

    setTesting((prev) => ({ ...prev, [provider]: true }));
    try {
      const res = await axios.post("/settings/ai-models/test", {
        provider,
        api_key: apiKey,
        model: modelMap[provider],
      });

      if (res.data?.success) {
        setTestResults((prev) => ({
          ...prev,
          [provider]: { success: true, message: res.data.message },
        }));
        api.success({
          message: `${provider.toUpperCase()} Connected`,
          description: res.data.message || "Live connection successful!",
        });
      } else {
        setTestResults((prev) => ({
          ...prev,
          [provider]: { success: false, message: res.data?.message || "Connection failed" },
        }));
        api.error({
          message: `${provider.toUpperCase()} Test Failed`,
          description: res.data?.message || "Could not connect to provider.",
        });
      }
    } catch (err) {
      const msg = err.response?.data?.message || err.message || "Request failed";
      setTestResults((prev) => ({
        ...prev,
        [provider]: { success: false, message: msg },
      }));
      api.error({
        message: `${provider.toUpperCase()} Test Failed`,
        description: msg,
      });
    } finally {
      setTesting((prev) => ({ ...prev, [provider]: false }));
    }
  };

  const providerTabs = [
    {
      key: "openai",
      label: (
        <span style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <RobotOutlined style={{ color: "#10a37f" }} />
          OpenAI
          {formData.active_provider === "openai" && (
            <Tag color="success" style={{ marginLeft: 4, fontSize: 10 }}>Active</Tag>
          )}
        </span>
      ),
      children: (
        <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          <div className={styles.formGroup}>
            <label className={styles.label}>
              <KeyOutlined style={{ marginRight: 6 }} />
              OpenAI API Key
            </label>
            <div style={{ display: "flex", gap: 8 }}>
              <input
                type={showKeys.openai ? "text" : "password"}
                className={styles.input}
                placeholder="sk-proj-..."
                value={formData.openai_key}
                onChange={(e) => handleChange("openai_key", e.target.value)}
                style={{ flex: 1 }}
              />
              <Button
                icon={showKeys.openai ? <EyeInvisibleOutlined /> : <EyeOutlined />}
                onClick={() => toggleShowKey("openai")}
              />
            </div>
            <span style={{ fontSize: 12, color: "#94a3b8" }}>
              Stored securely in database. Used for autonomous DB querying.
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
                { value: "gpt-4o", label: "gpt-4o (Recommended - Best Autonomous Reasoning & Function Calling)" },
                { value: "gpt-4o-mini", label: "gpt-4o-mini (Fast & Cost Efficient)" },
                { value: "gpt-4.5-preview", label: "gpt-4.5-preview" },
                { value: "o1", label: "o1 (Deep Reasoning)" },
                { value: "o3-mini", label: "o3-mini (High Speed Reasoning)" },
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

          <div style={{ display: "flex", gap: 12, alignItems: "center", marginTop: 8 }}>
            <Button
              type="default"
              icon={testing.openai ? <Spin size="small" /> : <ThunderboltOutlined />}
              loading={testing.openai}
              onClick={() => handleTest("openai")}
            >
              Test Connection
            </Button>
            {testResults.openai && (
              <Tag
                color={testResults.openai.success ? "success" : "error"}
                icon={testResults.openai.success ? <CheckCircleOutlined /> : <CloseCircleOutlined />}
              >
                {testResults.openai.message}
              </Tag>
            )}
          </div>
        </div>
      ),
    },
    {
      key: "deepseek",
      label: (
        <span style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <ThunderboltOutlined style={{ color: "#4f46e5" }} />
          DeepSeek
          {formData.active_provider === "deepseek" && (
            <Tag color="success" style={{ marginLeft: 4, fontSize: 10 }}>Active</Tag>
          )}
        </span>
      ),
      children: (
        <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          <div className={styles.formGroup}>
            <label className={styles.label}>
              <KeyOutlined style={{ marginRight: 6 }} />
              DeepSeek API Key
            </label>
            <div style={{ display: "flex", gap: 8 }}>
              <input
                type={showKeys.deepseek ? "text" : "password"}
                className={styles.input}
                placeholder="sk-..."
                value={formData.deepseek_key}
                onChange={(e) => handleChange("deepseek_key", e.target.value)}
                style={{ flex: 1 }}
              />
              <Button
                icon={showKeys.deepseek ? <EyeInvisibleOutlined /> : <EyeOutlined />}
                onClick={() => toggleShowKey("deepseek")}
              />
            </div>
            <span style={{ fontSize: 12, color: "#94a3b8" }}>
              API key from platform.deepseek.com
            </span>
          </div>

          <div className={styles.formGroup}>
            <label className={styles.label}>
              <SettingOutlined style={{ marginRight: 6 }} />
              Model Name
            </label>
            <Select
              value={formData.deepseek_model}
              onChange={(val) => handleChange("deepseek_model", val)}
              style={{ width: "100%", height: 42 }}
              options={[
                { value: "deepseek-chat", label: "deepseek-chat (V3 - Fast & Highly Accurate SQL generation)" },
                { value: "deepseek-reasoner", label: "deepseek-reasoner (R1 - Deep Chain of Thought)" },
              ]}
            />
          </div>

          <div className={styles.formGroup}>
            <label className={styles.label}>
              <ApiOutlined style={{ marginRight: 6 }} />
              Base URL
            </label>
            <input
              type="text"
              className={styles.input}
              placeholder="https://api.deepseek.com"
              value={formData.deepseek_base_url}
              onChange={(e) => handleChange("deepseek_base_url", e.target.value)}
            />
          </div>

          <div style={{ display: "flex", gap: 12, alignItems: "center", marginTop: 8 }}>
            <Button
              type="default"
              icon={testing.deepseek ? <Spin size="small" /> : <ThunderboltOutlined />}
              loading={testing.deepseek}
              onClick={() => handleTest("deepseek")}
            >
              Test Connection
            </Button>
            {testResults.deepseek && (
              <Tag
                color={testResults.deepseek.success ? "success" : "error"}
                icon={testResults.deepseek.success ? <CheckCircleOutlined /> : <CloseCircleOutlined />}
              >
                {testResults.deepseek.message}
              </Tag>
            )}
          </div>
        </div>
      ),
    },
    {
      key: "claude",
      label: (
        <span style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <RobotOutlined style={{ color: "#d97706" }} />
          Anthropic Claude
          {formData.active_provider === "claude" && (
            <Tag color="success" style={{ marginLeft: 4, fontSize: 10 }}>Active</Tag>
          )}
        </span>
      ),
      children: (
        <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          <div className={styles.formGroup}>
            <label className={styles.label}>
              <KeyOutlined style={{ marginRight: 6 }} />
              Anthropic Claude API Key
            </label>
            <div style={{ display: "flex", gap: 8 }}>
              <input
                type={showKeys.claude ? "text" : "password"}
                className={styles.input}
                placeholder="sk-ant-api03-..."
                value={formData.claude_key}
                onChange={(e) => handleChange("claude_key", e.target.value)}
                style={{ flex: 1 }}
              />
              <Button
                icon={showKeys.claude ? <EyeInvisibleOutlined /> : <EyeOutlined />}
                onClick={() => toggleShowKey("claude")}
              />
            </div>
            <span style={{ fontSize: 12, color: "#94a3b8" }}>
              API key from console.anthropic.com
            </span>
          </div>

          <div className={styles.formGroup}>
            <label className={styles.label}>
              <SettingOutlined style={{ marginRight: 6 }} />
              Model Name
            </label>
            <Select
              value={formData.claude_model}
              onChange={(val) => handleChange("claude_model", val)}
              style={{ width: "100%", height: 42 }}
              options={[
                { value: "claude-3-7-sonnet-20250219", label: "claude-3-7-sonnet (Latest & Most Intelligent)" },
                { value: "claude-3-5-sonnet-20241022", label: "claude-3-5-sonnet (Industry Standard for Code & SQL)" },
                { value: "claude-3-5-haiku-20241022", label: "claude-3-5-haiku (Lightning Fast)" },
                { value: "claude-3-opus-20240229", label: "claude-3-opus (Complex Analytical Tasks)" },
              ]}
            />
          </div>

          <div style={{ display: "flex", gap: 12, alignItems: "center", marginTop: 8 }}>
            <Button
              type="default"
              icon={testing.claude ? <Spin size="small" /> : <ThunderboltOutlined />}
              loading={testing.claude}
              onClick={() => handleTest("claude")}
            >
              Test Connection
            </Button>
            {testResults.claude && (
              <Tag
                color={testResults.claude.success ? "success" : "error"}
                icon={testResults.claude.success ? <CheckCircleOutlined /> : <CloseCircleOutlined />}
              >
                {testResults.claude.message}
              </Tag>
            )}
          </div>
        </div>
      ),
    },
  ];

  return (
    <>
      <Head title="AI Models Configuration" />
      {contextHolder}

      <div className={styles.container}>
        {/* Header */}
        <div className={styles.headerCard}>
          <div className={styles.headerInfo}>
            <div
              className={styles.headerIcon}
              style={{ background: "linear-gradient(135deg, #6366f1, #8b5cf6)" }}
            >
              <RobotOutlined />
            </div>
            <div>
              <h1 className={styles.headerTitle}>AI Models & Providers</h1>
              <p className={styles.headerSubtitle}>
                Configure multi-model autonomous agent intelligence (OpenAI, DeepSeek, Claude) for the Enterprise AI Assistant. The agent directly executes read-only queries on your MySQL database views.
              </p>
            </div>
          </div>
        </div>

        <div className={styles.contentGrid}>
          {/* Main Configuration Card */}
          <div className={styles.card}>
            {/* Active Provider Selector */}
            <div
              style={{
                background: "#f8fafc",
                borderRadius: 12,
                padding: 16,
                marginBottom: 24,
                border: "1px solid #e2e8f0",
              }}
            >
              <div style={{ fontWeight: 700, marginBottom: 8, fontSize: 14, color: "#1e293b" }}>
                Active AI Engine:
              </div>
              <Radio.Group
                value={formData.active_provider}
                onChange={(e) => handleChange("active_provider", e.target.value)}
                buttonStyle="solid"
                size="large"
              >
                <Radio.Button value="openai">OpenAI (GPT-4o)</Radio.Button>
                <Radio.Button value="deepseek">DeepSeek (V3 / R1)</Radio.Button>
                <Radio.Button value="claude">Anthropic Claude</Radio.Button>
              </Radio.Group>
            </div>

            {/* Provider Tabs */}
            <Tabs
              activeKey={activeTab}
              onChange={setActiveTab}
              items={providerTabs}
              type="card"
            />

            {/* Save Button */}
            <div style={{ marginTop: 28, paddingTop: 18, borderTop: "1px solid #e2e8f0" }}>
              <Button
                type="primary"
                size="large"
                icon={<SaveOutlined />}
                loading={saving}
                onClick={handleSave}
                style={{
                  background: "#4f46e5",
                  borderColor: "#4f46e5",
                  padding: "0 28px",
                  height: 44,
                  fontWeight: 600,
                }}
              >
                Save AI Configuration
              </Button>
            </div>
          </div>

          {/* Right Column: Information & Architecture */}
          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            <Card title="Agent Security & Guardrails" bordered={false} style={{ borderRadius: 12 }}>
              <div style={{ display: "flex", flexDirection: "column", gap: 12, fontSize: 13, color: "#475569" }}>
                <div>
                  <strong style={{ color: "#0f172a" }}>🔒 Read-Only Execution:</strong>
                  <div>The agent loop executes strictly safe queries (`SELECT`, `SHOW`, `EXPLAIN`). Modification statements (`INSERT`, `UPDATE`, `DELETE`, `DROP`, `ALTER`) are blocked automatically.</div>
                </div>
                <div>
                  <strong style={{ color: "#0f172a" }}>🛡️ Isolated Views:</strong>
                  <div>Agent queries are routed to dedicated enterprise views (`ai_employees`, `ai_projects`, `ai_attendance_days`, etc.) to protect sensitive master tables.</div>
                </div>
                <div>
                  <strong style={{ color: "#0f172a" }}>⚡ Autonomous Tool Calling:</strong>
                  <div>The model inspects table schemas dynamically using `get_schema` and iteratively refines its SQL queries before delivering the final answer.</div>
                </div>
              </div>
            </Card>

            <Alert
              type="info"
              showIcon
              message="Active Engine Status"
              description={
                <span>
                  The AI Assistant currently uses{" "}
                  <strong>
                    {formData.active_provider === "openai"
                      ? `OpenAI (${formData.openai_model})`
                      : formData.active_provider === "deepseek"
                      ? `DeepSeek (${formData.deepseek_model})`
                      : `Claude (${formData.claude_model})`}
                  </strong>
                  . You can switch between providers anytime with zero downtime.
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
