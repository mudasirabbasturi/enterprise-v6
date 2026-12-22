import React, { useState, useMemo } from "react";
import { router } from "@inertiajs/react";
import axios from "axios";
import {
  Card,
  Row,
  Col,
  Table,
  Tabs,
  Tag,
  Button,
  Space,
  Input,
  Select,
  notification,
} from "antd";
import {
  RobotOutlined,
  CheckCircleOutlined,
  ClockCircleOutlined,
  DownloadOutlined,
  ReloadOutlined,
  SafetyCertificateOutlined,
  EyeOutlined,
  CheckOutlined,
} from "@ant-design/icons";
import ProjectAiAgentsModal from "@component/Project/ProjectAiAgentsModal";

const AiAgentsDashboard = ({ runs: initialRuns = [], desktopJobs: initialDesktopJobs = [] }) => {
  const [api, contextHolder] = notification.useNotification();
  const [runs, setRuns] = useState(initialRuns);
  const [desktopJobs, setDesktopJobs] = useState(initialDesktopJobs);
  const [search, setSearch] = useState("");
  const [approvalFilter, setApprovalFilter] = useState("all");
  const [activeProject, setActiveProject] = useState(null);
  const [approvingId, setApprovingId] = useState(null);

  const reloadRuns = () => {
    router.reload({
      only: ["runs", "desktopJobs"],
      onSuccess: (page) => {
        if (page?.props?.runs) setRuns(page.props.runs);
        if (page?.props?.desktopJobs) setDesktopJobs(page.props.desktopJobs);
      },
    });
  };

  const quickApprove = async (record) => {
    setApprovingId(record.project_id);
    try {
      await axios.post(`/projects/${record.project_id}/ai-agents/approval`, {
        status: "approved",
        note: "Quick-approved from AI Agent Pipeline Dashboard",
      });
      setRuns((prev) =>
        prev.map((r) =>
          r.project_id === record.project_id
            ? { ...r, approval_status: "approved", approval_by: "You" }
            : r
        )
      );
      api.success({
        message: "Draft Approved",
        description: `${record.project_title} marked as Approved.`,
        placement: "topRight",
      });
    } catch (err) {
      api.error({
        message: "Approval Failed",
        description: err.response?.data?.message || err.message,
        placement: "topRight",
      });
    } finally {
      setApprovingId(null);
    }
  };

  const filteredRuns = useMemo(() => {
    const q = search.trim().toLowerCase();
    return runs.filter((r) => {
      if (approvalFilter !== "all" && r.approval_status !== approvalFilter) {
        return false;
      }
      if (!q) return true;
      return (
        String(r.project_title || "").toLowerCase().includes(q) ||
        String(r.client_name || "").toLowerCase().includes(q) ||
        String(r.project_status || "").toLowerCase().includes(q)
      );
    });
  }, [runs, search, approvalFilter]);

  const stats = useMemo(() => {
    const total = runs.length;
    const pending = runs.filter((r) => r.approval_status === "pending_review").length;
    const approved = runs.filter((r) => r.approval_status === "approved").length;
    const scored = runs.filter((r) => typeof r.qa_score === "number");
    const avgQa = scored.length
      ? Math.round(scored.reduce((acc, r) => acc + r.qa_score, 0) / scored.length)
      : 0;
    return { total, pending, approved, avgQa };
  }, [runs]);

  const columns = [
    {
      title: "Project",
      dataIndex: "project_title",
      key: "project_title",
      render: (text, record) => (
        <div>
          <div style={{ fontWeight: 600, color: "#0f172a" }}>{text}</div>
          <div style={{ fontSize: 12, color: "#64748b" }}>
            {record.client_name} · <Tag style={{ fontSize: 10 }}>{record.project_status}</Tag>
          </div>
        </div>
      ),
    },
    {
      title: "Scope",
      key: "scope",
      width: 145,
      render: (_, r) =>
        r.scope_complexity ? (
          <Space direction="vertical" size={2}>
            <Tag color="purple" style={{ margin: 0 }}>{r.scope_complexity}</Tag>
            {r.suggested_points != null && (
              <span style={{ fontSize: 11, color: "#475569" }}>
                Suggested: {r.suggested_points} pts
              </span>
            )}
          </Space>
        ) : (
          <Tag>Not run</Tag>
        ),
    },
    {
      title: "Draft BOQ",
      key: "boq",
      width: 145,
      render: (_, r) =>
        r.boq_items_count > 0 ? (
          <div>
            <div style={{ fontWeight: 700, color: "#15803d" }}>
              ${Number(r.boq_total || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </div>
            <div style={{ fontSize: 11, color: "#64748b" }}>{r.boq_items_count} line items</div>
          </div>
        ) : (
          <Tag>—</Tag>
        ),
    },
    {
      title: "QA Audit",
      key: "qa",
      width: 125,
      render: (_, r) =>
        r.qa_status ? (
          <Tag color={r.qa_status === "PASS" ? "success" : "warning"}>
            {r.qa_status} ({r.qa_score ?? 0}/100)
          </Tag>
        ) : (
          <Tag>—</Tag>
        ),
    },
    {
      title: "Approval",
      dataIndex: "approval_status",
      key: "approval_status",
      width: 160,
      render: (status, r) => (
        <div>
          <Tag
            color={
              status === "approved"
                ? "success"
                : status === "revision_requested"
                ? "error"
                : "warning"
            }
          >
            {status === "approved"
              ? "APPROVED"
              : status === "revision_requested"
              ? "REVISION"
              : "PENDING"}
          </Tag>
          {r.approval_by && (
            <div style={{ fontSize: 11, color: "#64748b" }}>by {r.approval_by}</div>
          )}
        </div>
      ),
    },
    {
      title: "Updated",
      dataIndex: "updated_at",
      key: "updated_at",
      width: 145,
      render: (v) => (
        <span style={{ fontSize: 12, color: "#475569" }}>
          {v ? new Date(v).toLocaleString() : "—"}
        </span>
      ),
    },
    {
      title: "Actions",
      key: "actions",
      width: 240,
      render: (_, r) => (
        <Space size={6} wrap>
          <Button
            size="small"
            type="primary"
            icon={<EyeOutlined />}
            style={{ background: "#7c3aed", borderColor: "#7c3aed" }}
            onClick={() =>
              setActiveProject({ id: r.project_id, project_title: r.project_title })
            }
          >
            Workspace
          </Button>
          {r.boq_items_count > 0 && (
            <Button
              size="small"
              icon={<DownloadOutlined />}
              onClick={() =>
                window.open(`/projects/${r.project_id}/ai-agents/export-boq`, "_blank")
              }
            >
              BOQ
            </Button>
          )}
          {r.approval_status !== "approved" && (
            <Button
              size="small"
              icon={<CheckOutlined />}
              loading={approvingId === r.project_id}
              style={{ color: "#15803d", borderColor: "#86efac" }}
              onClick={() => quickApprove(r)}
            >
              Approve
            </Button>
          )}
        </Space>
      ),
    },
  ];

  return (
    <div style={{ padding: "16px 20px" }}>
      {contextHolder}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: 12,
          marginBottom: 16,
        }}
      >
        <div>
          <h2 style={{ margin: 0, display: "flex", alignItems: "center", gap: 8 }}>
            <RobotOutlined style={{ color: "#7c3aed" }} />
            AI Agent Pipeline &amp; Approval Dashboard
          </h2>
          <div style={{ fontSize: 13, color: "#64748b" }}>
            Monitor Scope, Excel BOQ, and QA Audit runs across all projects and approve drafts.
          </div>
        </div>
        <Button icon={<ReloadOutlined />} onClick={reloadRuns}>
          Refresh
        </Button>
      </div>

      {/* KPI Cards */}
      <Row gutter={[14, 14]} style={{ marginBottom: 16 }}>
        <Col xs={24} sm={12} md={6}>
          <Card size="small" style={{ borderRadius: 10 }}>
            <div style={{ fontSize: 12, color: "#64748b" }}>Total AI Runs</div>
            <div style={{ fontSize: 26, fontWeight: 700, color: "#7c3aed" }}>
              <RobotOutlined style={{ marginRight: 8, fontSize: 20 }} />
              {stats.total}
            </div>
          </Card>
        </Col>
        <Col xs={24} sm={12} md={6}>
          <Card size="small" style={{ borderRadius: 10 }}>
            <div style={{ fontSize: 12, color: "#64748b" }}>Pending Approval</div>
            <div style={{ fontSize: 26, fontWeight: 700, color: "#d97706" }}>
              <ClockCircleOutlined style={{ marginRight: 8, fontSize: 20 }} />
              {stats.pending}
            </div>
          </Card>
        </Col>
        <Col xs={24} sm={12} md={6}>
          <Card size="small" style={{ borderRadius: 10 }}>
            <div style={{ fontSize: 12, color: "#64748b" }}>Approved Drafts</div>
            <div style={{ fontSize: 26, fontWeight: 700, color: "#16a34a" }}>
              <CheckCircleOutlined style={{ marginRight: 8, fontSize: 20 }} />
              {stats.approved}
            </div>
          </Card>
        </Col>
        <Col xs={24} sm={12} md={6}>
          <Card size="small" style={{ borderRadius: 10 }}>
            <div style={{ fontSize: 12, color: "#64748b" }}>Avg QA Score</div>
            <div style={{ fontSize: 26, fontWeight: 700, color: "#2563eb" }}>
              <SafetyCertificateOutlined style={{ marginRight: 8, fontSize: 20 }} />
              {stats.avgQa}/100
            </div>
          </Card>
        </Col>
      </Row>

      {/* Tabs: AI Runs + Desktop 8-Agent Marking Queue */}
      <Card size="small" style={{ borderRadius: 10 }}>
        <Tabs
          items={[
            {
              key: "runs",
              label: `AI Pipeline Runs (${runs.length})`,
              children: (
                <>
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      flexWrap: "wrap",
                      gap: 10,
                      marginBottom: 12,
                    }}
                  >
                    <Input.Search
                      placeholder="Search by project, client, or status..."
                      allowClear
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      style={{ maxWidth: 320 }}
                    />
                    <Select
                      value={approvalFilter}
                      onChange={setApprovalFilter}
                      style={{ width: 190 }}
                      options={[
                        { value: "all", label: "All Approval States" },
                        { value: "pending_review", label: "Pending Review" },
                        { value: "approved", label: "Approved" },
                        { value: "revision_requested", label: "Revision Requested" },
                      ]}
                    />
                  </div>

                  <Table
                    size="middle"
                    rowKey="project_id"
                    columns={columns}
                    dataSource={filteredRuns}
                    pagination={{ pageSize: 15, showSizeChanger: true }}
                    scroll={{ x: 960 }}
                    locale={{
                      emptyText:
                        "No AI Agent runs yet. Open any project in All Projects and click the purple 🤖 button to run the pipeline.",
                    }}
                  />
                </>
              ),
            },
            {
              key: "desktop",
              label: `Desktop Marking Queue — Agents 2–5 (${desktopJobs.length})`,
              children: (
                <Table
                  size="middle"
                  rowKey="id"
                  dataSource={desktopJobs}
                  pagination={{ pageSize: 12 }}
                  scroll={{ x: 900 }}
                  columns={[
                    {
                      title: "Project",
                      render: (_, j) => (
                        <div>
                          <strong>{j.project_title}</strong>
                          <div style={{ fontSize: 11, color: "#64748b" }}>
                            #{j.project_id} · {j.client_name}
                          </div>
                        </div>
                      ),
                    },
                    {
                      title: "Target Trades",
                      dataIndex: "target_trades",
                      render: (trades = []) => (
                        <Space size={4} wrap>
                          {(trades || []).map((t) => (
                            <Tag key={t} color="purple">{t.toUpperCase()}</Tag>
                          ))}
                        </Space>
                      ),
                    },
                    {
                      title: "8-Agent Stage",
                      render: (_, j) => (
                        <Tag color="geekblue">Stage {j.agent_stage || 1} / 8</Tag>
                      ),
                    },
                    {
                      title: "Status & Visual QA",
                      render: (_, j) => (
                        <Space size={4}>
                          <Tag color={j.status === "completed" ? "success" : j.status === "failed" ? "error" : "processing"}>
                            {String(j.status || "pending").toUpperCase()}
                          </Tag>
                          {j.visual_qa_status && (
                            <Tag color={j.visual_qa_status === "PASS" ? "green" : "orange"}>
                              Visual QA: {j.visual_qa_status}
                            </Tag>
                          )}
                        </Space>
                      ),
                    },
                    {
                      title: "Deliverables",
                      render: (_, j) => (
                        <Space size={6}>
                          {j.marked_pdf_url && (
                            <Button
                              size="small"
                              type="primary"
                              icon={<DownloadOutlined />}
                              style={{ background: "#16a34a", borderColor: "#16a34a" }}
                              href={j.marked_pdf_url}
                              target="_blank"
                            >
                              Marked PDF
                            </Button>
                          )}
                          <Button
                            size="small"
                            icon={<EyeOutlined />}
                            onClick={() =>
                              setActiveProject({ id: j.project_id, project_title: j.project_title })
                            }
                          >
                            Workspace
                          </Button>
                        </Space>
                      ),
                    },
                  ]}
                />
              ),
            },
          ]}
        />
      </Card>

      <ProjectAiAgentsModal
        project={activeProject}
        open={Boolean(activeProject)}
        onClose={() => setActiveProject(null)}
        onStateUpdated={reloadRuns}
      />
    </div>
  );
};

export default AiAgentsDashboard;
