import { useState, useEffect, useRef, useMemo, useCallback, lazy, Suspense } from "react";
import RichCellPreviewEditor from "../Project/RichCellPreviewEditor";
import {
  AgGridReact,
  gridTheme,
  defaultColDef,
  sideBarConfig,
  gridOptionsConfig,
} from "@agConfig/AgGridConfig";
import {
  router, // InertiaJS
  useRoute, // ziggy routing
  Tooltip,
  Popconfirm,
  EditOutlined,
  EyeOutlined,
  DeleteOutlined,
  FolderOpenOutlined,
} from "@shared/ui";

const UsersTable = ({ users, showDrawer }) => {
  const route = useRoute();
  const [rowData, setRowData] = useState([]);
  const [colDefs, setColDefs] = useState([
    {
      headerName: "User Status",
      headerTooltip: "Employee Status",
      field: "status",
      pinned: "left",
      width: 120,
      editable: false,
      cellRenderer: (params) => {
        const status = params.data.status;
        const statusClasses = {
          active: "active-status-progress",
          inactive: "active-status-revision",
          suspended: "active-status-hold",
          terminated: "active-status-cancelled",
          retired: "active-status-completed",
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
      headerName: "User Name",
      headerTooltip: "Employee Name",
      field: "name",
      editable: false,
      cellRenderer: (params) => {
        return params.data?.name ? params.data.name : "N/A";
      },
    },
    {
      headerName: "Password",
      headerTooltip: "Edit Password",
      field: "password",
      editable: false,
      filter: false,
      cellRenderer: () => {
        return "🔐🔐🔐🔐";
      },
    },
    {
      headerName: "Assign Role",
      headerTooltip: "User's Role",
      field: "role_id",
      editable: false,
      cellRenderer: (params) => {
        return params.data.role?.name ? params.data.role.name : "N/A";
      },
    },
    {
      headerName: "Email",
      headerTooltip: "Employee Email",
      field: "email",
      editable: false,
      cellRenderer: (params) => {
        return params.data?.email ? params.data.email : "N/A";
      },
    },
    {
      headerName: "Phone",
      headerTooltip: "Employee Mobile Phone",
      field: "phone",
      editable: false,
      cellRenderer: (params) => {
        return params.data?.phone ? params.data.phone : "N/A";
      },
    },
    {
      headerName: "Branch",
      headerTooltip: "Employee Branch Name",
      field: "branch_id",
      editable: false,
      cellRenderer: (params) => {
        return params.data.branch?.name ? params.data.branch.name : "N/A";
      },
    },
    {
      headerName: "Department",
      headerTooltip: "Employee Department Name",
      field: "department_id",
      editable: false,
      cellRenderer: (params) => {
        return params.data.department?.name
          ? params.data.department.name
          : "N/A";
      },
    },
    {
      headerName: "Designation",
      headerTooltip: "Employee Designation",
      field: "designation_id",
      editable: false,
      cellRenderer: (params) => {
        return params.data.designation?.name
          ? params.data.designation.name
          : "N/A";
      },
    },
    {
      headerName: "Country",
      headerTooltip: "Employee Country",
      field: "country",
      editable: false,
      cellRenderer: (params) => {
        return params.data?.country ? params.data.country : "N/A";
      },
    },
    {
      headerName: "State",
      headerTooltip: "Employee State",
      field: "state",
      editable: false,
      cellRenderer: (params) => {
        return params.data?.state ? params.data.state : "N/A";
      },
    },
    {
      headerName: "City",
      headerTooltip: "Employee City",
      field: "city",
      editable: false,
      cellRenderer: (params) => {
        return params.data?.city ? params.data.city : "N/A";
      },
    },
    {
      headerName: "Postal/Zip Code",
      headerTooltip: "Employee Postal Or Zip Code",
      field: "postal_or_zip_code",
      editable: false,
      cellRenderer: (params) => {
        return params.data?.postal_or_zip_code
          ? params.data.postal_or_zip_code
          : "N/A";
      },
    },
    {
      headerName: "Current Address",
      headerTooltip: "Employee Current Address",
      field: "current_address",
      editable: false,
      cellRenderer: (params) => {
        return params.data?.current_address
          ? params.data.current_address
          : "N/A";
      },
    },
    {
      headerName: "Permanent Address",
      headerTooltip: "Employee Permanent Address",
      field: "permanent_address",
      editable: false,
      cellRenderer: (params) => {
        return params.data?.permanent_address
          ? params.data.permanent_address
          : "N/A";
      },
    },
    {
      headerName: "DOB",
      headerTooltip: "Employee Date Of Birth",
      field: "dob",
      editable: false,
      cellRenderer: (params) => {
        return params.data?.dob ? params.data.dob : "N/A";
      },
    },
    {
      headerName: "Joining Date",
      headerTooltip: "Employee Joining Date",
      field: "joining_date",
      editable: false,
      cellRenderer: (params) => {
        return params.data?.joining_date ? params.data.joining_date : "N/A";
      },
    },
    {
      headerName: "Hiring Date",
      headerTooltip: "Employee Hiring Date",
      field: "hiring_date",
      editable: false,
      cellRenderer: (params) => {
        return params.data?.hiring_date ? params.data.hiring_date : "N/A";
      },
    },
    {
      headerName: "Leaving Date",
      headerTooltip: "Employee Leaving Date",
      field: "leaving_date",
      editable: false,
      cellRenderer: (params) => {
        return params.data?.leaving_date ? params.data.leaving_date : "N/A";
      },
    },
    {
      headerName: "Reference Name",
      headerTooltip: "reference Name",
      field: "reference_name",
      editable: false,
      cellRenderer: (params) => {
        return params.data?.reference_name ? params.data.reference_name : "N/A";
      },
    },
    {
      headerName: "Reference Phone",
      headerTooltip: "Reference Phone",
      field: "reference__phone",
      editable: false,
      cellRenderer: (params) => {
        return params.data?.reference__phone
          ? params.data.reference__phone
          : "N/A";
      },
    },
    {
      headerName: "Allow Direct Chat",
      headerTooltip: "Allow Direct Chat",
      field: "allow_direct_chat",
      editable: false,
      cellRenderer: (params) => {
        const val = params.data?.allow_direct_chat;
        if (val == 1) {
          return <span className="badge bg-success p-1">True</span>;
        } else {
          return <span className="badge bg-danger p-1">False</span>;
        }
      },
    },

    {
      field: "notes",
      editable: true,
      cellEditorPopup: true,
      cellRenderer: (params) => {
        const div = document.createElement("div");
        div.innerHTML = params.value || "<i>No Notes</i>";
        const text = div.textContent || div.innerText || "";
        return text.length > 100 ? text.substring(0, 100) + "..." : text;
      },
    },
    {
      field: "notes_private",
      editable: true,
      cellEditorPopup: true,
      cellRenderer: (params) => {
        const div = document.createElement("div");
        div.innerHTML = params.value || "<i>No Notes</i>";
        const text = div.textContent || div.innerText || "";
        return text.length > 100 ? text.substring(0, 100) + "..." : text;
      },
    },
    {
      headerName: "File | View | Edit | Delete",
      field: "actions",
      filter: false,
      editable: false,
      sortable: false,
      pinned: "right",
      cellRenderer: (params) => (
        <>
          <div className="">
            <Tooltip
              title={`View, Add, Edit, Del File.`}
              color="green"
              placement="leftTop"
            >
              <button
                className="btn btn-primary btn-sm me-1"
                onClick={() => showDrawer("media", params.data)}
              >
                <FolderOpenOutlined />
              </button>
            </Tooltip>
            <Tooltip
              title={`View User With Full Record`}
              color="green"
              placement="leftTop"
            >
              <button
                className="btn btn-success btn-sm me-1"
                onClick={() => showDrawer("view", params.data)}
              >
                <EyeOutlined />
              </button>
            </Tooltip>
            <Tooltip title={`Edit User`} color="orange" placement="leftTop">
              <button
                className="btn btn-warning btn-sm me-1"
                onClick={() => showDrawer("edit", params.data)}
              >
                <EditOutlined />
              </button>
            </Tooltip>
            <Tooltip title={`Delete User`} color="red" placement="leftTop">
              <Popconfirm
                title={`Are you sure you want to delete "${params.data.name}"?`}
                onConfirm={() => confirmDelUser(params.data.id)}
                okText="Yes"
                cancelText="No"
              >
                <DeleteOutlined
                  style={{ border: "1px dashed red" }}
                  className="btn btn-danger btn-sm"
                />
              </Popconfirm>
            </Tooltip>
          </div>
        </>
      ),
    },
  ]);

  useEffect(() => {
    setRowData(users);
  }, [users]);

  // Popconfirm User Delete
  const confirmDelUser = (id) =>
    new Promise((resolve) => {
      const url = route("user.destroy", id);
      router.delete(url, {
        preserveScroll: true,
        onSuccess: () => {
          resolve();
        },
        onError: () => {
          message.error("Failed to delete user");
        },
      });
    });

  const activeRowIdRef = useRef(null);

  const handleRowClicked = useCallback((event) => {
    const id = event?.data?.id;
    if (id === undefined || id === null) return;
    const nextId = String(id);
    if (activeRowIdRef.current === nextId) return;
    activeRowIdRef.current = nextId;
    document.querySelectorAll(".ag-row.user-row-active").forEach((el) => {
      el.classList.remove("user-row-active");
    });
    const escaped = typeof CSS !== "undefined" && CSS.escape ? CSS.escape(nextId) : nextId;
    document.querySelectorAll(`.ag-row[row-id="${escaped}"]`).forEach((el) => {
      el.classList.add("user-row-active");
    });
  }, []);

  const getRowClass = useCallback((params) => {
    const id = params?.data?.id;
    if (id === undefined || id === null) return "";
    return String(id) === activeRowIdRef.current ? "user-row-active" : "";
  }, []);

  const enhancedColDefs = useMemo(() => {
    return colDefs
      .filter((col) => col.field !== "allow_direct_chat")
      .map((col) => {
        if (col.field === "actions") return col;
        const origRenderer = col.cellRenderer;
        return {
          ...col,
          editable: true,
          cellEditor: RichCellPreviewEditor,
          cellEditorPopup: true,
          cellEditorPopupPosition: "over",
          cellRenderer: (params) => {
            const content = origRenderer ? origRenderer(params) : (params.value ?? "");
            return (
              <div className="user-editable-cell">
                <button
                  type="button"
                  className="user-cell-edit-btn"
                  title={`Edit ${col.headerName || col.field}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    showDrawer("EditUserColumn", {
                      ...params.data,
                      field: col.field,
                      value: params.value,
                      id: params.data?.id,
                    });
                  }}
                >
                  <EditOutlined style={{ fontSize: 10 }} />
                </button>
                <span className="user-editable-cell-content">{content}</span>
              </div>
            );
          },
        };
      });
  }, [colDefs, showDrawer]);

  return (
    <>
      <style>{`
        .user-editable-cell {
          width: 100%;
          height: 100%;
          display: flex;
          align-items: center;
          min-width: 0;
        }
        .user-editable-cell-content {
          display: block;
          width: 100%;
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        }
        .user-cell-edit-btn {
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
        .ag-cell:hover .user-cell-edit-btn {
          opacity: 1;
          pointer-events: auto;
          transform: scale(1);
        }
        .user-cell-edit-btn:hover {
          background: #2563eb;
          border-color: #2563eb;
          color: #ffffff;
        }
        .ag-row.ag-row-hover:not(.user-row-active),
        .ag-row.ag-row-hover:not(.user-row-active) .ag-cell {
          background-color: #f1f5f9 !important;
        }
        .ag-row.user-row-active,
        .ag-row.user-row-active .ag-cell {
          background-color: #dbeafe !important;
        }
        .ag-row.user-row-active {
          box-shadow: inset 0 1px 0 #93c5fd, inset 0 -1px 0 #93c5fd;
        }
        .ag-row.user-row-active.ag-row-hover,
        .ag-row.user-row-active.ag-row-hover .ag-cell {
          background-color: #bfdbfe !important;
        }
      `}</style>
      <AgGridReact
        rowData={rowData}
        getRowId={(params) => String(params.data.id)}
        columnDefs={enhancedColDefs}
        onRowClicked={handleRowClicked}
        getRowClass={getRowClass}
        defaultColDef={{
          ...defaultColDef,
          flex: undefined,
        }}
        theme={gridTheme}
        pagination={true}
        paginationAutoPageSize={true}
        sideBar={sideBarConfig}
        // State persistence
        onGridReady={gridOptionsConfig.onGridReady}
        onColumnMoved={gridOptionsConfig.onColumnMoved}
        onColumnPinned={gridOptionsConfig.onColumnPinned}
        onColumnVisible={gridOptionsConfig.onColumnVisible}
        onColumnResized={gridOptionsConfig.onColumnResized}
        onSortChanged={gridOptionsConfig.onSortChanged}
      />
    </>
  );
};
export default UsersTable;
