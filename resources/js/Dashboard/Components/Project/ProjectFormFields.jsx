import React, { useMemo } from "react";
import { Row, Col, Card, Tabs, Badge, Tag } from "antd";
import {
  FolderOpenOutlined,
  SlidersOutlined,
  DollarOutlined,
  FileTextOutlined,
  LinkOutlined,
} from "@ant-design/icons";
import { Input, Select, DatePicker, dayjs, InputNumber } from "@shared/ui";
import ReactQuill from "react-quill-new";
import "react-quill-new/dist/quill.snow.css";

const STATUS_OPTIONS = [
  { value: "Planned", label: "Planned" },
  { value: "Pending", label: "Pending" },
  { value: "Takeoff On Progress", label: "Takeoff On Progress" },
  { value: "Pricing On Progress", label: "Pricing On Progress" },
  { value: "Completed", label: "Completed" },
  { value: "Hold", label: "Hold" },
  { value: "Revision", label: "Revision" },
  { value: "Cancelled", label: "Cancelled" },
  { value: "Deliver", label: "Deliver" },
];

const hasHtmlContent = (val) => {
  if (!val || typeof val !== "string") return false;
  const stripped = val.replace(/<[^>]*>/g, "").replace(/&nbsp;/g, "").trim();
  return stripped.length > 0;
};

const FieldLabel = ({ children, required = false }) => (
  <div
    style={{
      fontSize: 12,
      fontWeight: 600,
      color: "#334155",
      marginBottom: 5,
      lineHeight: 1.3,
      fontFamily: "inherit",
    }}
  >
    {children}
    {required && <span style={{ color: "#ef4444", marginLeft: 3 }}>*</span>}
  </div>
);

const SectionTitle = ({ icon, title, badge }) => (
  <div style={{ display: "flex", alignItems: "center", gap: 8, fontFamily: "inherit" }}>
    <span
      style={{
        width: 26,
        height: 26,
        borderRadius: 7,
        background: "#eff6ff",
        color: "#1677ff",
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        fontSize: 13,
      }}
    >
      {icon}
    </span>
    <span style={{ fontWeight: 700, fontSize: 14, color: "#0f172a" }}>{title}</span>
    {badge}
  </div>
);

