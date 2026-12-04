import React, { useState, useMemo } from "react";
import { Card, Tag, Button, Space, Modal, Select, Switch, notification } from "antd";
import { AgGridReact } from "ag-grid-react";
import { gridTheme } from "@agConfig/AgGridConfig";
import { LaptopOutlined, UserAddOutlined, ReloadOutlined } from "@ant-design/icons";
import { useTrackerRealtime } from "@component/Tracker/TrackerRealtimeContext";

const InstalledMachinesPage = () => {
  const { unassignedMachines, users, trackerSettings, assignMachineToUser, refreshData } = useTrackerRealtime();
  const [assignMachine, setAssignMachine] = useState(null);
  const [assignUserId, setAssignUserId] = useState(null);
  const [assignUiMode, setAssignUiMode] = useState("with_ui");
  const [assignAutoLogin, setAssignAutoLogin] = useState(true);

  const handleAssign = async () => {
    if (!assignMachine || !assignUserId) return;
    await assignMachineToUser(assignMachine.machineId, assignUserId, {
      uiMode: assignUiMode,
      autoLogin: assignAutoLogin,
    });
    notification.success({
      message: "Machine Assigned",
      description: `${assignMachine.machineId} bound to employee${assignAutoLogin ? " & Remote Login queued." : "."}`,
    });
    setAssignMachine(null);
  };

  const cols = useMemo(
    () => [
      {
        headerName: "Permanent Machine ID",
        field: "machineId",
        minWidth: 165,
        cellRenderer: ({ value }) => <Tag color="geekblue" style={{ fontFamily: "monospace" }}>{value}</Tag>,
      },
      { headerName: "PC Hostname", field: "hostname", minWidth: 150 },
      { headerName: "OS", field: "os", minWidth: 140 },
      { headerName: "MAC Address", field: "macAddress", minWidth: 145 },
      { headerName: "IP Address", field: "ip", width: 130 },
      { headerName: "Version", field: "appVersion", width: 100 },
      {
        headerName: "Status",
        field: "runnerStatus",
        width: 150,
        cellRenderer: () => <Tag color="gold">STANDBY · {trackerSettings.standbyPollIntervalSec}s</Tag>,
      },
      { headerName: "Last Ping", field: "lastPingAt", width: 125 },
      {
        headerName: "Action",
        width: 165,
        pinned: "right",
        cellRenderer: ({ data }) => (
          <Button
            size="small"
            type="primary"
            icon={<UserAddOutlined />}
            onClick={() => {
              setAssignMachine(data);
              setAssignUserId(users[0]?.id || null);
              setAssignUiMode("with_ui");
              setAssignAutoLogin(true);
            }}
          >
            Assign Employee
          </Button>
        ),
      },
    ],
    [trackerSettings.standbyPollIntervalSec, users]
  );

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14, padding: 12 }}>
      <Card style={{ borderRadius: 12 }} styles={{ body: { padding: "14px 18px" } }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12 }}>
          <div>
            <Space>
              <LaptopOutlined style={{ fontSize: 18, color: "#1677ff" }} />
              <h2 style={{ margin: 0, fontSize: 18, fontWeight: 700 }}>Installed Machines (Unassigned PCs)</h2>
              <Tag color="blue">{unassignedMachines.length} Waiting</Tag>
            </Space>
            <div style={{ fontSize: 12, color: "#64748b", marginTop: 2 }}>
              PCs auto-register on install. Assign them to any existing Enterprise employee with instant Remote Login.
            </div>
          </div>
          <Button icon={<ReloadOutlined />} onClick={refreshData}>
            Refresh
          </Button>
        </div>
      </Card>

      <Card style={{ borderRadius: 12 }} styles={{ body: { padding: 12 } }}>
        <div style={{ width: "100%", height: 500 }}>
          <AgGridReact theme={gridTheme} rowData={unassignedMachines} columnDefs={cols} defaultColDef={{ sortable: true, resizable: true, filter: true }} animateRows />
        </div>
      </Card>

      <Modal
        open={Boolean(assignMachine)}
        onCancel={() => setAssignMachine(null)}
        onOk={handleAssign}
        okText="Assign & Push"
        title={`Assign PC ${assignMachine?.machineId || ""}`}
      >
        <Space direction="vertical" style={{ width: "100%" }} size={12}>
          <div>
            <div style={{ fontWeight: 600, marginBottom: 4 }}>Select Enterprise Employee</div>
            <Select
              showSearch
              optionFilterProp="label"
              style={{ width: "100%" }}
              value={assignUserId}
              onChange={setAssignUserId}
              options={users.map((u) => ({ label: `${u.name} (${u.department})`, value: u.id }))}
            />
          </div>
          <div>
            <div style={{ fontWeight: 600, marginBottom: 4 }}>Tracker UI Mode</div>
            <Select
              style={{ width: "100%" }}
              value={assignUiMode}
              onChange={setAssignUiMode}
              options={[
                { label: "Visible Full-Window UI", value: "with_ui" },
                { label: "Hidden / Silent Background Mode", value: "silent" },
              ]}
            />
          </div>
          <Space>
            <Switch checked={assignAutoLogin} onChange={setAssignAutoLogin} />
            <span>Queue automatic Remote Login on next standby poll</span>
          </Space>
        </Space>
      </Modal>
    </div>
  );
};

export default InstalledMachinesPage;
