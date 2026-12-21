import React, { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { debounce } from "lodash";
import {
  AgGridReact,
  gridTheme,
  defaultColDef,
  sideBarConfig,
  gridOptionsConfig,
} from "@agConfig/AgGridConfig";
import {
  Tooltip,
  Popconfirm,
  Avatar,
  InputNumber,
  Input,
  Badge,
  Select,
  Button,
} from "antd";

import {
  Link,
  usePage,
  router,
} from "@inertiajs/react";
import { Collapse } from "@shared/ui";
import { useRoute } from "@ziggy";
import NProgress from "nprogress";
import {
  EditOutlined,
  EyeOutlined,
  DeleteOutlined,
  UserOutlined,
  LockOutlined,
  UnlockOutlined,
  FileExcelOutlined,
  CommentOutlined,
  RobotOutlined
} from "@ant-design/icons";
import RichCellPreviewEditor from "./RichCellPreviewEditor";
import ProjectAiAgentsModal from "./ProjectAiAgentsModal";


const ProjectsTable = ({ projects, showDrawer, setRowData, api, onClose }) => {

  const hasPermission = (userpermission, permName) =>
    userpermission?.some((p) => p.name === permName);
  const { url, props: inertiaProps } = usePage();
  const { auth } = inertiaProps;

  const userPermissions = inertiaProps?.auth?.user?.role?.permissions ?? [];
  const can = (perm) => hasPermission(userPermissions, perm);
  const user = inertiaProps?.auth?.user ?? {};
  const permissions = inertiaProps?.permissions ?? []; // master list


  const hasViewProjectTeamPermission =
    Array.isArray(userPermissions) &&
    userPermissions.some((perm) => perm.name === "View Project Team");

  const hasViewScoreDetailsPermission =
    Array.isArray(userPermissions) &&
    userPermissions.some((perm) => perm.name === "View Score Details");

  const hasViewPersonalScoreDetailsPermission =
    Array.isArray(userPermissions) &&
    userPermissions.some((perm) => perm.name === "View Personal Score Details");

  const hasUpdateScorePermission =
    Array.isArray(userPermissions) &&
    userPermissions.some((perm) => perm.name === "Add/Update Score");

  const hasDeleteProjectPermission =
    Array.isArray(userPermissions) &&
    userPermissions.some((perm) => perm.name === "Delete Project");


  const route = useRoute();
  const [localRowData, setLocalRowData] = useState(projects);
  const gridRef = useRef(null);

  const isSuperAdmin =
    Number(user?.role_id) === 1 || user?.role?.name === "Super Admin";
  const isSSRM = inertiaProps.status === "Deliver";

  const [selectedIds, setSelectedIds] = useState([]);
  const [bulkStatus, setBulkStatus] = useState("Completed");
  const [bulkUpdating, setBulkUpdating] = useState(false);
  const [aiModalProject, setAiModalProject] = useState(null);
  const activeRowIdRef = useRef(null);

  const handleRowClicked = useCallback((event) => {
    const id = event?.data?.id;
    if (id === undefined || id === null) return;
    const nextId = String(id);
    if (activeRowIdRef.current === nextId) return;
    activeRowIdRef.current = nextId;
    document.querySelectorAll(".ag-row.project-row-active").forEach((el) => {
      el.classList.remove("project-row-active");
    });
    const escaped = typeof CSS !== "undefined" && CSS.escape ? CSS.escape(nextId) : nextId;
    document.querySelectorAll(`.ag-row[row-id="${escaped}"]`).forEach((el) => {
      el.classList.add("project-row-active");
    });
  }, []);

  const getRowClass = useCallback((params) => {
    const id = params?.data?.id;
    if (id === undefined || id === null) return "";
    return String(id) === activeRowIdRef.current ? "project-row-active" : "";
  }, []);

  const PROJECT_STATUS_OPTIONS = useMemo(
    () => [
      { value: "Planned", label: "Planned" },
      { value: "Pending", label: "Pending" },
      { value: "Takeoff On Progress", label: "Takeoff On Progress" },
      { value: "Pricing On Progress", label: "Pricing On Progress" },
      { value: "Completed", label: "Completed" },
      { value: "Hold", label: "Hold" },
      { value: "Revision", label: "Revision" },
      { value: "Cancelled", label: "Cancelled" },
      { value: "Deliver", label: "Deliver" },
    ],
    []
  );


  const colDefs = useMemo(() => [
    {
      headerName: "Project Points",
      headerTooltip: "Estimator Points",
      field: "project_points",
      filter: "agNumberColumnFilter",
      editable: false,
      sortable: true,
      cellRenderer: "agGroupCellRenderer",
      cellRendererParams: {
        suppressCount: true,
        innerRenderer: (params) => {
          const data = params.data;
          if (!data) return null;

          const total = Number(data.project_points || 0);
          const members = data.project_team_members || [];
          const used = members.reduce(
            (sum, m) => sum + Number(m.points_gain || 0),
            0
          );
          const left = Math.max(total - used, 0);
          const isJoined = members.some((m) => m.user_id === user.id);
          const isSuperAdmin = user.role_id === 1;
          if (!isSuperAdmin && !isJoined) {
            if (params.node) {
              params.node.setExpanded(false);
              params.node.expanded = false;
              params.node.master = false; // hides expand arrow
            }
            return (
              <span style={{ color: "#999", fontStyle: "italic" }}>N/A</span>
            );
          }
          let color = "green";
          if (left === 0) color = "red";
          else if (left < total / 2) color = "orange";
          return (
            <span style={{ fontWeight: 600, paddingLeft: 10, display: "inline-flex", alignItems: "center", gap: 4 }}>
              {total}
              <span style={{ color: "#94a3b8" }}>|</span>
              <span style={{ color: "#1677ff" }}>Used: {used}</span>
              <span style={{ color }}>{`/ Left: ${left}`}</span>
            </span>
          );
        },
      },
      masterDetail: true,
      isRowMaster: (params) => {
        const user = props?.auth?.user ?? {};
        const members = params.data?.project_team_members || [];
        const isJoined = members.some((m) => m.user_id === user.id);
        const isSuperAdmin = user.role_id === 1;
        return isSuperAdmin || isJoined;
      },
    },
    {
      headerName: "Team Members",
      headerTooltip: "Team Members names",
      field: "teams",
      editable: false,
      valueGetter: (params) => {
        const members = params.data.project_team_members || [];
        return members
          .map((m) => m.user?.name)
          .filter(Boolean)
          .join(", ");
      },
      cellRenderer: (params) => {
        const members = params.data.project_team_members || [];
        const names = params.value;
        const isJoined = members.some((m) => m.user?.id === auth.user.id);
        const isSuperAdmin = auth.user.role_id === 1;
        const showChatIcon = isSuperAdmin || (params.data.project_status !== "Pending" && isJoined);

        if (members.length === 0) {
          return (
            <div className="d-flex align-items-center">
              <Tooltip
                title="Join Project"
                className="btn btn-sm btn-primary me-1"
                color="blue"
                placement="left"
                onClick={() => showDrawer("JoinProject", params.data)}
              >
                <LockOutlined />
              </Tooltip>
              <span style={{ color: "#999", fontStyle: "italic" }}>
                No one has joined
              </span>
            </div>
          );
        }

        return (
          <div className="d-flex flex-column">
            <div className="d-flex align-items-center">
              {members.some((m) => m.user?.id === auth.user.id) ? (
                <div className="d-flex">
                  <Tooltip
                    title="Edit Join Project"
                    className="btn btn-sm btn-primary me-1"
                    color="blue"
                    placement="left"
                    onClick={() => showDrawer("EditJoinProject", params.data)}
                  >
                    <UnlockOutlined />
                  </Tooltip>
                  <Tooltip
                    title={`Delete from joined member`}
                    color="red"
                    placement="leftTop"
                  >
                    <Popconfirm
                      title={`Are you sure to delete from joined member`}
                      onConfirm={() => {
                        const members = params.data.project_team_members || [];
                        const currentUserMember = members.find(
                          (member) => member.user?.id === auth.user.id
                        );
                        confirmDelJoinedProject(currentUserMember.id);
                      }}
                      okText="Yes"
                      cancelText="No"
                    >
                      <DeleteOutlined
                        style={{ border: "1px dashed red" }}
                        className="btn btn-sm btn-danger me-1"
                      />
                    </Popconfirm>
                  </Tooltip>
                </div>
              ) : (
                <Tooltip
                  title="Join Project"
                  className="btn btn-sm btn-primary me-1"
                  color="blue"
                  placement="left"
                  onClick={() => showDrawer("JoinProject", params.data)}
                >
                  <LockOutlined />
                </Tooltip>
              )}
              {hasViewProjectTeamPermission && (
                <Tooltip
                  title="Team Full Detail"
                  className="btn btn-sm btn-info text-white me-1"
                  color="green"
                  placement="top"
                  onClick={() =>
                    showDrawer("ViewJoinMemberDetail", params.data)
                  }
                >
                  <EyeOutlined />
                </Tooltip>
              )}

              <Avatar.Group>
                {members.map((per, index) => {
                  const user = per.user;
                  const profileMedia = user?.media?.[0];
                  const canViewAllScores = hasViewScoreDetailsPermission;
                  const canViewOwnScore =
                    hasViewPersonalScoreDetailsPermission &&
                    user?.id === auth.user.id;

                  const isClickable = canViewAllScores || canViewOwnScore;

                  const avatarProps = isClickable
                    ? {
                      onClick: () =>
                        showDrawer("AddEditPoint", {
                          ...params.data,
                          member_id: per.id,
                          name: user.name,
                          points_gain: per.points_gain,
                        }),
                      style: {
                        cursor: "pointer",
                        backgroundColor: "#87d068",
                      },
                    }
                    : {};

                  return (
                    <Tooltip title={user?.name} key={index}>
                      {profileMedia ? (
                        <Avatar
                          src={`/${profileMedia.file_path}`}
                          alt={user.name}
                          size={42}
                          style={{
                            objectFit: "contain",
                          }}
                          {...avatarProps}
                        />
                      ) : (
                        <Avatar
                          icon={<UserOutlined />}
                          style={{
                            backgroundColor: "#87d068",
                            ...avatarProps.style,
                          }}
                          {...avatarProps}
                        />
                      )}
                    </Tooltip>
                  );
                })}
              </Avatar.Group>
            </div>
            <div className="mt-1 text-sm">{names}</div>
          </div>
        );
      },
    },
    {
      headerName: "Project Title",
      headerTooltip: "Project Title",
      field: "project_title",
      cellRenderer: (params) => {
        if (params.data?.project_title) {
          return params.data?.project_title;
        }
        return "N/A";
      },
    },
    {
      headerName: "Address",
      headerTooltip: "Project Address",
      field: "project_address",

      cellRenderer: (params) => {
        if (params.data?.project_address) {
          const div = document.createElement("div");
          div.innerHTML = params.value || "<i>No Address</i>";
          const text = div.textContent || div.innerText || "";
          return text.length > 100 ? text.substring(0, 100) + "..." : text;
        } else {
          return "N/A";
        }
      },
    },
    ...(can("View Client Admin")
      ? [
        {
          headerName: "Client Name Admin",
          headerTooltip: "Client Name For Admin",
          field: "client_name_for_admin",

          cellRenderer: (params) => {
            if (params.data?.client_name_for_admin) {
              const div = document.createElement("div");
              div.innerHTML =
                params.value || "<i>No Client Name For Admin</i>";
              const text = div.textContent || div.innerText || "";
              return text.length > 100
                ? text.substring(0, 100) + "..."
                : text;
            } else {
              return "N/A";
            }
          },
        },
      ]
      : []),

    {
      headerName: "Mask Client Name",
      headerTooltip: "Masked Client Name",
      field: "mask_client_name",
      valueGetter: (params) => {
        const name = params.data?.client_name_for_admin || "";
        if (!name) return "N/A";

        const clean = name.replace(/\s+/g, " ").trim(); // normalize spaces

        return `bid#${clean.slice(0, 3).toLowerCase()}${clean.slice(-3).toLowerCase()}`;
      },
      cellRenderer: (params) => {
        return params.value;
      },
    },

    ...(can("View Client")
      ? [
        {
          headerName: "Client Notes",
          headerTooltip: "Client Notes",
          field: "client.notes",

          cellRenderer: (params) => {
            if (params.data.client?.notes) {
              const div = document.createElement("div");
              div.innerHTML = params.value || "<i>No Client Notes</i>";
              const text = div.textContent || div.innerText || "";
              return text.length > 100
                ? text.substring(0, 100) + "..."
                : text;
            } else {
              return "N/A";
            }
          },
        },
      ]
      : []),
    ...(can("View Admin Notes")
      ? [
        {
          headerName: "Admin | Supervisor Notes",
          headerTooltip:
            "Notes from admin or supervisor or from any Authenticate user",
          field: "project_admin_notes",

          cellRenderer: (params) => {
            if (params.data?.project_admin_notes) {
              const div = document.createElement("div");
              div.innerHTML = params.value || "<i>No Notes</i>";
              const text = div.textContent || div.innerText || "";
              return text.length > 100
                ? text.substring(0, 100) + "..."
                : text;
            } else {
              return "N/A";
            }
          },
        },
      ]
      : []),

    {
      headerName: "Estimator Notes",
      headerTooltip: "Notes from estimator or from any authorise user",
      field: "project_notes_estimator",

      cellRenderer: (params) => {
        if (params.data?.project_notes_estimator) {
          const div = document.createElement("div");
          div.innerHTML = params.value || "<i>No Notes</i>";
          const text = div.textContent || div.innerText || "";
          return text.length > 100 ? text.substring(0, 100) + "..." : text;
        } else {
          return "N/A";
        }
      },
    },
    ...(can("View Private Notes")
      ? [
        {
          headerName: "Client Notes Only Admin",
          headerTooltip: "Client Notes only admin or autorised by admin",
          field: "notes_private",
          cellRenderer: (params) => {
            if (params.data?.notes_private) {
              const div = document.createElement("div");
              div.innerHTML = params.value || "<i>No Notes</i>";
              const text = div.textContent || div.innerText || "";
              return text.length > 100
                ? text.substring(0, 100) + "..."
                : text;
            } else {
              return "N/A";
            }
          },
        },
      ]
      : []),
    ...(can("View Initial Link(onside)")
      ? [
        {
          headerName: "OnSide Link / Admin",
          headerTooltip: "Link during project submition by admin",
          field: "project_init_link",

          cellRenderer: (params) => {
            if (params.data.project_init_link) {
              // return params.data.project_init_link;
              return (
                <>
                  <a href={params.data.project_init_link} target="_blank">
                    OnSide Link.
                  </a>
                </>
              );
            } else {
              return "N/A";
            }
          },
        },
      ]
      : []),
    {
      headerName: "Offside Link / Estimator",
      headerTooltip: "Link during project submition by estimator",
      field: "project_final_link",
      cellRenderer: (params) => {
        if (params.data.project_final_link) {
          // return params.data.project_final_link;
          return (
            <>
              <a href={params.data.project_final_link} target="_blank">
                OffSide Link.
              </a>
            </>
          );
        } else {
          return "N/A";
        }
      },
    },
    {
      headerName: "Project Pricing",
      headerTooltip: "Project Pricing",
      field: "project_pricing",
      cellRenderer: (params) => {
        if (params.data.project_pricing) {
          return params.data.project_pricing;
        } else {
          return "N/A";
        }
      },
    },
    {
      headerName: "Prect Area",
      headerTooltip: "Project Area",
      field: "project_area",
      cellRenderer: (params) => {
        if (params.data.project_area) {
          return params.data.project_area;
        } else {
          return "N/A";
        }
      },
    },
    {
      headerName: "Construction Type",
      headerTooltip: "Project Counstruction Type",
      field: "project_construction_type",
      cellRenderer: (params) => {
        if (params.data.project_construction_type) {
          return params.data.project_construction_type;
        } else {
          return "N/A";
        }
      },
    },
    {
      headerName: "Line Items Pricing",
      headerTooltip: "Project Line Items Pricing",
      field: "project_line_items_pricing",
      cellRenderer: (params) => {
        if (params.data.project_line_items_pricing) {
          return params.data.project_line_items_pricing;
        } else {
          return "N/A";
        }
      },
    },
    {
      headerName: "Floor Number",
      headerTooltip: "Project Floor Number",
      field: "project_floor_number",
      cellRenderer: (params) => {
        if (params.data.project_floor_number) {
          return params.data.project_floor_number;
        } else {
          return "N/A";
        }
      },
    },
    {
      headerName: "Due Date",
      field: "project_due_date",
      editable: false,
      cellEditor: "agDateCellEditor",
      cellRenderer: function (params) {
        if (params.value) {
          const date = new Date(params.value);
          if (!isNaN(date)) {
            const options = {
              year: "numeric",
              month: "short",
              day: "numeric",
              weekday: "long",
            };
            return new Intl.DateTimeFormat("en-US", options).format(date);
          } else {
            return "Invalid Date";
          }
        } else {
          return "Not Set Yet Now.";
        }
      },
    },
    {
      headerName: "| Days | Hrs | Min | Sec |",
      field: "project_due_date",
      filter: false,
      editable: false,
      cellRenderer: (props) => {
        const dueDate = new Date(props.value);

        const Countdown = () => {
          const [timeLeft, setTimeLeft] = useState(calcTimeLeft());

          function calcTimeLeft() {
            const now = new Date();
            const diffMs = dueDate - now;
            if (diffMs <= 0) return [0, 0, 0, 0];

            const days = Math.floor(diffMs / 86400000);
            const hrs = Math.floor((diffMs % 86400000) / 3600000);
            const mins = Math.floor(((diffMs % 86400000) % 3600000) / 60000);
            const secs = Math.floor(
              (((diffMs % 86400000) % 3600000) % 60000) / 1000
            );
            return [days, hrs, mins, secs];
          }

          useEffect(() => {
            const timer = setInterval(() => setTimeLeft(calcTimeLeft()), 1000);
            return () => clearInterval(timer);
          }, []);

          const [days, hrs, mins, secs] = timeLeft;
          const expired = dueDate < new Date();

          return (
            <div
              className={expired ? "text-danger" : ""}
              style={{ display: "flex", gap: "4px" }}
            >
              <button className="btn btn-sm btn-outline-primary">
                {String(days).padStart(2, "0")}
              </button>
              <button className="btn btn-sm btn-outline-warning">
                {String(hrs).padStart(2, "0")}
              </button>
              <button className="btn btn-sm btn-outline-info">
                {String(mins).padStart(2, "0")}
              </button>
              <button className="btn btn-sm btn-outline-danger">
                {String(secs).padStart(2, "0")}
              </button>
            </div>
          );
        };

        return <Countdown />;
      },
    },
    {
      headerName: "Main Scope",
      headerTooltip: "Project Main Scope",
      field: "project_main_scope",
      cellRenderer: (params) => {
        if (params.data?.project_main_scope) {
          const div = document.createElement("div");
          div.innerHTML = params.value || "<i>No Notes</i>";
          const text = div.textContent || div.innerText || "";
          return text.length > 100 ? text.substring(0, 100) + "..." : text;
        } else {
          return "N/A";
        }
      },
    },
    {
      headerName: "Scope Details",
      headerTooltip: "Project Scope Details",
      field: "project_scope_details",
      cellRenderer: (params) => {
        if (params.data?.project_scope_details) {
          const div = document.createElement("div");
          div.innerHTML = params.value || "<i>No Notes</i>";
          const text = div.textContent || div.innerText || "";
          return text.length > 100 ? text.substring(0, 100) + "..." : text;
        } else {
          return "N/A";
        }
      },
    },
    {
      headerName: "Project Template",
      headerTooltip: "Project Template",
      field: "project_template",
      cellRenderer: (params) => {
        if (params.data.project_template) {
          return params.data.project_template;
        } else {
          return "N/A";
        }
      },
    },
    ...(can("View Budget")
      ? [
        {
          headerName: "Project Total Budget",
          headerTooltip: "Total Budget Of The Project",
          field: "budget_total",
          filter: "agNumberColumnFilter",

          cellRenderer: (params) => {
            if (params.data?.budget_total) {
              return params.data?.budget_total;
            }
            return "N/A";
          },
        },
      ]
      : []),

    ...(can("View Deduction")
      ? [
        {
          headerName: "Deduction Amount",
          headerTooltip: "Amount Of Deduction",
          field: "deduction_amount",
          filter: "agNumberColumnFilter",
          cellRenderer: (params) => {
            if (params.data?.deduction_amount) {
              return params.data?.deduction_amount;
            }
            return "N/A";
          },
        },
      ]
      : []),

    ...(can("View Budget")
      ? [
        {
          headerName: "Final Price",
          headerTooltip: "Final Price After All, Tax, Discount ...",
          field: "final_Price",
          filter: "agNumberColumnFilter",
          cellRenderer: (params) => {
            const budget = params.data?.budget_total;
            const deduction = params.data?.deduction_amount ?? 0; // Treat null/undefined as 0

            if (budget !== null && budget !== undefined && budget !== "") {
              const total = budget - deduction;
              return `$${total}`;
            }
            return "N/A";
          },
        },
      ]
      : []),

    {
      headerName: "Project Status",
      field: "project_status",
      floatingFilter: isSSRM,
      cellRenderer: (params) => {
        const status = params.data.project_status;
        const statusClasses = {
          Pending: "active-status-pending",
          "Takeoff On Progress": "active-status-progress",
          "Pricing On Progress": "active-status-pricing",
          Completed: "active-status-completed",
          Revision: "active-status-revision",
          Hold: "active-status-hold",
          Cancelled: "active-status-cancelled",
          Deliver: "active-status-deliver",
          default: "default",
        };

        const statusClass = statusClasses[status] || statusClasses.default;

        return (
          <span
            className={`${statusClass}`}
            style={{ padding: "3px", borderRadius: "3px" }}
          >
            {status}
          </span>
        );
      },
    },
    {
      headerName: "In Source / Out Source",
      field: "project_source",
    },
    {
      headerName: "View | Update | Delete",
      field: "actions",
      filter: false,
      editable: false,
      sortable: false,
      cellRenderer: (params) => (
        <>
          <div className="btn-group btn-group-sm">
            <Tooltip
              className="btn btn-sm me-1"
              style={{ background: "#7c3aed", borderColor: "#7c3aed", color: "#fff" }}
              title="Multi-Agent AI (Scope · Excel BOQ · QA)"
              color="purple"
              placement="leftTop"
              onClick={() => setAiModalProject(params.data)}
            >
              <RobotOutlined />
            </Tooltip>
            <Tooltip
              className="btn btn-success btn-sm me-1"
              title={`View Full Records`}
              color="green"
              placement="leftTop"
              onClick={() => showDrawer("view", params.data)}
            >
              <EyeOutlined />
            </Tooltip>
            <Tooltip
              className="btn btn-warning btn-sm me-1"
              title={`Edit Project`}
              color="orange"
              placement="leftTop"
              onClick={() => showDrawer("edit", params.data)}
            >
              <EditOutlined />
            </Tooltip>
            {hasDeleteProjectPermission && (
              <Tooltip title={`Delete Project`} color="red" placement="leftTop">
                <Popconfirm
                  title={`Are you sure you want to delete project`}
                  onConfirm={() => confirmDelProject(params.data.id)}
                  okText="Yes"
                  cancelText="No"
                >
                  <DeleteOutlined
                    style={{ border: "1px dashed red" }}
                    className="btn btn-sm btn-danger"
                  />
                </Popconfirm>
              </Tooltip>
            )}
          </div>
        </>
      ),
    },
  ], [
    userPermissions,
    auth?.user?.id,
    hasViewProjectTeamPermission,
    hasViewScoreDetailsPermission,
    hasViewPersonalScoreDetailsPermission,
    hasUpdateScorePermission,
    hasDeleteProjectPermission,
    isSSRM
  ]);

  useEffect(() => {
    setRowData(projects);
  }, [projects]);

  const loadedRowsCacheRef = useRef(new Map());
  const forceDbSearchRef = useRef(false);
  const [deliverFilterMeta, setDeliverFilterMeta] = useState(null); // { source: 'local' | 'db', count: number }

  const refreshGrid = useCallback(() => {
    if (gridRef.current?.api) {
      if (isSSRM) {
        gridRef.current.api.refreshServerSide();
      } else {
        gridRef.current.api.redrawRows();
      }
    }
  }, [isSSRM]);

  const confirmDelProject = async (id) => {
    try {
      const { data } = await axios.delete(route("project.destroy", id));
      if (data.project) {
        api.success({
          message: "Success",
          description: data.message,
          placement: "topRight",
        });
        setRowData(prev => prev.filter(p => p.id !== id));
      }
    } catch (error) {
      api.error({
        message: "Error",
        description: "Failed to delete project",
        placement: "topRight",
      });
    }
  };

  const confirmDelJoinedProject = async (id) => {
    try {
      const { data } = await axios.delete(route("DeleteJoinProject", id));
      if (data.project) {
        api.success({
          message: "success",
          description: data.message,
          placement: "topRight",
        });
        setRowData(prev => prev.map(p => p.id === data.project.id ? data.project : p));
      }
    } catch (error) {
      api.error({
        message: "error",
        description: "Failed to remove from joined project",
        placement: "topRight",
      });
    }
  };

  const enhancedColDefs = useMemo(() => {
    const NON_EDITABLE_FIELDS = new Set(["actions", "teams", "client.notes", "final_Price"]);

    const isInlineEditable = (col) => {
      if (!col) return false;
      if (NON_EDITABLE_FIELDS.has(col.field)) return false;
      if (col.headerName === "Mask Client Name") return false;
      if (col.field === "project_points" && Number(user?.role_id) !== 1) return false;
      return Boolean(col.field);
    };

    const isPreviewable = (col) => {
      if (!col || !col.field) return false;
      if (col.field === "actions" || col.field === "teams" || col.field === "project_points") return false;
      return true;
    };

    const openEditColumnModal = (payload) => {
      showDrawer("EditColumn", payload);
    };

    return colDefs.map((col) => {
      const canEdit = isInlineEditable(col);
      const canPreview = isPreviewable(col);

      const nextCol = { ...col };

      // 1. Double-click opens AG Grid Popup Viewer with proper Rich HTML rendering
      if (canPreview) {
        nextCol.editable = true;
        nextCol.cellEditor = RichCellPreviewEditor;
        nextCol.cellEditorPopup = true;
        nextCol.cellEditorPopupPosition = "over";
        nextCol.cellEditorParams = {
          canInlineEdit: canEdit,
          onOpenEditModal: openEditColumnModal,
        };
      }

      // 2. Top-left hover pencil icon -> single-click opens centered EditColumn Modal
      if (canEdit) {
        if (col.cellRenderer === "agGroupCellRenderer" && col.cellRendererParams?.innerRenderer) {
          const origInner = col.cellRendererParams.innerRenderer;
          nextCol.cellRendererParams = {
            ...col.cellRendererParams,
            innerRenderer: (params) => (
              <div className="project-editable-cell">
                <button
                  type="button"
                  className="project-cell-edit-btn"
                  title={`Edit ${col.headerName || col.field}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    openEditColumnModal({
                      ...params.data,
                      field: col.field,
                      value: params.value,
                      id: params.data?.id,
                    });
                  }}
                >
                  <EditOutlined style={{ fontSize: 10 }} />
                </button>
                {origInner(params)}
              </div>
            ),
          };
        } else {
          const origRenderer = col.cellRenderer;
          nextCol.cellRenderer = (params) => {
            if (!params?.data) return null;
            const content =
              typeof origRenderer === "function"
                ? origRenderer(params)
                : params.valueFormatted ?? params.value;
            return (
              <div className="project-editable-cell">
                <button
                  type="button"
                  className="project-cell-edit-btn"
                  title={`Edit ${col.headerName || col.field}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    openEditColumnModal({
                      ...params.data,
                      field: col.field,
                      value: params.value,
                      id: params.data?.id,
                    });
                  }}
                >
                  <EditOutlined style={{ fontSize: 10 }} />
                </button>
                <span className="project-editable-cell-content">{content}</span>
              </div>
            );
          };
        }
      }

      return nextCol;
    });
  }, [colDefs, user?.role_id, showDrawer]);

  const gridOptions = {
    masterDetail: true,
    detailRowAutoHeight: true,
  };

  const DetailCellRenderer = (props) => {
    const data = props.data;
    if (!data) return null;

    const isSuperAdmin = user.role_id === 1;
    const projectMembers = data?.project_team_members ?? [];
    const currentUserMember = projectMembers.find((m) => m.user_id === user.id);

    // Filter members based on permissions
    const displayMembers = isSuperAdmin ? projectMembers : (currentUserMember ? [currentUserMember] : []);

    const [loading, setLoading] = useState(false);
    const [members, setMembers] = useState(displayMembers);
    const totalPoints = Number(data?.project_points ?? 0);
    const usedPoints = members.reduce(
      (sum, m) => sum + Number(m.points_gain || 0),
      0
    );
    const leftPoints = totalPoints - usedPoints;
    const isOverLimit = usedPoints > totalPoints;

    const handleChange = (id, value) => {
      if (!isSuperAdmin) return; // Non-super admin cannot edit
      const parsed = Math.max(0, Number(value) || 0);
      setMembers((prev) => {
        const otherUsed = prev.reduce(
          (sum, m) => (m.id === id ? sum : sum + Number(m.points_gain || 0)),
          0
        );
        const maxAllowed = Math.max(0, totalPoints - otherUsed);
        const clamped = Math.min(parsed, maxAllowed);
        return prev.map((m) => (m.id === id ? { ...m, points_gain: clamped } : m));
      });
    };

    const handleUpdate = async () => {
      if (!isSuperAdmin) {
        api.error({
          message: "Permission Denied",
          description: "Only Super Admin can update team member scores.",
          placement: "topRight",
        });
        return;
      }

      const totalUsed = members.reduce(
        (sum, m) => sum + Number(m.points_gain || 0),
        0
      );
      if (totalUsed > totalPoints) {
        api.error({
          message: "Validation Error",
          description: `Total assigned points (${totalUsed}) exceed total project points (${totalPoints}).`,
          placement: "topRight",
        });
        return;
      }
      try {
        NProgress.start();
        setLoading(true);
        const { data: response } = await axios.put(
          route("project.bulkUpdateScores", data.id),
          { members }
        );
        if (response.project) {
          const respMembers = Array.isArray(response.project.project_team_members)
            ? response.project.project_team_members
            : [];
          const updatedMembers =
            respMembers.length > 0
              ? respMembers.map((rm) => {
                  const existing = members.find((m) => m.id === rm.id);
                  return existing ? { ...existing, ...rm, user: rm.user || existing.user } : rm;
                })
              : members;
          const updatedProject = {
            ...data,
            ...response.project,
            project_team_members: updatedMembers,
          };

          setMembers(
            isSuperAdmin
              ? updatedMembers
              : updatedMembers.filter((m) => m.user_id === user.id)
          );

          if (typeof setRowData === "function") {
            setRowData((prev) =>
              Array.isArray(prev)
                ? prev.map((p) =>
                    p.id === updatedProject.id ? { ...p, ...updatedProject } : p
                  )
                : prev
            );
          }

          const masterNode =
            gridRef.current?.api?.getRowNode?.(String(updatedProject.id)) || null;
          if (masterNode && typeof masterNode.setData === "function") {
            masterNode.setData(updatedProject);
          }

          if (isSSRM) {
            loadedRowsCacheRef.current.set(updatedProject.id, updatedProject);
          }

          api.success({
            message: "Success",
            description: response.message,
            placement: "topRight",
          });

          if (gridRef.current?.api) {
            gridRef.current.api.refreshCells({
              rowNodes: masterNode ? [masterNode] : undefined,
              columns: ["project_points"],
              force: true,
            });
          }
        }
      } catch (error) {
        console.error(error.response?.data);
        api.error({
          message: "Error",
          description:
            error.response?.data?.message ||
            "Failed to update project team scores",
          placement: "topRight",
        });
      } finally {
        NProgress.done();
        setLoading(false);
      }
    };

    const stripHtml = (html) => {
      if (!html) return "";
      const div = document.createElement("div");
      div.innerHTML = html;
      return div.textContent || div.innerText || "";
    };

    const statusColors = {
      Pending: { bg: "#fff7ed", color: "#c2410c", border: "#fed7aa" },
      "Takeoff On Progress": { bg: "#eff6ff", color: "#1d4ed8", border: "#bfdbfe" },
      "Pricing On Progress": { bg: "#f5f3ff", color: "#6d28d9", border: "#ddd6fe" },
      Completed: { bg: "#ecfdf5", color: "#047857", border: "#a7f3d0" },
      Hold: { bg: "#fefce8", color: "#a16207", border: "#fde047" },
      Revision: { bg: "#fdf2f8", color: "#be185d", border: "#fbcfe8" },
      Cancelled: { bg: "#fef2f2", color: "#b91c1c", border: "#fecaca" },
      Deliver: { bg: "#ecfeff", color: "#0e7490", border: "#a5f3fc" },
    };
    const stStyle = statusColors[data.project_status] || {
      bg: "#f1f5f9",
      color: "#334155",
      border: "#cbd5e1",
    };

    const DataField = ({ label, value, show = true, fullWidth = false }) => {
      if (!show || !value) return null;
      return (
        <div
          className="project-detail-field"
          style={{
            gridColumn: fullWidth ? "1 / -1" : "auto",
            background: "#f8fafc",
            border: "1px solid #e2e8f0",
            borderRadius: 8,
            padding: "8px 12px",
            minWidth: 0,
          }}
        >
          <div
            style={{
              fontSize: 11,
              fontWeight: 600,
              textTransform: "uppercase",
              letterSpacing: "0.03em",
              color: "#64748b",
              marginBottom: 3,
            }}
          >
            {label}
          </div>
          <div
            style={{
              fontSize: 13,
              color: "#0f172a",
              lineHeight: 1.5,
              whiteSpace: "pre-wrap",
              wordBreak: "break-word",
              overflowWrap: "anywhere",
              userSelect: "text",
            }}
          >
            {value}
          </div>
        </div>
      );
    };

    const SectionHeading = ({ title }) => (
      <div
        style={{
          fontSize: 11,
          fontWeight: 700,
          textTransform: "uppercase",
          letterSpacing: "0.05em",
          color: "#475569",
          marginTop: 14,
          marginBottom: 8,
          display: "flex",
          alignItems: "center",
          gap: 8,
        }}
      >
        <span>{title}</span>
        <span style={{ flex: 1, height: 1, background: "#e2e8f0" }} />
      </div>
    );

    const hasSpecs =
      !!data.project_construction_type ||
      !!data.project_area ||
      !!data.project_floor_number ||
      !!data.project_line_items_pricing;

    const hasScopes =
      !!data.project_main_scope ||
      !!data.project_scope_details ||
      !!data.project_pricing;

    const hasNotes =
      (can("View Client") && !!data.client?.notes) ||
      (can("View Admin Notes") && isSuperAdmin && !!data.project_admin_notes) ||
      !!data.project_notes_estimator ||
      (can("View Private Notes") && !!data.notes_private);

    const hasLinks =
      (can("View Initial Link(onside)") && !!data.project_init_link) ||
      !!data.project_final_link;

    const maskClient = data.client_name_for_admin
      ? `bid#${stripHtml(data.client_name_for_admin || "").slice(0, 3).toLowerCase()}${stripHtml(data.client_name_for_admin || "").slice(-3).toLowerCase()}`
      : "";

    return (
      <div
        className="project-master-detail-panel"
        style={{
          padding: 16,
          background: "#f1f5f9",
          borderTop: "1px solid #e2e8f0",
          borderBottom: "1px solid #e2e8f0",
          maxHeight: "82vh",
          overflowY: "auto",
          overflowX: "hidden",
          userSelect: "text",
          whiteSpace: "normal",
          wordBreak: "break-word",
          overflowWrap: "anywhere",
          fontFamily: "inherit",
        }}
      >
        <div className="row m-0 g-3">
          {/* Left Column - Project Details */}
          <div className={isSuperAdmin ? "col-12 col-lg-7" : "col-12"}>
            <div
              style={{
                background: "#ffffff",
                border: "1px solid #e2e8f0",
                borderRadius: 12,
                boxShadow: "0 1px 3px rgba(15, 23, 42, 0.05)",
                padding: 18,
              }}
            >
              {/* Header */}
              <div
                style={{
                  display: "flex",
                  flexWrap: "wrap",
                  alignItems: "flex-start",
                  justifyContent: "space-between",
                  gap: 10,
                  paddingBottom: 12,
                  borderBottom: "1px solid #f1f5f9",
                  marginBottom: 12,
                }}
              >
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ fontSize: 11, fontWeight: 700, color: "#1677ff", textTransform: "uppercase", letterSpacing: "0.04em" }}>
                    Project Details
                  </div>
                  <div
                    style={{
                      fontSize: 16,
                      fontWeight: 700,
                      color: "#0f172a",
                      marginTop: 2,
                      lineHeight: 1.35,
                      whiteSpace: "normal",
                      wordBreak: "break-word",
                    }}
                  >
                    {data.project_title || "Untitled Project"}
                  </div>
                </div>
                {data.project_status && (
                  <span
                    style={{
                      background: stStyle.bg,
                      color: stStyle.color,
                      border: `1px solid ${stStyle.border}`,
                      borderRadius: 999,
                      padding: "3px 10px",
                      fontSize: 12,
                      fontWeight: 600,
                      flexShrink: 0,
                    }}
                  >
                    {data.project_status}
                  </span>
                )}
              </div>

              {/* Overview & Client */}
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
                  gap: 10,
                }}
              >
                <DataField label="Address" value={stripHtml(data.project_address)} show={!!data.project_address} fullWidth />
                <DataField label="Template" value={stripHtml(data.project_template)} show={!!data.project_template} />
                {can("View Client Admin") && isSuperAdmin && (
                  <DataField label="Client (Admin)" value={stripHtml(data.client_name_for_admin)} show={!!data.client_name_for_admin} />
                )}
                <DataField label="Mask Client" value={maskClient} show={!!data.client_name_for_admin} />
              </div>

              {/* Construction & Area Info */}
              {hasSpecs && (
                <>
                  <SectionHeading title="Construction & Specs" />
                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
                      gap: 10,
                    }}
                  >
                    <DataField label="Construction Type" value={data.project_construction_type} show={!!data.project_construction_type} />
                    <DataField label="Area" value={data.project_area} show={!!data.project_area} />
                    <DataField label="Floor Number" value={data.project_floor_number} show={!!data.project_floor_number} />
                    <DataField label="Line Items Pricing" value={data.project_line_items_pricing} show={!!data.project_line_items_pricing} />
                  </div>
                </>
              )}

              {/* Scopes & Pricing */}
              {hasScopes && (
                <>
                  <SectionHeading title="Scope & Pricing" />
                  <div style={{ display: "grid", gridTemplateColumns: "1fr", gap: 10 }}>
                    <DataField label="Main Scope" value={stripHtml(data.project_main_scope)} show={!!data.project_main_scope} fullWidth />
                    <DataField label="Scope Details" value={stripHtml(data.project_scope_details)} show={!!data.project_scope_details} fullWidth />
                    <DataField label="Pricing" value={stripHtml(data.project_pricing)} show={!!data.project_pricing} fullWidth />
                  </div>
                </>
              )}

              {/* Notes */}
              {hasNotes && (
                <>
                  <SectionHeading title="Notes" />
                  <div style={{ display: "grid", gridTemplateColumns: "1fr", gap: 10 }}>
                    {can("View Client") && (
                      <DataField label="Client Notes" value={stripHtml(data.client?.notes)} show={!!data.client?.notes} fullWidth />
                    )}
                    {can("View Admin Notes") && isSuperAdmin && (
                      <DataField label="Admin Notes" value={stripHtml(data.project_admin_notes)} show={!!data.project_admin_notes} fullWidth />
                    )}
                    <DataField label="Estimator Notes" value={stripHtml(data.project_notes_estimator)} show={!!data.project_notes_estimator} fullWidth />
                    {can("View Private Notes") && (
                      <DataField label="Private Notes" value={stripHtml(data.notes_private)} show={!!data.notes_private} fullWidth />
                    )}
                  </div>
                </>
              )}

              {/* Links */}
              {hasLinks && (
                <>
                  <SectionHeading title="Project Links" />
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
                    {can("View Initial Link(onside)") && data.project_init_link && (
                      <a
                        href={data.project_init_link}
                        target="_blank"
                        rel="noreferrer"
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: 6,
                          padding: "6px 12px",
                          borderRadius: 8,
                          background: "#eff6ff",
                          border: "1px solid #bfdbfe",
                          color: "#1d4ed8",
                          fontSize: 13,
                          fontWeight: 600,
                          textDecoration: "none",
                        }}
                      >
                        Admin Link ↗
                      </a>
                    )}
                    {data.project_final_link && (
                      <a
                        href={data.project_final_link}
                        target="_blank"
                        rel="noreferrer"
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: 6,
                          padding: "6px 12px",
                          borderRadius: 8,
                          background: "#ecfdf5",
                          border: "1px solid #a7f3d0",
                          color: "#047857",
                          fontSize: 13,
                          fontWeight: 600,
                          textDecoration: "none",
                        }}
                      >
                        Estimator Link ↗
                      </a>
                    )}
                  </div>
                </>
              )}

              {/* Budget Info */}
              {can("View Budget") && !!data.budget_total && (
                <>
                  <SectionHeading title="Budget Summary" />
                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))",
                      gap: 10,
                    }}
                  >
                    <DataField label="Total Budget" value={`$${data.budget_total}`} show={!!data.budget_total} />
                    {can("View Deduction") && (
                      <DataField label="Deduction" value={`$${data.deduction_amount}`} show={!!data.deduction_amount} />
                    )}
                    <DataField label="Final Price" value={`$${data.budget_total - (data.deduction_amount ?? 0)}`} show={!!data.budget_total} />
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Right Column - Team Member Scores (Only for Super Admin) */}
          {isSuperAdmin && (
            <div className="col-12 col-lg-5">
              <div
                style={{
                  background: "#ffffff",
                  border: "1px solid #e2e8f0",
                  borderRadius: 12,
                  boxShadow: "0 1px 3px rgba(15, 23, 42, 0.05)",
                  padding: 18,
                  height: "100%",
                }}
              >
                <div
                  style={{
                    paddingBottom: 12,
                    borderBottom: "1px solid #f1f5f9",
                    marginBottom: 14,
                  }}
                >
                  <div style={{ fontSize: 11, fontWeight: 700, color: "#1677ff", textTransform: "uppercase", letterSpacing: "0.04em" }}>
                    Points Allocation
                  </div>
                  <div style={{ fontSize: 15, fontWeight: 700, color: "#0f172a", marginTop: 2 }}>
                    Team Member Scores
                  </div>
                </div>

                {/* Stats Grid */}
                <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 10, marginBottom: 16 }}>
                  <div style={{ padding: "10px 12px", borderRadius: 10, background: "#eff6ff", border: "1px solid #bfdbfe" }}>
                    <div style={{ fontSize: 11, fontWeight: 600, color: "#1e40af", textTransform: "uppercase" }}>Total</div>
                    <div style={{ fontSize: 20, fontWeight: 700, color: "#1d4ed8", lineHeight: 1.3 }}>{totalPoints}</div>
                  </div>
                  <div style={{ padding: "10px 12px", borderRadius: 10, background: "#f0f9ff", border: "1px solid #bae6fd" }}>
                    <div style={{ fontSize: 11, fontWeight: 600, color: "#0369a1", textTransform: "uppercase" }}>Used</div>
                    <div style={{ fontSize: 20, fontWeight: 700, color: "#0284c7", lineHeight: 1.3 }}>{usedPoints}</div>
                  </div>
                  <div
                    style={{
                      padding: "10px 12px",
                      borderRadius: 10,
                      background: leftPoints < 0 ? "#fef2f2" : "#ecfdf5",
                      border: `1px solid ${leftPoints < 0 ? "#fecaca" : "#a7f3d0"}`,
                    }}
                  >
                    <div style={{ fontSize: 11, fontWeight: 600, color: leftPoints < 0 ? "#991b1b" : "#065f46", textTransform: "uppercase" }}>
                      Remaining
                    </div>
                    <div style={{ fontSize: 20, fontWeight: 700, color: leftPoints < 0 ? "#dc2626" : "#059669", lineHeight: 1.3 }}>
                      {leftPoints}
                    </div>
                  </div>
                </div>

                {/* Members Section */}
                {members.length > 0 ? (
                  <>
                    <div style={{ fontSize: 12, fontWeight: 700, color: "#475569", marginBottom: 8, textTransform: "uppercase", letterSpacing: "0.03em" }}>
                      Assigned Members ({members.length})
                    </div>
                    <div style={{ maxHeight: 360, overflowY: "auto", display: "flex", flexDirection: "column", gap: 8 }}>
                      {members.map((m) => {
                        const otherUsed = members.reduce(
                          (sum, item) =>
                            item.id === m.id ? sum : sum + Number(item.points_gain || 0),
                          0
                        );
                        const maxAllowed = Math.max(0, totalPoints - otherUsed);
                        return (
                          <div
                            key={m.id}
                            style={{
                              padding: "10px 12px",
                              borderRadius: 10,
                              background: "#f8fafc",
                              border: "1px solid #e2e8f0",
                              display: "flex",
                              justifyContent: "space-between",
                              alignItems: "center",
                              gap: 10,
                            }}
                          >
                            <div style={{ minWidth: 0, flex: 1 }}>
                              <div
                                style={{
                                  fontSize: 13,
                                  fontWeight: 600,
                                  color: "#0f172a",
                                  whiteSpace: "normal",
                                  wordBreak: "break-word",
                                }}
                              >
                                {m.user?.name || "Unknown User"}
                              </div>
                              <div style={{ fontSize: 12, color: "#64748b", marginTop: 2 }}>
                                Assigned: <strong style={{ color: "#1677ff" }}>{Number(m.points_gain || 0)} pts</strong>
                                <span style={{ marginLeft: 8, color: "#94a3b8" }}>
                                  (Max: {maxAllowed})
                                </span>
                              </div>
                            </div>
                            <InputNumber
                              size="middle"
                              value={Number(m.points_gain || 0)}
                              min={0}
                              max={maxAllowed}
                              onChange={(v) => handleChange(m.id, v)}
                              style={{ width: 96, flexShrink: 0 }}
                              prefix={<span style={{ fontSize: 11, color: "#94a3b8" }}>pts</span>}
                            />
                          </div>
                        );
                      })}
                    </div>
                    <Button
                      type="primary"
                      block
                      size="large"
                      loading={loading}
                      disabled={loading || isOverLimit}
                      onClick={handleUpdate}
                      style={{ marginTop: 14, borderRadius: 8, fontWeight: 600 }}
                    >
                      {loading ? "Updating..." : "Update All Scores"}
                    </Button>
                  </>
                ) : (
                  <div
                    style={{
                      textAlign: "center",
                      padding: "28px 16px",
                      borderRadius: 10,
                      background: "#f8fafc",
                      border: "1px dashed #cbd5e1",
                      color: "#64748b",
                      fontSize: 13,
                    }}
                  >
                    No members have joined this project yet.
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    );
  };

  const stripHtmlText = (val) => {
    if (val === null || val === undefined) return "";
    return String(val).replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
  };

  const getLocalFieldValue = (row, field) => {
    if (!row) return "";
    if (field === "teams") {
      return (row.project_team_members || [])
        .map((m) => m.user?.name)
        .filter(Boolean)
        .join(", ");
    }
    if (field === "final_Price") {
      if (row.budget_total === null || row.budget_total === undefined || row.budget_total === "") {
        return null;
      }
      return Number(row.budget_total) - Number(row.deduction_amount ?? 0);
    }
    if (field === "mask_client_name") {
      const raw = stripHtmlText(row.client_name_for_admin || "");
      return raw ? `bid#${raw.slice(0, 3).toLowerCase()}${raw.slice(-3).toLowerCase()} ${raw}` : "";
    }
    if (field.includes(".")) {
      return field.split(".").reduce((acc, part) => (acc ? acc[part] : undefined), row);
    }
    return row[field];
  };

  const evaluateConditionLocally = (rawVal, condition) => {
    if (!condition || !condition.filterType) return true;
    const filterType = condition.filterType;
    const type = condition.type || "contains";

    if (filterType === "set") {
      const values = condition.values || [];
      if (values.length === 0) return true;
      return values.includes(String(rawVal ?? ""));
    }

    if (filterType === "number") {
      const isBlank = rawVal === null || rawVal === undefined || rawVal === "";
      if (type === "blank") return isBlank;
      if (type === "notBlank") return !isBlank;
      if (isBlank) return false;
      const num = Number(rawVal);
      const target = Number(condition.filter);
      const targetTo = Number(condition.filterTo);
      switch (type) {
        case "equals": return num === target;
        case "notEqual": return num !== target;
        case "greaterThan": return num > target;
        case "greaterThanOrEqual": return num >= target;
        case "lessThan": return num < target;
        case "lessThanOrEqual": return num <= target;
        case "inRange": return num >= target && num <= targetTo;
        default: return true;
      }
    }

    // text / date fallback
    const strVal = stripHtmlText(rawVal).toLowerCase();
    if (type === "blank") return strVal === "";
    if (type === "notBlank") return strVal !== "";
    const needle = String(condition.filter ?? condition.dateFrom ?? "").toLowerCase().trim();
    if (!needle) return true;
    switch (type) {
      case "equals": return strVal === needle;
      case "notEqual": return strVal !== needle;
      case "startsWith": return strVal.startsWith(needle);
      case "endsWith": return strVal.endsWith(needle);
      case "notContains": return !strVal.includes(needle);
      case "contains":
      default: return strVal.includes(needle);
    }
  };

  const evaluateFilterLocally = (row, field, filter) => {
    if (!filter) return true;
    if (filter.filterType === "multi" && Array.isArray(filter.filterModels)) {
      return filter.filterModels.every((sub) => !sub || evaluateFilterLocally(row, field, sub));
    }
    const rawVal = getLocalFieldValue(row, field);
    if (filter.operator) {
      const c1 = filter.condition1 ? evaluateConditionLocally(rawVal, filter.condition1) : true;
      const c2 = filter.condition2 ? evaluateConditionLocally(rawVal, filter.condition2) : true;
      return String(filter.operator).toLowerCase() === "or" ? (c1 || c2) : (c1 && c2);
    }
    return evaluateConditionLocally(rawVal, filter);
  };

  const matchesLocalFilters = (row, quickFilter, filterModel) => {
    const q = (quickFilter || "").trim().toLowerCase();
    if (q) {
      const searchable = [
        row.project_title,
        row.project_address,
        row.client_name_for_admin,
        row.project_admin_notes,
        row.project_notes_estimator,
        row.project_status,
        row.project_source,
        row.budget_total,
        row.deduction_amount,
        row.client?.name,
        row.client?.notes,
        (row.project_team_members || []).map((m) => m.user?.name).join(" "),
      ]
        .map(stripHtmlText)
        .join(" ")
        .toLowerCase();
      if (!searchable.includes(q)) return false;
    }

    if (filterModel && Object.keys(filterModel).length > 0) {
      for (const [field, filter] of Object.entries(filterModel)) {
        if (!evaluateFilterLocally(row, field, filter)) {
          return false;
        }
      }
    }
    return true;
  };

  const onFilterTextBoxChanged = useCallback(
    debounce(() => {
      if (gridRef.current?.api) {
        if (isSSRM) {
          forceDbSearchRef.current = false;
          gridRef.current.api.refreshServerSide({ purge: true });
        } else {
          gridRef.current.api.setGridOption(
            "quickFilterText",
            document.getElementById("filter-text-box")?.value
          );
        }
      }
    }, 300),
    [isSSRM]
  );

  const handleForceDbSearch = useCallback(() => {
    if (!isSSRM || !gridRef.current?.api) return;
    forceDbSearchRef.current = true;
    gridRef.current.api.refreshServerSide({ purge: true });
  }, [isSSRM]);

  const isSelf = url.includes("/project/self");

  const onGridReady = useCallback((params) => {
    gridRef.current = params;

    gridOptionsConfig.onGridReady(params);

    if (isSSRM) {
      const datasource = {
        getRows: async (reqParams) => {
          try {
            const quickFilter = (document.getElementById("filter-text-box")?.value || "").trim();
            const filterModel = reqParams.api.getFilterModel() || {};
            const hasFilter = quickFilter.length > 0 || Object.keys(filterModel).length > 0;
            const startRow = reqParams.request.startRow ?? 0;
            const endRow = reqParams.request.endRow ?? 20;

            // Step 1: When filtering, check already-loaded rows in the grid first
            if (hasFilter && !forceDbSearchRef.current && loadedRowsCacheRef.current.size > 0) {
              const cachedRows = Array.from(loadedRowsCacheRef.current.values());
              const localMatches = cachedRows.filter((row) =>
                matchesLocalFilters(row, quickFilter, filterModel)
              );

              if (localMatches.length > 0) {
                setDeliverFilterMeta({ source: "local", count: localMatches.length });
                reqParams.success({
                  rowData: localMatches.slice(startRow, endRow),
                  rowCount: localMatches.length,
                });
                return;
              }
            }

            // Step 2: Not found in loaded rows (or unfiltered / forced DB search) -> query database
            NProgress.start();
            const { data } = await axios.post(route("project.status.data", { status: inertiaProps.status || 'All' }), {
              ...reqParams.request,
              filterModel: filterModel,
              isSelf: isSelf,
              quickFilter: quickFilter
            });

            // Cache loaded rows so future searches check them first
            if (Array.isArray(data.rows)) {
              data.rows.forEach((row) => {
                if (row?.id !== undefined) {
                  loadedRowsCacheRef.current.set(row.id, row);
                }
              });
            }

            if (hasFilter) {
              setDeliverFilterMeta({ source: "db", count: data.totalCount ?? 0 });
            } else {
              forceDbSearchRef.current = false;
              setDeliverFilterMeta(null);
            }

            reqParams.success({
              rowData: data.rows,
              rowCount: data.totalCount,
            });
          } catch (e) {
            console.error("SSRM error", e);
            reqParams.fail();
          } finally {
            NProgress.done();
          }
        },
      };

      params.api.setGridOption("serverSideDatasource", datasource);
      params.api.addEventListener("filterChanged", () => {
        forceDbSearchRef.current = false;
      });
    }
  }, [inertiaProps.status, isSelf, isSSRM]);




  const handleSelectionChanged = useCallback((event) => {
    if (!isSuperAdmin) return;
    const selectedRows = event.api.getSelectedRows() || [];
    const ids = selectedRows
      .map((row) => row?.id)
      .filter((id) => id !== undefined && id !== null);
    setSelectedIds(ids);
  }, [isSuperAdmin]);

  const handleClearSelection = useCallback(() => {
    gridRef.current?.api?.deselectAll();
    setSelectedIds([]);
  }, []);

  const handleBulkStatusSubmit = async () => {
    if (!isSuperAdmin || selectedIds.length === 0 || !bulkStatus) return;

    try {
      NProgress.start();
      setBulkUpdating(true);

      const { data } = await axios.put(route("project.bulkUpdateStatus"), {
        project_ids: selectedIds,
        project_status: bulkStatus,
      });

      api.success({
        message: "Status Updated",
        description:
          data?.message ||
          `${selectedIds.length} project(s) converted to ${bulkStatus}.`,
        placement: "topRight",
      });

      const currentStatus = inertiaProps.status;
      const idSet = new Set(selectedIds);

      gridRef.current?.api?.deselectAll();
      setSelectedIds([]);

      if (isSSRM) {
        loadedRowsCacheRef.current.clear();
        gridRef.current?.api?.refreshServerSide({ purge: true });
        router.reload({ only: ["projectCounts", "selfProjectCounts"] });
      } else {
        setRowData((prev) => {
          if (
            currentStatus &&
            currentStatus !== "All" &&
            currentStatus !== "Recent" &&
            currentStatus !== bulkStatus
          ) {
            return prev.filter((p) => !idSet.has(p.id));
          }
          return prev.map((p) =>
            idSet.has(p.id) ? { ...p, project_status: bulkStatus } : p
          );
        });
        router.reload({
          only: ["projects", "projectCounts", "selfProjectCounts"],
        });
      }
    } catch (error) {
      api.error({
        message: "Error",
        description:
          error.response?.data?.message ||
          "Failed to update selected project statuses.",
        placement: "topRight",
      });
    } finally {
      NProgress.done();
      setBulkUpdating(false);
    }
  };

  const rowSelectionConfig = useMemo(() => {
    if (!isSuperAdmin) return "single";
    return {
      mode: "multiRow",
      checkboxes: true,
      headerCheckbox: !isSSRM,
      enableClickSelection: false,
    };
  }, [isSuperAdmin, isSSRM]);

  return (
    <>
      <style>{`
        .project-editable-cell {
          width: 100%;
          height: 100%;
          display: flex;
          align-items: center;
          min-width: 0;
        }
        .project-editable-cell-content {
          display: block;
          width: 100%;
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        }
        .project-cell-edit-btn {
          position: absolute;
          top: 1px;
          left: 1px;
          z-index: 6;
          width: 16px;
          height: 16px;
          padding: 0;
          border: 1px solid #93c5fd;
          border-radius: 3px;
          background: rgba(239, 246, 255, 0.96);
          color: #1d4ed8;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
          opacity: 0;
          pointer-events: none;
          transform: scale(0.88);
          transition: opacity 0.12s ease, transform 0.12s ease, background-color 0.12s ease;
          box-shadow: 0 1px 2px rgba(15, 23, 42, 0.14);
        }
        .ag-cell:hover .project-cell-edit-btn {
          opacity: 1;
          pointer-events: auto;
          transform: scale(1);
        }
        .project-cell-edit-btn:hover {
          background: #2563eb;
          border-color: #2563eb;
          color: #ffffff;
        }
        .ag-rich-html-preview p {
          margin: 0 0 8px 0;
        }
        .ag-rich-html-preview p:last-child {
          margin-bottom: 0;
        }
        .ag-rich-html-preview ul,
        .ag-rich-html-preview ol {
          margin: 4px 0 8px 18px;
          padding: 0;
        }
        .ag-rich-html-preview a {
          color: #2563eb;
          text-decoration: underline;
        }
        .ag-cell[col-id="project_points"] .ag-group-expanded,
        .ag-cell[col-id="project_points"] .ag-group-contracted {
          margin-right: 10px !important;
        }
        .project-master-detail-panel,
        .project-master-detail-panel * {
          white-space: normal;
          word-break: break-word;
          overflow-wrap: anywhere;
        }
        .ag-row.ag-row-hover:not(.project-row-active),
        .ag-row.ag-row-hover:not(.project-row-active) .ag-cell {
          background-color: #f1f5f9 !important;
        }
        .ag-row.project-row-active,
        .ag-row.project-row-active .ag-cell {
          background-color: #dbeafe !important;
        }
        .ag-row.project-row-active {
          box-shadow: inset 0 1px 0 #93c5fd, inset 0 -1px 0 #93c5fd;
        }
        .ag-row.project-row-active.ag-row-hover,
        .ag-row.project-row-active.ag-row-hover .ag-cell {
          background-color: #bfdbfe !important;
        }
      `}</style>
      <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-1 mt-1">
        <div className="d-flex flex-wrap align-items-center gap-2">
          <Input
            style={{ maxWidth: "300px" }}
            size="medium"
            id="filter-text-box"
            placeholder="Quick Filter..."
            onInput={onFilterTextBoxChanged}
          />
          {isSSRM && deliverFilterMeta && (
            <div className="d-flex align-items-center gap-2" style={{ fontSize: "0.82rem" }}>
              <span
                className="px-2 py-1 rounded"
                style={{
                  backgroundColor: deliverFilterMeta.source === "local" ? "#ecfdf5" : "#eff6ff",
                  color: deliverFilterMeta.source === "local" ? "#047857" : "#1d4ed8",
                  border: `1px solid ${deliverFilterMeta.source === "local" ? "#a7f3d0" : "#bfdbfe"}`,
                }}
              >
                {deliverFilterMeta.source === "local"
                  ? `Filtered in loaded grid (${deliverFilterMeta.count})`
                  : `Database results (${deliverFilterMeta.count})`}
              </span>
              {deliverFilterMeta.source === "local" && (
                <Button size="small" type="link" onClick={handleForceDbSearch} style={{ padding: 0 }}>
                  Search full DB
                </Button>
              )}
            </div>
          )}
        </div>

        {isSuperAdmin && selectedIds.length > 0 && (
          <div
            className="d-flex flex-wrap align-items-center gap-2 px-3 py-1 rounded"
            style={{
              backgroundColor: "#eef2ff",
              border: "1px solid #c7d2fe",
            }}
          >
            <span
              className="fw-semibold"
              style={{ color: "#3730a3", fontSize: "0.85rem" }}
            >
              {selectedIds.length} {selectedIds.length === 1 ? "project" : "projects"} selected — Convert status to:
            </span>
            <Select
              size="middle"
              value={bulkStatus}
              onChange={(val) => setBulkStatus(val)}
              options={PROJECT_STATUS_OPTIONS}
              style={{ minWidth: "200px" }}
              placeholder="Select Status"
            />
            <Button
              type="primary"
              size="middle"
              loading={bulkUpdating}
              onClick={handleBulkStatusSubmit}
            >
              Submit
            </Button>
            <Button
              size="middle"
              disabled={bulkUpdating}
              onClick={handleClearSelection}
            >
              Clear
            </Button>
          </div>
        )}
      </div>
      <AgGridReact
        ref={gridRef}
        {...gridOptions}
        getRowId={(params) => String(params.data.id)}
        columnDefs={enhancedColDefs}
        defaultColDef={{
          ...defaultColDef,
          flex: undefined,
          filter: isSSRM ? "agTextColumnFilter" : defaultColDef.filter,
        }}
        theme={gridTheme}
        rowModelType={isSSRM ? "serverSide" : undefined}
        rowData={isSSRM ? undefined : projects}
        pagination={isSSRM}
        paginationPageSize={20}
        cacheBlockSize={20}
        sideBar={sideBarConfig}
        onGridReady={onGridReady}
        onRowClicked={handleRowClicked}
        getRowClass={getRowClass}
        onSelectionChanged={handleSelectionChanged}
        onColumnMoved={gridOptionsConfig.onColumnMoved}
        onColumnPinned={gridOptionsConfig.onColumnPinned}
        onColumnVisible={gridOptionsConfig.onColumnVisible}
        onColumnResized={gridOptionsConfig.onColumnResized}
        onSortChanged={gridOptionsConfig.onSortChanged}
        maintainColumnOrder={true}
        detailCellRenderer={DetailCellRenderer}
        rowSelection={rowSelectionConfig}
      />

      <ProjectAiAgentsModal
        project={aiModalProject}
        open={Boolean(aiModalProject)}
        onClose={() => setAiModalProject(null)}
      />
    </>
  );
};
export default React.memo(ProjectsTable);
