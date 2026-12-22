import React, { useState, useEffect } from "react";
import axios from "axios";
import {
  Modal,
  Button,
  Tabs,
  Tag,
  Space,
  InputNumber,
  Input,
  Alert,
  Table,
  Spin,
  Checkbox,
  Steps,
  notification,
} from "antd";
import {
  RobotOutlined,
  PlayCircleOutlined,
  DownloadOutlined,
  CheckCircleOutlined,
  WarningOutlined,
  FileTextOutlined,
  CalculatorOutlined,
  SafetyCertificateOutlined,
  CheckOutlined,
  CloseCircleOutlined,
} from "@ant-design/icons";
import SimpleBar from "simplebar-react";
import "simplebar-react/dist/simplebar.min.css";

const { TextArea } = Input;

const ProjectAiAgentsModal = ({ project, open, onClose, onStateUpdated }) => {
  const [api, contextHolder] = notification.useNotification();
  const [loading, setLoading] = useState(false);
  const [runningStage, setRunningStage] = useState(null);
  const [agentState, setAgentState] = useState(null);
  const [wastePct, setWastePct] = useState(10);
  const [csvText, setCsvText] = useState("");
  const [csvFile, setCsvFile] = useState(null);
  const [approvalNote, setApprovalNote] = useState("");
  const [applyPoints, setApplyPoints] = useState(false);
  const [savingApproval, setSavingApproval] = useState(false);
  const [dispatchingDesktop, setDispatchingDesktop] = useState(false);
  const [blueprintUrl, setBlueprintUrl] = useState("");
  const [targetTrades, setTargetTrades] = useState(["flooring_sf"]);

  useEffect(() => {
    if (!open || !project?.id) return;
    setLoading(true);
    setCsvText("");
    setCsvFile(null);
    setApplyPoints(false);
    axios
      .get(`/projects/${project.id}/ai-agents`)
      .then(({ data }) => {
        const st = data?.state || null;
        setAgentState(st);
        setApprovalNote(st?.approval?.note || "");
      })
      .catch(() => {
        setAgentState(null);
        setApprovalNote("");
      })
      .finally(() => setLoading(false));
  }, [open, project?.id]);

  const runStage = async (stage) => {
    if (!project?.id) return;
    setRunningStage(stage);
    try {
      const form = new FormData();
      form.append("stage", stage);
      form.append("waste_pct", String(wastePct ?? 10));
      if (csvFile) {
        form.append("takeoff_csv_file", csvFile);
      } else if (csvText.trim()) {
        form.append("takeoff_csv_text", csvText.trim());
      }

      const { data } = await axios.post(`/projects/${project.id}/ai-agents/run`, form, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      setAgentState(data?.state || null);
      if (onStateUpdated) onStateUpdated(data?.state || null);
      api.success({
        message: "AI Agents Completed",
        description: `Finished stage: ${stage.toUpperCase()}`,
        placement: "topRight",
      });
    } catch (err) {
      const msg = err.response?.data?.message || err.message || "AI Agent execution failed.";
      if (err.response?.data?.state) {
        setAgentState(err.response.data.state);
      }
      api.error({
        message: "AI Agent Error",
        description: msg,
        placement: "topRight",
      });
    } finally {
      setRunningStage(null);
    }
  };

  const submitApproval = async (status) => {
    if (!project?.id) return;
    setSavingApproval(true);
    try {
      const { data } = await axios.post(`/projects/${project.id}/ai-agents/approval`, {
        status,
        note: approvalNote,
        apply_suggested_points: status === "approved" && applyPoints,
      });
      setAgentState(data?.state || null);
      if (onStateUpdated) onStateUpdated(data?.state || null);
      api.success({
        message: status === "approved" ? "Draft Approved" : "Revision Requested",
        description:
          status === "approved" && applyPoints
            ? "AI draft approved and suggested project points applied."
            : `Approval status updated to ${status.replace("_", " ")}.`,
        placement: "topRight",
      });
    } catch (err) {
      api.error({
        message: "Approval Update Failed",
        description: err.response?.data?.message || err.message,
        placement: "topRight",
      });
    } finally {
      setSavingApproval(false);
    }
  };

  const dispatchToDesktop = async () => {
    if (!project?.id) return;
    setDispatchingDesktop(true);
    try {
      await axios.post(`/projects/${project.id}/ai-agents/dispatch-desktop`, {
        blueprint_url: blueprintUrl.trim(),
        target_trades: targetTrades,
      });
      api.success({
        message: "Dispatched to Desktop 8-Agent Pipeline",
        description: `${project.project_title} queued for Agents 2–5 (${targetTrades.join(", ")}).`,
        placement: "topRight",
      });
    } catch (err) {
      api.error({
        message: "Dispatch Failed",
        description: err.response?.data?.message || err.message,
        placement: "topRight",
      });
    } finally {
      setDispatchingDesktop(false);
    }
  };

  const scope = agentState?.scope || null;
  const boq = agentState?.boq || null;
  const qa = agentState?.qa || null;
  const approval = agentState?.approval || { status: "pending_review", by: null, note: "", at: null };
  const logs = agentState?.logs || [];

  const boqColumns = [
    { title: "CSI", dataIndex: "csi_code", key: "csi_code", width: 95 },
    { title: "Description", dataIndex: "description", key: "description" },
    { title: "Qty", dataIndex: "quantity", key: "quantity", width: 85, align: "right" },
    { title: "Unit", dataIndex: "unit", key: "unit", width: 65 },
    { title: "Waste %", dataIndex: "waste_pct", key: "waste_pct", width: 80, align: "right", render: (v) => `${v}%` },
    { title: "Adj. Qty", dataIndex: "adjusted_qty", key: "adjusted_qty", width: 95, align: "right" },
    { title: "Rate", dataIndex: "unit_rate", key: "unit_rate", width: 95, align: "right", render: (v) => `$${Number(v || 0).toFixed(2)}` },
    {
      title: "Total",
      dataIndex: "total",
      key: "total",
      width: 115,
      align: "right",
      render: (v) => <strong>${Number(v || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</strong>,
    },
  ];

  const tabItems = [
    {
      key: "scope",
      label: (
        <Space size={6}>
          <FileTextOutlined />
          1. Scope &amp; Intake
          {scope && <Tag color="green" style={{ margin: 0, fontSize: 10 }}>Done</Tag>}
        </Space>
      ),
      children: scope ? (
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <Alert type="info" showIcon message="Scope Summary" description={scope.summary || "—"} />
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
            <Tag color="purple">Complexity: {scope.complexity}</Tag>
            <Tag color="blue">Suggested Points: {scope.suggested_points} pts</Tag>
            {(scope.csi_trades || []).map((t, i) => (
              <Tag key={i} color="geekblue">{t}</Tag>
            ))}
          </div>
          <div>
            <div style={{ fontWeight: 700, marginBottom: 6 }}>Takeoff Scope Checklist ({scope.scope_checklist?.length || 0})</div>
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              {(scope.scope_checklist || []).map((c, idx) => (
                <div
                  key={idx}
                  style={{
                    padding: "8px 12px",
                    borderRadius: 8,
                    background: "#f8fafc",
                    border: "1px solid #e2e8f0",
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: 8,
                  }}
                >
                  <div>
                    <Tag style={{ fontFamily: "monospace" }}>{c.csi_code || "CSI"}</Tag>
                    <strong>{c.item}</strong>
                  </div>
                  <Space size={6}>
                    <Tag color="default">{c.unit || "LS"}</Tag>
                    <Tag color={c.priority === "High" ? "red" : "blue"}>{c.priority || "Normal"}</Tag>
                  </Space>
                </div>
              ))}
            </div>
          </div>
          {(scope.missing_info_flags || []).length > 0 && (
            <Alert
              type="warning"
              showIcon
              message="Missing Info / RFI Flags"
              description={
                <ul style={{ margin: 0, paddingLeft: 18 }}>
                  {scope.missing_info_flags.map((f, i) => (
                    <li key={i}>{f}</li>
                  ))}
                </ul>
              }
            />
          )}
        </div>
      ) : (
        <div style={{ padding: 24, textAlign: "center", color: "#64748b" }}>
          Click <strong>Run All Agents</strong> or <strong>Run Scope</strong> to analyze this project.
        </div>
      ),
    },
    {
      key: "boq",
      label: (
        <Space size={6}>
          <CalculatorOutlined />
          2. Draft Excel BOQ
          {boq && <Tag color="green" style={{ margin: 0, fontSize: 10 }}>{boq.items?.length || 0} items</Tag>}
        </Space>
      ),
      children: boq ? (
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
            <Space>
              <Tag color="blue">Source: {boq.source === "takeoff_csv" ? "Takeoff CSV" : "Scope Estimate"}</Tag>
              <Tag color="green" style={{ fontSize: 13, fontWeight: 700 }}>
                Grand Total: ${Number(boq.grand_total || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </Tag>
            </Space>
            <Button
              type="primary"
              size="small"
              icon={<DownloadOutlined />}
              style={{ background: "#16a34a", borderColor: "#16a34a" }}
              onClick={() => window.open(`/projects/${project.id}/ai-agents/export-boq`, "_blank")}
            >
              Download Excel (.csv with Formulas)
            </Button>
          </div>
          <Table
            size="small"
            pagination={false}
            rowKey={(_, idx) => String(idx)}
            columns={boqColumns}
            dataSource={boq.items || []}
            scroll={{ x: 700 }}
          />
          {boq.pricing_notes && (
            <div style={{ fontSize: 12, color: "#64748b" }}>
              <strong>Pricing Notes:</strong> {boq.pricing_notes}
            </div>
          )}
        </div>
      ) : (
        <div style={{ padding: 24, textAlign: "center", color: "#64748b" }}>
          Upload/paste a Bluebeam or PlanSwift Takeoff CSV above (optional) and click <strong>Run All Agents</strong>.
        </div>
      ),
    },
    {
      key: "qa",
      label: (
        <Space size={6}>
          <SafetyCertificateOutlined />
          3. QA &amp; Audit
          {qa && (
            <Tag color={qa.audit_status === "PASS" ? "success" : "warning"} style={{ margin: 0, fontSize: 10 }}>
              {qa.score}/100
            </Tag>
          )}
        </Space>
      ),
      children: qa ? (
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <Alert
            type={qa.audit_status === "PASS" ? "success" : "warning"}
            showIcon
            icon={qa.audit_status === "PASS" ? <CheckCircleOutlined /> : <WarningOutlined />}
            message={`QA Audit: ${qa.audit_status} (Score: ${qa.score}/100)`}
            description={qa.recommendation}
          />
          {(qa.missing_items || []).length > 0 && (
            <Alert
              type="error"
              showIcon
              message="Missing Scope Items"
              description={
                <ul style={{ margin: 0, paddingLeft: 18 }}>
                  {qa.missing_items.map((m, i) => <li key={i}>{m}</li>)}
                </ul>
              }
            />
          )}
          {(qa.warnings || []).length > 0 && (
            <Alert
              type="warning"
              showIcon
              message="Pricing / Formula Warnings"
              description={
                <ul style={{ margin: 0, paddingLeft: 18 }}>
                  {qa.warnings.map((w, i) => <li key={i}>{w}</li>)}
                </ul>
              }
            />
          )}
          {(qa.matched_items || []).length > 0 && (
            <div style={{ background: "#f0fdf4", border: "1px solid #bbf7d0", borderRadius: 8, padding: 12 }}>
              <div style={{ fontWeight: 700, color: "#166534", marginBottom: 6 }}>Verified &amp; Matched Items</div>
              <ul style={{ margin: 0, paddingLeft: 18, color: "#15803d", fontSize: 12 }}>
                {qa.matched_items.map((m, i) => <li key={i}>{m}</li>)}
              </ul>
            </div>
          )}
        </div>
      ) : (
        <div style={{ padding: 24, textAlign: "center", color: "#64748b" }}>
          Run the pipeline to audit the Draft BOQ against the project scope.
        </div>
      ),
    },
  ];

  return (
    <Modal
      open={open}
      onCancel={onClose}
      centered
      destroyOnClose
      width={960}
      footer={[
        <Button key="close" onClick={onClose}>
          Close
        </Button>,
      ]}
      title={
        <Space>
          <RobotOutlined style={{ color: "#7c3aed", fontSize: 18 }} />
          <span>Multi-Agent AI Pipeline — {project?.project_title || ""}</span>
          <Tag color="purple">8-Agent Pipeline</Tag>
        </Space>
      }
    >
      {contextHolder}
      {loading ? (
        <div style={{ padding: 40, textAlign: "center" }}>
          <Spin />
        </div>
      ) : (
        <SimpleBar autoHide={false} style={{ maxHeight: "74vh", paddingRight: 12 }}>
          <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            {/* 8-Agent Pipeline Stepper */}
            <div style={{ background: "#f5f3ff", border: "1px solid #ddd6fe", borderRadius: 10, padding: "10px 14px" }}>
              <Steps
                size="small"
                current={
                  approval.status === "approved"
                    ? 7
                    : qa
                    ? 6
                    : boq
                    ? 5
                    : scope
                    ? 1
                    : 0
                }
                items={[
                  { title: "1. Intake" },
                  { title: "2. Schedule" },
                  { title: "3. CAD Walls" },
                  { title: "4. Marking" },
                  { title: "5. Visual QA" },
                  { title: "6. Excel BOQ" },
                  { title: "7. Audit" },
                  { title: "8. Approve" },
                ]}
              />
            </div>

            {/* Controls Bar */}
            <div style={{ background: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: 10, padding: 12 }}>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center", justifyContent: "space-between", marginBottom: 10 }}>
                <Space wrap>
                  <Button
                    type="primary"
                    icon={<PlayCircleOutlined />}
                    loading={runningStage === "all"}
                    disabled={Boolean(runningStage)}
                    style={{ background: "#7c3aed", borderColor: "#7c3aed", fontWeight: 600 }}
                    onClick={() => runStage("all")}
                  >
                    Run All 3 Agents
                  </Button>
                  <Button size="small" loading={runningStage === "scope"} disabled={Boolean(runningStage)} onClick={() => runStage("scope")}>
                    1. Scope
                  </Button>
                  <Button size="small" loading={runningStage === "boq"} disabled={Boolean(runningStage)} onClick={() => runStage("boq")}>
                    2. Excel BOQ
                  </Button>
                  <Button size="small" loading={runningStage === "qa"} disabled={Boolean(runningStage)} onClick={() => runStage("qa")}>
                    3. QA Audit
                  </Button>
                  <Button
                    size="small"
                    type="dashed"
                    loading={dispatchingDesktop}
                    style={{ borderColor: "#2563eb", color: "#2563eb", fontWeight: 600 }}
                    onClick={dispatchToDesktop}
                  >
                    Dispatch to Desktop Agent (Agents 2–5)
                  </Button>
                </Space>
                <Space size={6}>
                  <span style={{ fontSize: 12, fontWeight: 600, color: "#475569" }}>Waste %:</span>
                  <InputNumber size="small" min={0} max={50} value={wastePct} onChange={(v) => setWastePct(v ?? 10)} style={{ width: 68 }} />
                </Space>
              </div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center", marginBottom: 8 }}>
                <Input
                  size="small"
                  placeholder="Optional Blueprint PDF URL / Drive Link for Desktop Agent..."
                  value={blueprintUrl}
                  onChange={(e) => setBlueprintUrl(e.target.value)}
                  style={{ flex: 1, minWidth: 240 }}
                />
                <Checkbox.Group
                  value={targetTrades}
                  onChange={setTargetTrades}
                  options={[
                    { label: "4A. Flooring (SF)", value: "flooring_sf" },
                    { label: "4B. Walls (LF)", value: "walls_lf" },
                    { label: "4C. Counts (EA)", value: "counts_ea" },
                  ]}
                />
              </div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center" }}>
                <input
                  type="file"
                  accept=".csv,.txt"
                  onChange={(e) => setCsvFile(e.target.files?.[0] || null)}
                  style={{ fontSize: 12 }}
                />
                <span style={{ fontSize: 11, color: "#64748b" }}>
                  Optional: Upload Bluebeam / PlanSwift Markup CSV (or paste below)
                </span>
              </div>
              {!csvFile && (
                <TextArea
                  rows={2}
                  style={{ marginTop: 8, fontSize: 12 }}
                  placeholder="Optional: Paste Bluebeam / PlanSwift takeoff CSV rows here..."
                  value={csvText}
                  onChange={(e) => setCsvText(e.target.value)}
                />
              )}
            </div>

            {/* Human-in-the-Loop Approval Bar */}
            {(scope || boq) && (
              <div
                style={{
                  background:
                    approval.status === "approved"
                      ? "#f0fdf4"
                      : approval.status === "revision_requested"
                      ? "#fef2f2"
                      : "#fffbeb",
                  border: `1px solid ${
                    approval.status === "approved"
                      ? "#86efac"
                      : approval.status === "revision_requested"
                      ? "#fca5a5"
                      : "#fde68a"
                  }`,
                  borderRadius: 10,
                  padding: 12,
                  display: "flex",
                  flexDirection: "column",
                  gap: 8,
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
                  <Space wrap>
                    <strong style={{ fontSize: 13 }}>Manager Approval Gate:</strong>
                    <Tag
                      color={
                        approval.status === "approved"
                          ? "success"
                          : approval.status === "revision_requested"
                          ? "error"
                          : "warning"
                      }
                      style={{ fontWeight: 600 }}
                    >
                      {approval.status === "approved"
                        ? "APPROVED"
                        : approval.status === "revision_requested"
                        ? "REVISION REQUESTED"
                        : "PENDING REVIEW"}
                    </Tag>
                    {approval.by && (
                      <span style={{ fontSize: 12, color: "#475569" }}>
                        by <strong>{approval.by}</strong>
                        {approval.at ? ` · ${new Date(approval.at).toLocaleString()}` : ""}
                      </span>
                    )}
                  </Space>
                  <Space wrap>
                    <Button
                      type="primary"
                      size="small"
                      icon={<CheckOutlined />}
                      loading={savingApproval}
                      style={{ background: "#16a34a", borderColor: "#16a34a" }}
                      onClick={() => submitApproval("approved")}
                    >
                      Approve Draft
                    </Button>
                    <Button
                      danger
                      size="small"
                      icon={<CloseCircleOutlined />}
                      loading={savingApproval}
                      onClick={() => submitApproval("revision_requested")}
                    >
                      Request Revision
                    </Button>
                  </Space>
                </div>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center" }}>
                  <Input
                    size="small"
                    placeholder="Optional manager review note..."
                    value={approvalNote}
                    onChange={(e) => setApprovalNote(e.target.value)}
                    style={{ flex: 1, minWidth: 220 }}
                  />
                  {scope?.suggested_points > 0 && (
                    <Checkbox checked={applyPoints} onChange={(e) => setApplyPoints(e.target.checked)}>
                      <span style={{ fontSize: 12 }}>
                        Apply suggested points ({scope.suggested_points} pts) on Approve
                      </span>
                    </Checkbox>
                  )}
                </div>
              </div>
            )}

            {/* Agent Results Tabs */}
            <Tabs items={tabItems} />

            {/* Execution Audit Log */}
            {logs.length > 0 && (
              <div style={{ fontSize: 11, color: "#64748b", borderTop: "1px solid #e2e8f0", paddingTop: 8 }}>
                <strong>Recent Agent Runs:</strong>{" "}
                {logs.slice(-4).map((l, i) => (
                  <Tag key={i} color={l.status === "success" ? "green" : "red"} style={{ fontSize: 10 }}>
                    {l.agent} ({l.duration_ms}ms)
                  </Tag>
                ))}
              </div>
            )}
          </div>
        </SimpleBar>
      )}
    </Modal>
  );
};

export default ProjectAiAgentsModal;
