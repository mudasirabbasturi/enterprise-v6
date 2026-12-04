import React, { useState } from "react";
import { Card, Row, Col, Form, Input, Select, DatePicker, Button, Tag, Space, Empty, Popconfirm, InputNumber, Divider, Switch, message } from "antd";
import { BellOutlined, SendOutlined, DeleteOutlined, ClockCircleOutlined, TeamOutlined } from "@ant-design/icons";
import SimpleBar from "simplebar-react";
import "simplebar-react/dist/simplebar.min.css";
import dayjs from "dayjs";
import { useTrackerRealtime } from "@component/Tracker/TrackerRealtimeContext";

const PRIORITY_META = {
  info: { label: "INFO", color: "blue" },
  warning: { label: "WARNING", color: "orange" },
  urgent: { label: "URGENT", color: "red" },
};

const TrackerNotificationsPage = () => {
  const {
    users,
    notifications,
    trackerSettings,
    sendCompanyNotification,
    deleteCompanyNotification,
    purgeCompanyNotifications,
    updateTrackerSettings,
  } = useTrackerRealtime();

  const [form] = Form.useForm();
  const [targetType, setTargetType] = useState("all");
  const [sending, setSending] = useState(false);
  const [purgeDate, setPurgeDate] = useState(dayjs().subtract(7, "day"));
  const [retentionDays, setRetentionDays] = useState(trackerSettings.notificationRetentionDays ?? 7);

  const handleSend = async (values) => {
    setSending(true);
    try {
      await sendCompanyNotification({
        title: values.title,
        message: values.message,
        priority: values.priority || "info",
        sound: values.sound || "default",
        show_on_top: Boolean(values.show_on_top),
        target_type: values.target_type || "all",
        target_user_ids: values.target_type === "users" ? values.target_user_ids || [] : [],
        expires_at: values.expires_at ? values.expires_at.toISOString() : null,
      });
      form.resetFields();
      setTargetType("all");
      message.success("Notification broadcast to employee PCs!");
    } catch (err) {
      message.error(err.message || "Failed to send notification");
    } finally {
      setSending(false);
    }
  };

  return (
    <div style={{ padding: 12 }}>
      <Row gutter={[16, 16]}>
        <Col xs={24} lg={10}>
          <Card
            style={{ borderRadius: 12 }}
            title={
              <Space>
                <BellOutlined style={{ color: "#1677ff" }} />
                <span>Send Company Notification</span>
              </Space>
            }
          >
            <Form
              form={form}
              layout="vertical"
              initialValues={{ priority: "info", sound: "default", show_on_top: false, target_type: "all" }}
              onFinish={handleSend}
            >
              <Form.Item label="Title" name="title" rules={[{ required: true, message: "Enter title" }]}>
                <Input placeholder="e.g. Today Office Closes at 4:00 PM" maxLength={180} />
              </Form.Item>
              <Form.Item label="Message" name="message" rules={[{ required: true, message: "Enter message" }]}>
                <Input.TextArea rows={4} placeholder="Write announcement — flashes Top-Right on Windows with sound + sits in Notification Center..." maxLength={2000} />
              </Form.Item>

              <Row gutter={10}>
                <Col span={8}>
                  <Form.Item label="Priority" name="priority">
                    <Select
                      options={[
                        { label: "Info", value: "info" },
                        { label: "Warning", value: "warning" },
                        { label: "Urgent", value: "urgent" },
                      ]}
                    />
                  </Form.Item>
                </Col>
                <Col span={8}>
                  <Form.Item label="Sound" name="sound">
                    <Select
                      options={[
                        { label: "Company Default", value: "default" },
                        { label: "Chime", value: "chime" },
                        { label: "Subtle", value: "subtle" },
                        { label: "Urgent Alert", value: "urgent" },
                        { label: "Muted", value: "muted" },
                      ]}
                    />
                  </Form.Item>
                </Col>
                <Col span={8}>
                  <Form.Item label="Send To" name="target_type">
                    <Select
                      onChange={setTargetType}
                      options={[
                        { label: "All Employees", value: "all" },
                        { label: "Specific Users", value: "users" },
                      ]}
                    />
                  </Form.Item>
                </Col>
              </Row>

              {targetType === "users" && (
                <Form.Item label="Select Employees" name="target_user_ids" rules={[{ required: true, message: "Select employees" }]}>
                  <Select mode="multiple" options={users.map((u) => ({ label: `${u.name} (${u.department})`, value: u.id }))} />
                </Form.Item>
              )}

              <Form.Item label="Auto-Delete After (Optional)" name="expires_at">
                <DatePicker showTime style={{ width: "100%" }} />
              </Form.Item>

              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "10px 12px", borderRadius: 8, background: "#f8fafc", border: "1px solid #e2e8f0", marginBottom: 16 }}>
                <div>
                  <div style={{ fontWeight: 600, fontSize: 13 }}>Show on Top Marquee Bar</div>
                  <div style={{ fontSize: 11, color: "#64748b" }}>Scrolls horizontally across the top of the tracker window.</div>
                </div>
                <Form.Item name="show_on_top" valuePropName="checked" noStyle>
                  <Switch />
                </Form.Item>
              </div>

              <Button type="primary" htmlType="submit" icon={<SendOutlined />} loading={sending} block size="large">
                Broadcast Notification Now
              </Button>
            </Form>

            <Divider />

            <Space direction="vertical" style={{ width: "100%" }} size={10}>
              <div style={{ fontWeight: 600, fontSize: 13 }}>PC Local Storage Auto-Delete Policy</div>
              <Space.Compact style={{ width: "100%" }}>
                <InputNumber min={1} max={365} value={retentionDays} onChange={(v) => setRetentionDays(v || 7)} addonBefore="Keep for" addonAfter="days" style={{ width: "100%" }} />
                <Button
                  onClick={async () => {
                    await updateTrackerSettings({ ...trackerSettings, notificationRetentionDays: retentionDays });
                    message.success(`Retention saved (${retentionDays} days).`);
                  }}
                >
                  Save
                </Button>
              </Space.Compact>

              <div style={{ fontWeight: 600, fontSize: 13 }}>Purge Older Than Date</div>
              <Space.Compact style={{ width: "100%" }}>
                <DatePicker showTime value={purgeDate} onChange={setPurgeDate} style={{ width: "100%" }} />
                <Popconfirm
                  title="Purge old notifications from server & all PCs?"
                  okButtonProps={{ danger: true }}
                  onConfirm={async () => {
                    const res = await purgeCompanyNotifications(purgeDate ? purgeDate.toISOString() : null);
                    message.success(`Purged ${res.deleted || 0} notification(s).`);
                  }}
                >
                  <Button danger icon={<DeleteOutlined />}>
                    Purge
                  </Button>
                </Popconfirm>
              </Space.Compact>
            </Space>
          </Card>
        </Col>

        <Col xs={24} lg={14}>
          <Card
            style={{ borderRadius: 12 }}
            title={
              <Space>
                <span>Active & Recent Company Notifications</span>
                <Tag color="blue">{notifications.length}</Tag>
              </Space>
            }
          >
            {notifications.length === 0 ? (
              <Empty description="No notifications sent yet" style={{ padding: 48 }} />
            ) : (
              <SimpleBar style={{ maxHeight: 650, paddingRight: 10 }}>
                <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                  {notifications.map((n) => {
                    const p = PRIORITY_META[n.priority] || PRIORITY_META.info;
                    return (
                      <div key={n.id} style={{ padding: "12px 14px", borderRadius: 10, border: "1px solid #e2e8f0", background: "#fff" }}>
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 10 }}>
                          <div>
                            <Space size={6} wrap>
                              <Tag color={p.color} style={{ margin: 0 }}>{p.label}</Tag>
                              <span style={{ fontWeight: 700, fontSize: 14 }}>{n.title}</span>
                              {n.showOnTop && <Tag color="cyan" style={{ margin: 0 }}>TOP BAR</Tag>}
                              {n.deliveryStatus === "fallback_queued" ? (
                                <Tag color="gold" style={{ margin: 0 }}>QUEUED (FALLBACK)</Tag>
                              ) : (
                                <Tag color="green" style={{ margin: 0 }}>BROADCASTED</Tag>
                              )}
                            </Space>
                            <div style={{ marginTop: 6, fontSize: 13, color: "#334155", whiteSpace: "pre-wrap" }}>{n.message}</div>
                          </div>
                          <Popconfirm title="Delete from all PCs?" okButtonProps={{ danger: true }} onConfirm={() => deleteCompanyNotification(n.id)}>
                            <Button size="small" danger type="text" icon={<DeleteOutlined />} />
                          </Popconfirm>
                        </div>
                        <div style={{ marginTop: 8, fontSize: 11, color: "#64748b", display: "flex", gap: 14, flexWrap: "wrap" }}>
                          <span><TeamOutlined /> {n.targetType === "all" ? "All Employees" : `${(n.targetUserIds || []).length} Selected`}</span>
                          <span><ClockCircleOutlined /> Sent: {n.createdAt ? dayjs(n.createdAt).format("MMM D, hh:mm A") : "—"}</span>
                          <span>Auto-Delete: {n.expiresAt ? dayjs(n.expiresAt).format("MMM D, YYYY hh:mm A") : "Default"}</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </SimpleBar>
            )}
          </Card>
        </Col>
      </Row>
    </div>
  );
};

export default TrackerNotificationsPage;