const ProjectFormFields = ({
  mode = "add",
  values,
  onChangeValue,
  clients = [],
  loading = false,
  perms = {},
}) => {
  const finalPrice = useMemo(() => {
    const b = Number(values.budget_total || 0);
    const d = Number(values.deduction_amount || 0);
    if (values.budget_total == null && values.deduction_amount == null) return "";
    return b - d;
  }, [values.budget_total, values.deduction_amount]);

  const showClientAdminField = mode === "add" ? true : Boolean(perms.clientAdmin);

  const noteTabs = [
    {
      key: "main_scope",
      label: (
        <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
          Main Scope
          {hasHtmlContent(values.project_main_scope) && <Badge status="processing" />}
        </span>
      ),
      children: (
        <ReactQuill
          theme="snow"
          readOnly={loading || !perms.mainScope}
          value={values.project_main_scope || ""}
          onChange={(content) => onChangeValue("project_main_scope", content)}
        />
      ),
    },
    {
      key: "scope_details",
      label: (
        <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
          Scope Details
          {hasHtmlContent(values.project_scope_details) && <Badge status="processing" />}
        </span>
      ),
      children: (
        <ReactQuill
          theme="snow"
          readOnly={loading || !perms.scopeDetails}
          value={values.project_scope_details || ""}
          onChange={(content) => onChangeValue("project_scope_details", content)}
        />
      ),
    },
    {
      key: "admin_notes",
      label: (
        <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
          Admin Notes
          {hasHtmlContent(values.project_admin_notes) && <Badge status="processing" />}
        </span>
      ),
      children: (
        <ReactQuill
          theme="snow"
          readOnly={loading || !perms.adminNotes}
          value={values.project_admin_notes || ""}
          onChange={(content) => onChangeValue("project_admin_notes", content)}
        />
      ),
    },
    {
      key: "estimator_notes",
      label: (
        <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
          Estimator Notes
          {hasHtmlContent(values.project_notes_estimator) && <Badge status="processing" />}
        </span>
      ),
      children: (
        <ReactQuill
          theme="snow"
          readOnly={loading || !perms.estimatorNotes}
          value={values.project_notes_estimator || ""}
          onChange={(content) => onChangeValue("project_notes_estimator", content)}
        />
      ),
    },
    ...(perms.clientAdminNotes
      ? [
          {
            key: "client_admin_notes",
            label: (
              <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                Client Admin Notes
                {hasHtmlContent(values.notes_private) && <Badge status="processing" />}
              </span>
            ),
            children: (
              <ReactQuill
                theme="snow"
                readOnly={loading}
                value={values.notes_private || ""}
                onChange={(content) => onChangeValue("notes_private", content)}
              />
            ),
          },
        ]
      : []),
  ];

  const cardStyle = {
    borderRadius: 12,
    border: "1px solid #e2e8f0",
    boxShadow: "0 1px 3px rgba(15, 23, 42, 0.04)",
    fontFamily: "inherit",
  };

  return (
    <div className="project-modern-form" style={{ display: "flex", flexDirection: "column", gap: 16, fontFamily: "inherit" }}>
      <style>{`
        .project-modern-form,
        .project-modern-form * {
          font-family: inherit;
        }
        .project-modern-form .ql-toolbar.ql-snow {
          border-top-left-radius: 8px;
          border-top-right-radius: 8px;
          border-color: #d9d9d9;
          background: #f8fafc;
        }
        .project-modern-form .ql-container.ql-snow {
          border-bottom-left-radius: 8px;
          border-bottom-right-radius: 8px;
          border-color: #d9d9d9;
          min-height: 110px;
          background: #ffffff;
          font-size: 13px;
        }
        .project-modern-form .address-quill .ql-container.ql-snow {
          min-height: 82px;
        }
        .project-modern-form .ant-card-head {
          min-height: 46px;
          padding: 0 16px;
          border-bottom: 1px solid #f1f5f9;
        }
      `}</style>

      {/* Card 1: Project & Client Information */}
      <Card
        size="small"
        style={cardStyle}
        styles={{ body: { padding: 16 } }}
        title={<SectionTitle icon={<FolderOpenOutlined />} title="Project & Client Information" />}
      >
        <Row gutter={[14, 14]}>
          {/* Left Column: Title, Client Admin Name, Select Client + 2x2 grid (Initial Link, Final Link, Due Date, Project Status) */}
          <Col xs={24} md={12}>
            <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              <div>
                <FieldLabel required>Project Title</FieldLabel>
                <Input
                  placeholder="Enter project title"
                  value={values.project_title}
                  onChange={(e) => onChangeValue("project_title", e.target.value)}
                  disabled={loading || !perms.title}
                />
              </div>

              {showClientAdminField && (
                <div>
                  <FieldLabel>Client Admin Name</FieldLabel>
                  <Input
                    placeholder="Client admin name"
                    value={values.client_name_for_admin}
                    onChange={(e) => onChangeValue("client_name_for_admin", e.target.value)}
                    disabled={loading || !perms.clientAdmin}
                  />
                </div>
              )}

              <div>
                <FieldLabel>Select Client</FieldLabel>
                <Select
                  style={{ width: "100%" }}
                  placeholder="Select client"
                  allowClear
                  showSearch
                  options={clients.map((c) => ({ label: c.name, value: c.id }))}
                  optionFilterProp="label"
                  value={values.client_id || null}
                  onChange={(id) => {
                    const selectedClient = clients.find((c) => c.id === id);
                    onChangeValue("client_id", id ?? null);
                    onChangeValue("notes", selectedClient?.notes ?? "");
                  }}
                  disabled={loading || !perms.client}
                />
              </div>

              <Row gutter={[12, 12]}>
                <Col xs={24} sm={12}>
                  <FieldLabel>Initial Link</FieldLabel>
                  <Input
                    prefix={<LinkOutlined style={{ color: "#94a3b8" }} />}
                    placeholder="Paste initial project link"
                    value={values.project_init_link}
                    onChange={(e) => onChangeValue("project_init_link", e.target.value)}
                    disabled={loading || !perms.initLink}
                  />
                </Col>

                <Col xs={24} sm={12}>
                  <FieldLabel>Final Link</FieldLabel>
                  <Input
                    prefix={<LinkOutlined style={{ color: "#94a3b8" }} />}
                    placeholder="Paste final project link"
                    value={values.project_final_link}
                    onChange={(e) => onChangeValue("project_final_link", e.target.value)}
                    disabled={loading || !perms.finalLink}
                  />
                </Col>

                <Col xs={24} sm={12}>
                  <FieldLabel>Due Date</FieldLabel>
                  <DatePicker
                    style={{ width: "100%" }}
                    placeholder="Select due date"
                    value={values.project_due_date ? dayjs(values.project_due_date) : null}
                    onChange={(date, dateString) => onChangeValue("project_due_date", dateString)}
                    disabled={loading || !perms.dueDate}
                  />
                </Col>

                <Col xs={24} sm={12}>
                  <FieldLabel>Project Status</FieldLabel>
                  <Select
                    style={{ width: "100%" }}
                    placeholder="Project status"
                    options={STATUS_OPTIONS}
                    value={values.project_status || "Pending"}
                    onChange={(v) => onChangeValue("project_status", v ?? "Pending")}
                    disabled={loading || !perms.status}
                  />
                </Col>
              </Row>
            </div>
          </Col>

          {/* Right Column: Project Address + Scope & Notes tabs right below it */}
          <Col xs={24} md={12}>
            <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              <div>
                <FieldLabel>Project Address</FieldLabel>
                <div className="address-quill">
                  <ReactQuill
                    theme="snow"
                    readOnly={loading || !perms.address}
                    value={values.project_address || ""}
                    onChange={(content) => onChangeValue("project_address", content)}
                  />
                </div>
              </div>

              <div
                style={{
                  border: "1px solid #e2e8f0",
                  borderRadius: 10,
                  padding: "8px 12px 12px 12px",
                  background: "#fafbfc",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 4 }}>
                  <FileTextOutlined style={{ color: "#1677ff", fontSize: 13 }} />
                  <span style={{ fontWeight: 700, fontSize: 13, color: "#0f172a" }}>Scope &amp; Notes</span>
                  <Tag color="blue" style={{ margin: 0, fontSize: 10, lineHeight: "16px" }}>
                    Rich Text
                  </Tag>
                </div>
                <Tabs items={noteTabs} size="small" />
              </div>
            </div>
          </Col>

          {/* Row 3: Client Notes (Read-Only) right after Initial & Final Links when a client is selected */}
          {values.client_id && (
            <Col span={24}>
              <FieldLabel>Client Notes (Read-Only)</FieldLabel>
              <div className="address-quill">
                <ReactQuill theme="snow" readOnly value={values.notes || ""} />
              </div>
            </Col>
          )}
        </Row>
      </Card>

      {/* Card 2: Project Specifications */}
      <Card
        size="small"
        style={cardStyle}
        styles={{ body: { padding: 16 } }}
        title={<SectionTitle icon={<SlidersOutlined />} title="Project Specifications" />}
      >
        <Row gutter={[14, 14]}>
          <Col xs={24} sm={12} md={8}>
            <FieldLabel>Construction Type</FieldLabel>
            <Select
              style={{ width: "100%" }}
              placeholder="Select construction type"
              allowClear
              showSearch
              options={[
                { value: "commercial", label: "Commercial" },
                { value: "residential", label: "Residential" },
              ]}
              value={values.project_construction_type || null}
              onChange={(val) => onChangeValue("project_construction_type", val ?? null)}
              disabled={loading || !perms.constructionType}
            />
          </Col>

          <Col xs={24} sm={12} md={8}>
            <FieldLabel>Project Area</FieldLabel>
            <Input
              placeholder="e.g. 18,500 Sq Ft"
              value={values.project_area}
              onChange={(e) => onChangeValue("project_area", e.target.value)}
              disabled={loading || !perms.area}
            />
          </Col>

          <Col xs={24} sm={12} md={8}>
            <FieldLabel>Floor Number</FieldLabel>
            <Input
              placeholder="e.g. 3 Floors"
              value={values.project_floor_number}
              onChange={(e) => onChangeValue("project_floor_number", e.target.value)}
              disabled={loading || !perms.floorNumber}
            />
          </Col>

          <Col xs={24} sm={12} md={8}>
            <FieldLabel>Project Pricing</FieldLabel>
            <Input
              placeholder="Add project pricing"
              value={values.project_pricing}
              onChange={(e) => onChangeValue("project_pricing", e.target.value)}
              disabled={loading || !perms.pricing}
            />
          </Col>

          <Col xs={24} sm={12} md={8}>
            <FieldLabel>Line Items Pricing</FieldLabel>
            <Input
              placeholder="Add line items pricing"
              value={values.project_line_items_pricing}
              onChange={(e) => onChangeValue("project_line_items_pricing", e.target.value)}
              disabled={loading || !perms.lineItemsPricing}
            />
          </Col>

          <Col xs={24} sm={12} md={8}>
            <FieldLabel>Project Template</FieldLabel>
            <Input
              placeholder="Project template"
              value={values.project_template}
              onChange={(e) => onChangeValue("project_template", e.target.value)}
              disabled={loading || !perms.template}
            />
          </Col>
        </Row>
      </Card>

      {/* Card 4: Budget, Points & Visibility */}
      <Card
        size="small"
        style={cardStyle}
        styles={{ body: { padding: 16 } }}
        title={<SectionTitle icon={<DollarOutlined />} title="Budget, Points & Visibility" />}
      >
        <Row gutter={[14, 14]}>
          <Col xs={12} sm={8} md={4}>
            <FieldLabel>Budget ($)</FieldLabel>
            <InputNumber
              style={{ width: "100%" }}
              min={1}
              placeholder="0"
              value={values.budget_total}
              onChange={(v) => onChangeValue("budget_total", v ?? null)}
              disabled={loading || !perms.budget}
            />
          </Col>

          <Col xs={12} sm={8} md={4}>
            <FieldLabel>Deduction ($)</FieldLabel>
            <InputNumber
              style={{ width: "100%" }}
              min={1}
              placeholder="0"
              value={values.deduction_amount}
              onChange={(v) => onChangeValue("deduction_amount", v ?? null)}
              disabled={loading || !perms.deduction}
            />
          </Col>

          <Col xs={12} sm={8} md={4}>
            <FieldLabel>Final Price ($)</FieldLabel>
            <Input
              value={finalPrice}
              disabled
              style={{
                background: "#f0fdf4",
                borderColor: "#86efac",
                color: "#15803d",
                fontWeight: 700,
              }}
            />
          </Col>

          <Col xs={12} sm={8} md={4}>
            <FieldLabel>Project Points</FieldLabel>
            <InputNumber
              style={{ width: "100%" }}
              placeholder="Points"
              value={values.project_points}
              onChange={(v) => onChangeValue("project_points", v)}
              disabled={loading || !perms.points}
            />
          </Col>

          <Col xs={12} sm={8} md={4}>
            <FieldLabel>Preview Status</FieldLabel>
            <Select
              style={{ width: "100%" }}
              options={[
                { value: "active", label: "Active" },
                { value: "draft", label: "Draft" },
              ]}
              value={values.preview_status || "active"}
              onChange={(v) => onChangeValue("preview_status", v ?? "active")}
              disabled={loading || !perms.previewStatus}
            />
          </Col>

          <Col xs={12} sm={8} md={4}>
            <FieldLabel>Project Source</FieldLabel>
            <Select
              style={{ width: "100%" }}
              options={[
                { value: "InSource", label: "In Source" },
                { value: "OutSource", label: "Out Source" },
              ]}
              value={values.project_source || "InSource"}
              onChange={(v) => onChangeValue("project_source", v ?? "InSource")}
              disabled={loading || !perms.source}
            />
          </Col>
        </Row>
      </Card>
    </div>
  );
};

export default ProjectFormFields;
