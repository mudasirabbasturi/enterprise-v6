import React, { useMemo, useState, useRef } from "react";
import { Card, Tag, Button, Space, Tabs, Badge, Popconfirm, message } from "antd";
import { AgGridReact } from "ag-grid-react";
import { gridTheme } from "@agConfig/AgGridConfig";
import { UnorderedListOutlined, ReloadOutlined, CloseCircleOutlined, CloudUploadOutlined, DeleteOutlined } from "@ant-design/icons";
import dayjs from "dayjs";
import { useTrackerRealtime } from "@component/Tracker/TrackerRealtimeContext";

const STATUS_META = {
  pending: { label: "PENDING (IN QUEUE)", color: "gold" },
  delivered: { label: "DELIVERED", color: "green" },
  cancelled: { label: "CANCELLED", color: "default" },
};

const TrackerQueueLogsPage = () => {
  const { commandQueue, users, refreshData, cancelQueuedCommand, deleteQueuedCommands } = useTrackerRealtime();
  const gridRef = useRef(null);
  const [selectedIds, setSelectedIds] = useState([]);
  const [deleting, setDeleting] = useState(false);

  const pendingCount = useMemo(() => commandQueue.filter((c) => c.status === "pending").length, [commandQueue]);

  const handleBulkDelete = async () => {
    if (selectedIds.length === 0) return;
    setDeleting(true);
    try {
      await deleteQueuedCommands(selectedIds);
      message.success(`Deleted ${selectedIds.length} queue log(s).`);
      setSelectedIds([]);
      gridRef.current?.api?.deselectAll();
    } catch (err) {
      message.error(err.message || "Delete failed");
    } finally {
      setDeleting(false);
    }
  };

  const commandCols = useMemo(
    () => [
      {
        headerName: "Machine ID",
        field: "machineId",
        minWidth: 145,
        cellRenderer: ({ value }) => <Tag color="geekblue" style={{ fontFamily: "monospace" }}>{value}</Tag>,
      },
      { headerName: "Employee", field: "userName", minWidth: 145 },
      {
        headerName: "Command",
        field: "action",
        width: 145,
        cellRenderer: ({ value }) => {
          const color = value === "remote_login" ? "green" : value === "force_logout" ? "red" : "blue";
          return <Tag color={color}>{String(value || "").toUpperCase()}</Tag>;
        },
      },
      {
        headerName: "Channel",
        field: "channel",
        width: 125,
        cellRenderer: ({ value }) => <Tag color={value === "ably" ? "cyan" : "purple"}>{value === "ably" ? "Live Socket" : "Standby Poll"}</Tag>,
      },
      {
        headerName: "Status",
        field: "status",
        minWidth: 160,
        cellRenderer: ({ value }) => {
          const m = STATUS_META[value] || STATUS_META.pending;
          return <Tag color={m.color}>{m.label}</Tag>;
        },
      },
      { headerName: "Triggered By", field: "triggeredBy", minWidth: 120 },
      {
        headerName: "Queued At",
        field: "createdAt",
        minWidth: 150,
        valueFormatter: ({ value }) => (value ? dayjs(value).format("MMM D, hh:mm:ss A") : "—"),
      },
      {
        headerName: "Action",
        width: 110,
        pinned: "right",
        cellRenderer: ({ data }) =>
          data.status === "pending" ? (
            <Popconfirm
              title="Cancel this pending command?"
              onConfirm={async () => {
                await cancelQueuedCommand(data.id);
                message.info("Command cancelled.");
              }}
            >
              <Button size="small" danger icon={<CloseCircleOutlined />}>
                Cancel
              </Button>
            </Popconfirm>
          ) : (
            <span style={{ fontSize: 11, color: "#94a3b8" }}>Done</span>
          ),
      },
    ],
    [cancelQueuedCommand]
  );

  const uploadRows = useMemo(
    () =>
      users
        .filter((u) => !!u.machineId)
        .map((u) => ({
          machineId: u.machineId,
          userName: u.name,
          presence: u.presence,
          pending: u.queueStatus?.pending || 0,
          failed: u.queueStatus?.failed || 0,
          state: u.queueStatus?.state || "synced",
        })),
    [users]
  );

  const uploadCols = useMemo(
    () => [
      { headerName: "Machine ID", field: "machineId", minWidth: 155, cellRenderer: ({ value }) => <Tag color="geekblue">{value}</Tag> },
      { headerName: "Employee", field: "userName", minWidth: 160 },
      { headerName: "Live Status", field: "presence", width: 120, cellRenderer: ({ value }) => <Tag>{String(value || "offline").toUpperCase()}</Tag> },
      { headerName: "Pending Uploads", field: "pending", width: 145 },
      { headerName: "Retrying", field: "failed", width: 115 },
      {
        headerName: "Queue State",
        field: "state",
        minWidth: 140,
        cellRenderer: ({ value }) => <Tag color={value === "synced" ? "green" : "processing"}>{String(value || "synced").toUpperCase()}</Tag>,
      },
    ],
    []
  );

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14, padding: 12 }}>
      <Card style={{ borderRadius: 12 }} styles={{ body: { padding: "14px 18px" } }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12 }}>
          <div>
            <Space>
              <UnorderedListOutlined style={{ fontSize: 18, color: "#1677ff" }} />
              <h2 style={{ margin: 0, fontSize: 18, fontWeight: 700 }}>Queue Logs & Pending Sync</h2>
              <Tag color={pendingCount > 0 ? "gold" : "green"}>{pendingCount} Pending</Tag>
            </Space>
            <div style={{ fontSize: 12, color: "#64748b", marginTop: 2 }}>
              Queued Remote Login, Force Logout, Updates, Fallback Notifications & Offline SQLite Screenshot Queues.
            </div>
          </div>

          <Space wrap>
            {selectedIds.length > 0 && (
              <Popconfirm
                title={`Delete ${selectedIds.length} selected queue log(s)?`}
                okButtonProps={{ danger: true }}
                okText="Delete Selected"
                onConfirm={handleBulkDelete}
              >
                <Button danger type="primary" icon={<DeleteOutlined />} loading={deleting}>
                  Delete Selected ({selectedIds.length})
                </Button>
              </Popconfirm>
            )}
            <Button icon={<ReloadOutlined />} onClick={refreshData}>
              Refresh Queue
            </Button>
          </Space>
        </div>
      </Card>

      <Card style={{ borderRadius: 12 }} styles={{ body: { padding: "8px 16px 16px" } }}>
        <Tabs
          items={[
            {
              key: "commands",
              label: (
                <Space size={8}>
                  <UnorderedListOutlined />
                  <span>Device Command Queue</span>
                  <Badge count={pendingCount} showZero />
                </Space>
              ),
              children: (
                <div style={{ width: "100%", height: 500 }}>
                  <AgGridReact
                    ref={gridRef}
                    theme={gridTheme}
                    rowData={commandQueue}
                    columnDefs={commandCols}
                    defaultColDef={{ sortable: true, resizable: true, filter: true }}
                    rowSelection={{ mode: "multiRow", checkboxes: true, headerCheckbox: true }}
                    onSelectionChanged={(e) => setSelectedIds((e.api.getSelectedRows() || []).map((r) => r.id))}
                    getRowId={(params) => String(params.data.id)}
                    pagination
                    paginationPageSize={12}
                    animateRows
                  />
                </div>
              ),
            },
            {
              key: "uploads",
              label: (
                <Space size={8}>
                  <CloudUploadOutlined />
                  <span>Offline Screenshot Upload Queue</span>
                </Space>
              ),
              children: (
                <div style={{ width: "100%", height: 460 }}>
                  <AgGridReact theme={gridTheme} rowData={uploadRows} columnDefs={uploadCols} defaultColDef={{ sortable: true, resizable: true, filter: true }} animateRows />
                </div>
              ),
            },
          ]}
        />
      </Card>
    </div>
  );
};

export default TrackerQueueLogsPage;
