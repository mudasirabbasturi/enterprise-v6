import React from "react";
import { Card, Row, Col, Input, Select, DatePicker, Tabs, Tag, Badge } from "antd";
import dayjs from "dayjs";
import {
  UserOutlined,
  CalendarOutlined,
  EnvironmentOutlined,
  FileTextOutlined,
} from "@ant-design/icons";
import ReactQuill from "react-quill-new";
import "react-quill-new/dist/quill.snow.css";

const { TextArea } = Input;

const STATUS_OPTIONS = [
  { label: "Active", value: "active" },
  { label: "Inactive", value: "inactive" },
  { label: "Suspended", value: "suspended" },
];

const hasHtmlContent = (html) => {
  if (!html) return false;
  return String(html).replace(/<[^>]*>/g, "").trim().length > 0;
};

const FieldLabel = ({ children, required = false }) => (
  <div
    style={{
      fontSize: 12,
      fontWeight: 600,
      color: "#334155",
      marginBottom: 4,
      display: "flex",
      alignItems: "center",
      gap: 4,
    }}
  >
    <span>{children}</span>
    {required && <span style={{ color: "#ef4444" }}>*</span>}
  </div>
);

const SectionTitle = ({ icon, title }) => (
  <span style={{ display: "inline-flex", alignItems: "center", gap: 8, fontWeight: 700, fontSize: 13, color: "#0f172a" }}>
    <span
      style={{
        width: 24,
        height: 24,
        borderRadius: 6,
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
    {title}
  </span>
);

const UserFormFields = ({
  mode = "add",
  values,
  onChangeValue,
  roles = [],
  branches = [],
  departments = [],
  designations = [],
  loading = false,
}) => {
  const filteredDepartments = values.branch_id
    ? departments.filter((dep) => dep.branch_id === values.branch_id)
    : departments;

  const filteredDesignations = values.department_id
    ? designations.filter((des) => des.department_id === values.department_id)
    : designations;

  const cardStyle = {
    borderRadius: 12,
    border: "1px solid #e2e8f0",
    boxShadow: "0 1px 3px rgba(15, 23, 42, 0.04)",
    fontFamily: "inherit",
  };

  const noteTabs = [
    {
      key: "notes",
      label: (
        <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
          Notes
          {hasHtmlContent(values.notes) && <Badge status="processing" />}
        </span>
      ),
      children: (
        <ReactQuill
          theme="snow"
          readOnly={loading}
          value={values.notes || ""}
          onChange={(content) => onChangeValue("notes", content)}
        />
      ),
    },
    {
      key: "notes_private",
      label: (
        <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
          Private Notes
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
  ];

  return (
    <div className="user-modern-form" style={{ display: "flex", flexDirection: "column", gap: 14, fontFamily: "inherit" }}>
      <style>{`
        .user-modern-form,
        .user-modern-form * {
          font-family: inherit;
        }
        .user-modern-form .ql-toolbar.ql-snow {
          border-top-left-radius: 8px;
          border-top-right-radius: 8px;
          border-color: #d9d9d9;
          background: #f8fafc;
        }
        .user-modern-form .ql-container.ql-snow {
          border-bottom-left-radius: 8px;
          border-bottom-right-radius: 8px;
          border-color: #d9d9d9;
          min-height: 95px;
          background: #ffffff;
          font-size: 13px;
        }
        .user-modern-form .ant-card-head {
          min-height: 44px;
          padding: 0 14px;
          border-bottom: 1px solid #f1f5f9;
        }
      `}</style>

      {/* Card 1: Account & Organization */}
      <Card
        size="small"
        style={cardStyle}
        styles={{ body: { padding: 14 } }}
        title={<SectionTitle icon={<UserOutlined />} title="Account & Role Information" />}
      >
        <Row gutter={[12, 12]}>
          <Col xs={24} sm={12} md={8}>
            <FieldLabel required>Full Name</FieldLabel>
            <Input
              placeholder="Enter full name"
              value={values.name || ""}
              onChange={(e) => onChangeValue("name", e.target.value)}
              disabled={loading}
            />
          </Col>
          <Col xs={24} sm={12} md={8}>
            <FieldLabel required>Email Address</FieldLabel>
            <Input
              type="email"
              placeholder="Enter email address"
              value={values.email || ""}
              onChange={(e) => onChangeValue("email", e.target.value)}
              disabled={loading}
            />
          </Col>
          <Col xs={24} sm={12} md={8}>
            <FieldLabel required={mode === "add"}>
              {mode === "add" ? "Password" : "New Password (Optional)"}
            </FieldLabel>
            <Input.Password
              placeholder={mode === "add" ? "Min 8 characters" : "Leave blank to keep current"}
              value={values.password || ""}
              onChange={(e) => onChangeValue("password", e.target.value)}
              disabled={loading}
            />
          </Col>

          <Col xs={24} sm={12} md={8}>
            <FieldLabel>Phone</FieldLabel>
            <Input
              placeholder="Phone number"
              value={values.phone || ""}
              onChange={(e) => onChangeValue("phone", e.target.value)}
              disabled={loading}
            />
          </Col>
          <Col xs={24} sm={12} md={8}>
            <FieldLabel required>Status</FieldLabel>
            <Select
              style={{ width: "100%" }}
              options={STATUS_OPTIONS}
              value={values.status || "active"}
              onChange={(v) => onChangeValue("status", v)}
              disabled={loading}
            />
          </Col>
          <Col xs={24} sm={12} md={8}>
            <FieldLabel>Role</FieldLabel>
            <Select
              style={{ width: "100%" }}
              placeholder="Select role"
              allowClear
              showSearch
              optionFilterProp="label"
              options={roles.map((r) => ({ label: r.name, value: r.id }))}
              value={values.role_id || null}
              onChange={(v) => onChangeValue("role_id", v ?? null)}
              disabled={loading}
            />
          </Col>

          <Col xs={24} sm={12} md={8}>
            <FieldLabel>Branch</FieldLabel>
            <Select
              style={{ width: "100%" }}
              placeholder="Select branch"
              allowClear
              showSearch
              optionFilterProp="label"
              options={branches.map((b) => ({ label: b.name, value: b.id }))}
              value={values.branch_id || null}
              onChange={(v) => onChangeValue("branch_id", v ?? null)}
              disabled={loading}
            />
          </Col>
          <Col xs={24} sm={12} md={8}>
            <FieldLabel>Department</FieldLabel>
            <Select
              style={{ width: "100%" }}
              placeholder="Select department"
              allowClear
              showSearch
              optionFilterProp="label"
              options={filteredDepartments.map((d) => ({ label: d.name, value: d.id }))}
              value={values.department_id || null}
              onChange={(v) => onChangeValue("department_id", v ?? null)}
              disabled={loading}
            />
          </Col>
          <Col xs={24} sm={12} md={8}>
            <FieldLabel>Designation</FieldLabel>
            <Select
              style={{ width: "100%" }}
              placeholder="Select designation"
              allowClear
              showSearch
              optionFilterProp="label"
              options={filteredDesignations.map((d) => ({ label: d.name, value: d.id }))}
              value={values.designation_id || null}
              onChange={(v) => onChangeValue("designation_id", v ?? null)}
              disabled={loading}
            />
          </Col>
        </Row>
      </Card>

      {/* Card 2: Dates & Reference */}
      <Card
        size="small"
        style={cardStyle}
        styles={{ body: { padding: 14 } }}
        title={<SectionTitle icon={<CalendarOutlined />} title="Employment Dates & Reference" />}
      >
        <Row gutter={[12, 12]}>
          <Col xs={24} sm={12} md={6}>
            <FieldLabel>Date of Birth</FieldLabel>
            <DatePicker
              style={{ width: "100%" }}
              value={values.dob ? dayjs(values.dob) : null}
              onChange={(_, str) => onChangeValue("dob", str || null)}
              disabled={loading}
            />
          </Col>
          <Col xs={24} sm={12} md={6}>
            <FieldLabel>Hiring Date</FieldLabel>
            <DatePicker
              style={{ width: "100%" }}
              value={values.hiring_date ? dayjs(values.hiring_date) : null}
              onChange={(_, str) => onChangeValue("hiring_date", str || null)}
              disabled={loading}
            />
          </Col>
          <Col xs={24} sm={12} md={6}>
            <FieldLabel>Joining Date</FieldLabel>
            <DatePicker
              style={{ width: "100%" }}
              value={values.joining_date ? dayjs(values.joining_date) : null}
              onChange={(_, str) => onChangeValue("joining_date", str || null)}
              disabled={loading}
            />
          </Col>
          <Col xs={24} sm={12} md={6}>
            <FieldLabel>Leaving Date</FieldLabel>
            <DatePicker
              style={{ width: "100%" }}
              value={values.leaving_date ? dayjs(values.leaving_date) : null}
              onChange={(_, str) => onChangeValue("leaving_date", str || null)}
              disabled={loading}
            />
          </Col>
          <Col xs={24} sm={12}>
            <FieldLabel>Reference Name</FieldLabel>
            <Input
              placeholder="Reference person name"
              value={values.reference_name || ""}
              onChange={(e) => onChangeValue("reference_name", e.target.value)}
              disabled={loading}
            />
          </Col>
          <Col xs={24} sm={12}>
            <FieldLabel>Reference Phone</FieldLabel>
            <Input
              placeholder="Reference phone number"
              value={values.reference__phone || ""}
              onChange={(e) => onChangeValue("reference__phone", e.target.value)}
              disabled={loading}
            />
          </Col>
        </Row>
      </Card>

      {/* Card 3: Location & Address */}
      <Card
        size="small"
        style={cardStyle}
        styles={{ body: { padding: 14 } }}
        title={<SectionTitle icon={<EnvironmentOutlined />} title="Address & Location" />}
      >
        <Row gutter={[12, 12]}>
          <Col xs={24} sm={12} md={6}>
            <FieldLabel>Country</FieldLabel>
            <Input
              placeholder="Country"
              value={values.country || ""}
              onChange={(e) => onChangeValue("country", e.target.value)}
              disabled={loading}
            />
          </Col>
          <Col xs={24} sm={12} md={6}>
            <FieldLabel>State</FieldLabel>
            <Input
              placeholder="State / Province"
              value={values.state || ""}
              onChange={(e) => onChangeValue("state", e.target.value)}
              disabled={loading}
            />
          </Col>
          <Col xs={24} sm={12} md={6}>
            <FieldLabel>City</FieldLabel>
            <Input
              placeholder="City"
              value={values.city || ""}
              onChange={(e) => onChangeValue("city", e.target.value)}
              disabled={loading}
            />
          </Col>
          <Col xs={24} sm={12} md={6}>
            <FieldLabel>Postal / Zip Code</FieldLabel>
            <Input
              placeholder="Zip code"
              value={values.postal_or_zip_code || ""}
              onChange={(e) => onChangeValue("postal_or_zip_code", e.target.value)}
              disabled={loading}
            />
          </Col>
          <Col xs={24} md={12}>
            <FieldLabel>Current Address</FieldLabel>
            <TextArea
              rows={2}
              placeholder="Current residential address"
              value={values.current_address || ""}
              onChange={(e) => onChangeValue("current_address", e.target.value)}
              disabled={loading}
            />
          </Col>
          <Col xs={24} md={12}>
            <FieldLabel>Permanent Address</FieldLabel>
            <TextArea
              rows={2}
              placeholder="Permanent address"
              value={values.permanent_address || ""}
              onChange={(e) => onChangeValue("permanent_address", e.target.value)}
              disabled={loading}
            />
          </Col>
        </Row>
      </Card>

      {/* Card 4: Notes */}
      <Card
        size="small"
        style={cardStyle}
        styles={{ body: { padding: "8px 14px 14px 14px" } }}
        title={
          <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
            <SectionTitle icon={<FileTextOutlined />} title="Notes" />
            <Tag color="blue" style={{ margin: 0, fontSize: 10 }}>Rich Text</Tag>
          </span>
        }
      >
        <Tabs items={noteTabs} size="small" />
      </Card>
    </div>
  );
};

export default UserFormFields;
