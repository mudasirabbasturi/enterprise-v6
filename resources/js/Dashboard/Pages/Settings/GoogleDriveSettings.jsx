import React, { useState, useEffect } from "react";
import { Head } from "@inertiajs/react";
import axios from "axios";
import {
  CloudUploadOutlined,
  CheckCircleOutlined,
  CloseCircleOutlined,
  SaveOutlined,
  SyncOutlined,
  FolderOutlined,
  KeyOutlined,
  SafetyCertificateOutlined,
  LoadingOutlined,
  GoogleOutlined,
  DisconnectOutlined,
} from "@ant-design/icons";
import { notification, Spin } from "antd";
import styles from "./GoogleDriveSettings.module.css";

const GoogleDriveSettings = () => {
  const [api, contextHolder] = notification.useNotification();

  const [loading, setLoading] = useState(true);
  const [testing, setTesting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [connectingOAuth, setConnectingOAuth] = useState(false);

  const [authMode, setAuthMode] = useState("oauth2");
  const [folderId, setFolderId] = useState("1FuuCUVEv-jNQfufj-8g4IkSO0RP6s1XX");
  const [oauthClientId, setOauthClientId] = useState("");
  const [oauthClientSecret, setOauthClientSecret] = useState("");
  const [hasOAuthSecret, setHasOAuthSecret] = useState(false);
  const [oauthConnected, setOauthConnected] = useState(false);
  const [oauthEmail, setOauthEmail] = useState("");
  const [serviceAccountEmail, setServiceAccountEmail] = useState("");
  const [credentialsPath, setCredentialsPath] = useState("");
  const [testResult, setTestResult] = useState(null);

  const redirectUri = `${window.location.origin}/api/settings/google-drive/oauth-callback`;

  const loadSettings = async () => {
    setLoading(true);
    try {
      const res = await axios.get("/api/settings/google-drive");
      if (res.data && res.data.success && res.data.data) {
        const d = res.data.data;
        setFolderId(d.folder_id || "");
        setAuthMode(d.auth_mode || "oauth2");
        setOauthClientId(d.oauth_client_id || "");
        setHasOAuthSecret(Boolean(d.has_oauth_client_secret));
        setOauthConnected(Boolean(d.oauth_connected));
        setOauthEmail(d.oauth_email || "");
        setServiceAccountEmail(d.service_account_email || "");
        setCredentialsPath(d.credentials_path || "");
      }
    } catch (err) {
      api.error({
        message: "Error",
        description: err.response?.data?.message || err.message || "Failed to load Google Drive settings",
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSettings();
  }, []);

  useEffect(() => {
    const handleMessage = (event) => {
      if (event.data?.type === "GOOGLE_DRIVE_OAUTH_SUCCESS") {
        api.success({
          message: "Google Account Connected",
          description: `Connected as ${event.data.email || "Google User"}`,
        });
        setConnectingOAuth(false);
        loadSettings();
      } else if (event.data?.type === "GOOGLE_DRIVE_OAUTH_ERROR") {
        api.error({
          message: "OAuth Failed",
          description: event.data.message || "Google authorization failed.",
        });
        setConnectingOAuth(false);
      }
    };
    window.addEventListener("message", handleMessage);
    return () => window.removeEventListener("message", handleMessage);
  }, []);

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await axios.post("/api/settings/google-drive/update", {
        folder_id: folderId,
        auth_mode: authMode,
        oauth_client_id: oauthClientId,
        oauth_client_secret: oauthClientSecret,
      });

      if (res.data?.success) {
        api.success({
          message: "Success",
          description: res.data.message || "Google Drive configuration saved successfully.",
        });
        setOauthClientSecret("");
        loadSettings();
      }
    } catch (err) {
      api.error({
        message: "Error",
        description: err.response?.data?.message || err.message || "Failed to save settings.",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleTest = async () => {
    setTesting(true);
    setTestResult(null);
    try {
      const res = await axios.post("/api/settings/google-drive/test", {
        folder_id: folderId,
        auth_mode: authMode,
      });
      if (res.data?.success) {
        setTestResult({
          success: true,
          message: res.data.message || "Connected to Google Drive successfully!",
          folderName: res.data.data?.folder_name,
        });
        api.success({
          message: "Connected",
          description: res.data.message,
        });
      }
    } catch (err) {
      const msg = err.response?.data?.message || err.message || "Connection failed.";
      setTestResult({ success: false, message: msg });
      api.error({
        message: "Connection Failed",
        description: msg,
      });
    } finally {
      setTesting(false);
    }
  };

  const handleConnectOAuth = async () => {
    setConnectingOAuth(true);
    try {
      const res = await axios.post("/api/settings/google-drive/oauth-url", {
        redirect_uri: redirectUri,
        oauth_client_id: oauthClientId,
        oauth_client_secret: oauthClientSecret,
        folder_id: folderId,
      });

      if (res.data?.success && res.data.data?.auth_url) {
        const width = 600;
        const height = 700;
        const left = window.screen.width / 2 - width / 2;
        const top = window.screen.height / 2 - height / 2;
        window.open(
          res.data.data.auth_url,
          "GoogleDriveOAuth",
          `width=${width},height=${height},top=${top},left=${left},resizable=yes,scrollbars=yes`
        );
      }
    } catch (err) {
      api.error({
        message: "OAuth Error",
        description: err.response?.data?.message || "Failed to initiate Google OAuth 2.0 flow.",
      });
      setConnectingOAuth(false);
    }
  };

  const handleDisconnectOAuth = async () => {
    if (!window.confirm("Disconnect your Google Drive account? Screenshot uploads will stop until reconnected.")) {
      return;
    }
    try {
      const res = await axios.post("/api/settings/google-drive/disconnect-oauth");
      if (res.data?.success) {
        api.success({
          message: "Disconnected",
          description: "Google Drive OAuth account disconnected.",
        });
        loadSettings();
      }
    } catch (err) {
      api.error({
        message: "Error",
        description: err.response?.data?.message || "Failed to disconnect account.",
      });
    }
  };

  return (
    <>
      <Head title="Google Drive Storage Settings" />
      {contextHolder}

      <div className={styles.container}>
        {/* Header Banner */}
        <div className={styles.headerCard}>
          <div className={styles.headerInfo}>
            <div className={styles.headerIcon}>
              <CloudUploadOutlined />
            </div>
            <div>
              <h1 className={styles.headerTitle}>Google Drive Cloud Storage</h1>
              <p className={styles.headerSubtitle}>
                Store tracker screenshot images directly to Google Drive. Local disk storage stays clean with zero clutter.
              </p>
            </div>
          </div>
        </div>

        {loading ? (
          <div style={{ textAlign: "center", padding: "60px 0" }}>
            <Spin size="large" tip="Loading Google Drive Configuration..." />
          </div>
        ) : (
          <div className={styles.contentGrid}>
            {/* Left: Configuration Form */}
            <div className={styles.card}>
              <h3 className={styles.cardTitle}>Storage & Authentication</h3>

              <form onSubmit={handleSave} className={styles.form}>
                {/* Auth Mode Selection */}
                <div className={styles.formGroup}>
                  <label className={styles.label}>Authentication Method</label>
                  <div className={styles.authModeOptions}>
                    <label
                      className={`${styles.authOption} ${
                        authMode === "oauth2" ? styles.authOptionSelected : ""
                      }`}
                    >
                      <input
                        type="radio"
                        name="authMode"
                        value="oauth2"
                        checked={authMode === "oauth2"}
                        onChange={() => setAuthMode("oauth2")}
                      />
                      <div className={styles.authOptionContent}>
                        <div className={styles.authOptionHeader}>
                          <GoogleOutlined style={{ color: "#2563eb" }} />
                          <span className={styles.authOptionTitle}>Google OAuth 2.0 (Recommended)</span>
                        </div>
                        <span className={styles.authOptionDesc}>
                          Uses your personal or company Google Drive storage quota (15 GB free or Workspace tier).
                        </span>
                      </div>
                    </label>

                    <label
                      className={`${styles.authOption} ${
                        authMode === "service_account" ? styles.authOptionSelected : ""
                      }`}
                    >
                      <input
                        type="radio"
                        name="authMode"
                        value="service_account"
                        checked={authMode === "service_account"}
                        onChange={() => setAuthMode("service_account")}
                      />
                      <div className={styles.authOptionContent}>
                        <div className={styles.authOptionHeader}>
                          <SafetyCertificateOutlined style={{ color: "#059669" }} />
                          <span className={styles.authOptionTitle}>Google Service Account</span>
                        </div>
                        <span className={styles.authOptionDesc}>
                          Server-to-server with credentials JSON. Note: Google restricts 0-quota on personal folders.
                        </span>
                      </div>
                    </label>
                  </div>
                </div>

                {/* Target Folder ID */}
                <div className={styles.formGroup}>
                  <label className={styles.label}>
                    <FolderOutlined style={{ marginRight: "6px" }} />
                    Google Drive Folder ID
                  </label>
                  <input
                    type="text"
                    className={styles.input}
                    placeholder="e.g. 1FuuCUVEv-jNQfufj-8g4IkSO0RP6s1XX"
                    value={folderId}
                    onChange={(e) => setFolderId(e.target.value)}
                    required
                  />
                  <span className={styles.hint}>
                    Open your folder on Google Drive in a browser. The ID is the random string at the end of the URL.
                  </span>
                </div>

                {/* Conditional Fields: OAuth 2.0 */}
                {authMode === "oauth2" && (
                  <div className={styles.oauthSection}>
                    <div className={styles.formGroup}>
                      <label className={styles.label}>
                        <KeyOutlined style={{ marginRight: "6px" }} />
                        Google OAuth Client ID
                      </label>
                      <input
                        type="text"
                        className={styles.input}
                        placeholder="e.g. 123456789-abcdef.apps.googleusercontent.com"
                        value={oauthClientId}
                        onChange={(e) => setOauthClientId(e.target.value)}
                      />
                    </div>

                    <div className={styles.formGroup}>
                      <label className={styles.label}>Google OAuth Client Secret</label>
                      <input
                        type="password"
                        className={styles.input}
                        placeholder={hasOAuthSecret ? "•••••••••••••••• (Leave blank to keep current secret)" : "Enter Client Secret"}
                        value={oauthClientSecret}
                        onChange={(e) => setOauthClientSecret(e.target.value)}
                      />
                    </div>

                    <div className={styles.formGroup}>
                      <label className={styles.label}>Authorized Redirect URI for Google Cloud Console</label>
                      <div className={styles.copyBox}>
                        <code>{redirectUri}</code>
                      </div>
                      <span className={styles.hint}>
                        Add this exact redirect URI in Google Cloud Console &rarr; APIs & Services &rarr; Credentials &rarr; OAuth 2.0 Client IDs.
                      </span>
                    </div>

                    {/* OAuth Connection Status Banner */}
                    <div
                      className={`${styles.connectionBanner} ${
                        oauthConnected ? styles.bannerConnected : styles.bannerDisconnected
                      }`}
                    >
                      <div className={styles.bannerInfo}>
                        {oauthConnected ? (
                          <>
                            <CheckCircleOutlined style={{ color: "#059669", fontSize: "18px" }} />
                            <div>
                              <div className={styles.bannerTitle}>Google Account Connected</div>
                              <div className={styles.bannerSub}>Authorized Account: {oauthEmail || "Google User"}</div>
                            </div>
                          </>
                        ) : (
                          <>
                            <CloseCircleOutlined style={{ color: "#d97706", fontSize: "18px" }} />
                            <div>
                              <div className={styles.bannerTitle}>Google Account Not Connected</div>
                              <div className={styles.bannerSub}>Connect your account to grant write permission.</div>
                            </div>
                          </>
                        )}
                      </div>

                      <div className={styles.bannerActions}>
                        {oauthConnected ? (
                          <button
                            type="button"
                            className={styles.btnDisconnect}
                            onClick={handleDisconnectOAuth}
                          >
                            <DisconnectOutlined /> Disconnect
                          </button>
                        ) : (
                          <button
                            type="button"
                            className={styles.btnConnect}
                            onClick={handleConnectOAuth}
                            disabled={connectingOAuth || !oauthClientId}
                          >
                            {connectingOAuth ? <LoadingOutlined /> : <GoogleOutlined />}
                            {connectingOAuth ? "Connecting..." : "Connect Google Account"}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {/* Conditional Fields: Service Account */}
                {authMode === "service_account" && (
                  <div className={styles.saSection}>
                    <div className={styles.saInfo}>
                      <div>
                        <strong>Service Account Email:</strong>
                        <div>{serviceAccountEmail || "Not loaded (check credentials file)"}</div>
                      </div>
                      <div style={{ marginTop: "8px" }}>
                        <strong>Credentials Key Path:</strong>
                        <div style={{ wordBreak: "break-all", fontSize: "12px", color: "#64748b" }}>
                          {credentialsPath}
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* Submit & Action Buttons */}
                <div className={styles.formActions}>
                  <button
                    type="submit"
                    className={styles.btnPrimary}
                    disabled={saving}
                  >
                    {saving ? <LoadingOutlined /> : <SaveOutlined />}
                    {saving ? "Saving..." : "Save Settings"}
                  </button>

                  <button
                    type="button"
                    className={styles.btnSecondary}
                    onClick={handleTest}
                    disabled={testing}
                  >
                    {testing ? <LoadingOutlined /> : <SyncOutlined />}
                    {testing ? "Testing..." : "Test Connection"}
                  </button>
                </div>
              </form>
            </div>

            {/* Right: Live Connection Test & Status */}
            <div className={styles.sideCol}>
              <div className={styles.card}>
                <h3 className={styles.cardTitle}>Connection Diagnostic</h3>
                <p className={styles.sideDesc}>
                  Validate whether your Google Drive account or Service Account can upload and delete files in the specified folder.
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
                        {testResult.success ? "Verification Passed" : "Verification Failed"}
                      </span>
                    </div>
                    <p className={styles.testResultMsg}>{testResult.message}</p>
                    {testResult.folderName && (
                      <div className={styles.folderBadge}>
                        <FolderOutlined /> Folder: <strong>{testResult.folderName}</strong>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className={styles.emptyTestBox}>
                    <SyncOutlined style={{ fontSize: "24px", color: "#94a3b8", marginBottom: "8px" }} />
                    <div>Click "Test Connection" to perform a real-time upload test.</div>
                  </div>
                )}
              </div>

              {/* Instructions Guide */}
              <div className={styles.card}>
                <h3 className={styles.cardTitle}>Quick Setup Guide</h3>
                <ol className={styles.stepsList}>
                  <li>
                    Create a dedicated folder on <strong>Google Drive</strong> (e.g. <code>Enterprise Screenshots</code>).
                  </li>
                  <li>
                    Copy the <strong>Folder ID</strong> from the browser URL bar into the field on the left.
                  </li>
                  <li>
                    Click <strong>Connect Google Account</strong> to authenticate with your Google account.
                  </li>
                  <li>
                    Click <strong>Test Connection</strong> to confirm that screenshots will upload seamlessly.
                  </li>
                </ol>
              </div>
            </div>
          </div>
        )}
      </div>
    </>
  );
};

export default GoogleDriveSettings;
