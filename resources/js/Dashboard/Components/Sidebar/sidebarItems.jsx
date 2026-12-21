import {
  Link,
  ProjectOutlined,
  CheckCircleOutlined,
  UsergroupAddOutlined,
  CiOutlined,
  BranchesOutlined,
  BankOutlined,
  BulbOutlined,
  GatewayOutlined,
  FileDoneOutlined,
  SettingOutlined,
  SafetyOutlined,
  FileTextOutlined,
  FieldTimeOutlined,
  CreditCardOutlined,
  ScheduleOutlined,
  FolderOpenOutlined,
  CloudUploadOutlined,
  ThunderboltOutlined,
  RobotOutlined,
  UploadOutlined,
} from "@shared/ui";
import { LineChartOutlined, TeamOutlined } from "@ant-design/icons";


// 🔑 helper function to check permission
const hasPermission = (userpermission, permName) =>
  userpermission?.some((p) => p.name === permName);

export const getSidebarItems = ({
  route,
  user,
  permissions,
  userpermission,
  unreadCounts = { project: 0, global: 0 },
  collapsed = false
}) => {
  const can = (perm) => hasPermission(userpermission, perm);

  return [
    ...(can("View Projects")
      ? [
        {
          key: "project",
          label: "Project Management",
          icon: <ProjectOutlined style={{ fontSize: "20px" }} />,
          children: [
            ...(can("View All Projects")
              ? [
                {
                  key: "all-projects",
                  label: (
                    <Link href={route("project.index")}>All Projects</Link>
                  ),
                  icon: <CheckCircleOutlined />,
                },
              ]
              : []),

            ...(can("View Pending Projects")
              ? [
                {
                  key: "pending",
                  label: (
                    <Link
                      href={route("project.status", { status: "Pending" })}
                    >
                      Project Pending
                    </Link>
                  ),
                  icon: <CheckCircleOutlined />,
                },
              ]
              : []),
            ...(can("View Takeoff On Progress Projects")
              ? [
                {
                  key: "takeoff-in-progress",
                  label: (
                    <Link
                      href={route("project.status", {
                        status: "Takeoff On Progress",
                      })}
                    >
                      Takeoff In Progress
                    </Link>
                  ),
                  icon: <CheckCircleOutlined />,
                },
              ]
              : []),
            ...(can("View Pricing On Progress Projects")
              ? [
                {
                  key: "pricing-in-progress",
                  label: (
                    <Link
                      href={route("project.status", {
                        status: "Pricing On Progress",
                      })}
                    >
                      Pricing In Progress
                    </Link>
                  ),
                  icon: <CheckCircleOutlined />,
                },
              ]
              : []),
            ...(can("View Completed Projects")
              ? [
                {
                  key: "completed",
                  label: (
                    <Link
                      href={route("project.status", {
                        status: "Completed",
                      })}
                    >
                      Project Completed
                    </Link>
                  ),
                  icon: <CheckCircleOutlined />,
                },
              ]
              : []),
            ...(can("View Revision Projects")
              ? [
                {
                  key: "revision",
                  label: (
                    <Link
                      href={route("project.status", { status: "Revision" })}
                    >
                      Project Revision
                    </Link>
                  ),
                  icon: <CheckCircleOutlined />,
                },
              ]
              : []),
            ...(can("View Hold Projects")
              ? [
                {
                  key: "hold",
                  label: (
                    <Link
                      href={route("project.status", { status: "Hold" })}
                    >
                      Project Hold
                    </Link>
                  ),
                  icon: <CheckCircleOutlined />,
                },
              ]
              : []),
            ...(can("View Deliver Projects")
              ? [
                {
                  key: "deliver",
                  label: (
                    <Link
                      href={route("project.status", { status: "Deliver" })}
                    >
                      Project Deliver
                    </Link>
                  ),
                  icon: <CheckCircleOutlined />,
                },
              ]
              : []),
            ...(can("View Cancelled Projects")
              ? [
                {
                  key: "cancelled",
                  label: (
                    <Link
                      href={route("project.status", {
                        status: "Cancelled",
                      })}
                    >
                      Project Cancelled
                    </Link>
                  ),
                  icon: <CheckCircleOutlined />,
                },
              ]
              : []),
          ],
        },
      ]
      : []),

    ...(can("View User")
      ? [
        {
          key: "user",
          label: <Link href={route("user.index")}>User & Estimator</Link>,
          icon: <UsergroupAddOutlined style={{ fontSize: "20px" }} />,
        },
      ]
      : []),

    // Client
    ...(can("View Client")
      ? [
        {
          key: "client",
          label: <Link href={route("client.index")}>Client Management</Link>,
          icon: <CiOutlined style={{ fontSize: "20px" }} />,
        },
      ]
      : []),

    // Branch
    ...(can("View Branches")
      ? [
        {
          key: "branch",
          label: <Link href={route("branch.index")}>Branch Management</Link>,
          icon: <BranchesOutlined style={{ fontSize: "20px" }} />,
        },
      ]
      : []),

    // Department
    ...(can("View Department")
      ? [
        {
          key: "department",
          label: (
            <Link href={route("department.index")}>
              Department Management
            </Link>
          ),
          icon: <BankOutlined style={{ fontSize: "20px" }} />,
        },
      ]
      : []),

    // Designation
    ...(can("View Designation")
      ? [
        {
          key: "designation",
          label: (
            <Link href={route("designation.index")}>
              Designation Management
            </Link>
          ),
          icon: <BulbOutlined style={{ fontSize: "20px" }} />,
        },
      ]
      : []),

    // Role
    ...(can("View Role")
      ? [
        {
          key: "role",
          label: <Link href={route("role.index")}>Role & Permission</Link>,
          icon: <GatewayOutlined style={{ fontSize: "20px" }} />,
        },
      ]
      : []),

    // Standalone AI Assistant & Multi-Agent Pipeline
    ...(can("V/U Config")
      ? [
        {
          key: "ai-assistant",
          label: <Link href={route("ai-assistant.index")}>AI Assistant</Link>,
          icon: <RobotOutlined style={{ fontSize: "20px", color: "#6366f1" }} />,
        },
        {
          key: "ai-agents-dashboard",
          label: <Link href={route("ai-agents.dashboard")}>AI Agent Pipeline</Link>,
          icon: <ThunderboltOutlined style={{ fontSize: "20px", color: "#7c3aed" }} />,
        },]
      : []),
    ...(can("V/U Config")
      ? [
        {
          key: "settings-group",
          label: "Settings",
          icon: <SettingOutlined style={{ fontSize: "20px" }} />,
          children: [
            {
              key: "ai-models-settings",
              label: <Link href={route("settings.ai-models.index")}>AI Models</Link>,
              icon: <RobotOutlined />,
            },
            {
              key: "tracker-release-settings",
              label: <Link href={route("settings.tracker-release.index")}>Tracker App Release</Link>,
              icon: <UploadOutlined />,
            },
            {
              key: "ai-agent-release-settings",
              label: <Link href={route("settings.ai-agent-release.index")}>AI Agent App Release</Link>,
              icon: <RobotOutlined />,
            },
            {
              key: "pusher-settings",
              label: <Link href={route("settings.pusher.index")}>Pusher Real-time</Link>,
              icon: <ThunderboltOutlined />,
            },
            {
              key: "google-drive-settings",
              label: <Link href={route("settings.google-drive.index")}>Google Drive</Link>,
              icon: <CloudUploadOutlined />,
            },
          ],
        },

      ]
      : []),


    {
      key: "privacy-policy",
      label: (
        <Link href={route("privacy.policy")}>Privacy Policy</Link>
      ),
      icon: <SafetyOutlined style={{ fontSize: "20px" }} />,

    },
    {
      key: "terms-conditions",
      label: (
        <Link href={route("terms.conditions")}>Terms & Conditions</Link>
      ),
      icon: <FileTextOutlined style={{ fontSize: "20px" }} />,
    },
    ...(can("View Shift") || can("View User Shift Schedule") || can("View User Allowed IP") || can("View User Attendance")
      ? [
        {
          key: "work-schedule",
          label: "Work Schedule",
          icon: <FieldTimeOutlined style={{ fontSize: "20px" }} />,
          children: [
            ...(can("View Shift")
              ? [
                {
                  key: "shifts",
                  label: <Link href={route("shifts.index")}>Shifts</Link>,
                  icon: <CheckCircleOutlined />,
                },
              ]
              : []),
            ...(can("View User Shift Schedule")
              ? [
                {
                  key: "users-schedules",
                  label: (
                    <Link href={route("users-schedules.index")}>Users Schedules</Link>
                  ),
                  icon: <CheckCircleOutlined />,
                },
              ]
              : []),
            ...(can("View User Attendance")
              ? [
                {
                  key: "users-attendance",
                  label: (
                    <Link href={route("users-attendance.index")}>Users Attendance</Link>
                  ),
                  icon: <CheckCircleOutlined />,
                },
              ]
              : []),
          ],
        },
      ]
      : []),
    ...(can("View Leave Request") || can("View Leave Balance") || can("View Leave Type") || can("View Leave Policy") || can("View Holiday")
      ? [
        {
          key: "leave-management",
          label: "Leave Management",
          icon: <ScheduleOutlined style={{ fontSize: "20px" }} />,
          children: [
            ...(can("View Leave Request")
              ? [
                {
                  key: "leave-requests",
                  label: (
                    <Link href={route("leave-requests.index")}>Leave Requests</Link>
                  ),
                  icon: <CheckCircleOutlined />,
                },
              ]
              : []),
            ...(can("View Leave Balance")
              ? [
                {
                  key: "leave-balances",
                  label: (
                    <Link href={route("leave-balances.index")}>Leave Balances</Link>
                  ),
                  icon: <CheckCircleOutlined />,
                },
              ]
              : []),
            ...(can("View Leave Type")
              ? [
                {
                  key: "leave-types",
                  label: (
                    <Link href={route("leave-types.index")}>Leave Types</Link>
                  ),
                  icon: <CheckCircleOutlined />,
                },
              ]
              : []),
            ...(can("View Holiday")
              ? [
                {
                  key: "holidays",
                  label: (
                    <Link href={route("holidays.index")}>Holidays</Link>
                  ),
                  icon: <CheckCircleOutlined />,
                },
              ]
              : []),
          ],
        },
      ]
      : []),
    ...(can("View Salary Setup") ||
      can("View Salary Sheets") ||
      can("View Tax Management") ||
      can("View Salary Packages") ||
      can("View Penalty Management") ||
      can("View Final Sheet")
      ? [
        {
          key: "payroll-management",
          label: "Payroll Management",
          icon: <CreditCardOutlined style={{ fontSize: "20px" }} />,
          children: [

            ...(can("View Salary Setup")
              ? [
                {
                  key: "salary-setup",
                  label: (
                    <Link href={route("salary-setup.index")}>
                      Salary Setup
                    </Link>
                  ),
                  icon: <CheckCircleOutlined />,
                },
              ]
              : []),

            ...(can("View Salary Sheets")
              ? [
                {
                  key: "salary-sheets",
                  label: (
                    <Link href={route("salary-sheets.index")}>
                      Salary Sheets
                    </Link>
                  ),
                  icon: <CheckCircleOutlined />,
                },
              ]
              : []),
            ...(can("View Final Sheet")
              ? [
                {
                  key: "final-sheet",
                  label: (
                    <Link href={route("payroll.final-sheets.index")}>
                      Final Sheet
                    </Link>
                  ),
                  icon: <CheckCircleOutlined />,
                },
              ]
              : []),
            ...(can("View Tax Management")
              ? [
                {
                  key: "tax-management",
                  label: (
                    <Link href={route("tax-management.index")}>
                      Tax Management
                    </Link>
                  ),
                  icon: <CheckCircleOutlined />,
                },
              ]
              : []),

            ...(can("View Salary Packages")
              ? [
                {
                  key: "salary-packages",
                  label: (
                    <Link href={route("salary-packages.index")}>
                      Salary Packages
                    </Link>
                  ),
                  icon: <CheckCircleOutlined />,
                },
              ]
              : []),
            ...(can("View Penalty Management")
              ? [
                {
                  key: "penalty-management",
                  label: (
                    <Link href={route("penalty-management.index")}>
                      Penalty Management
                    </Link>
                  ),
                  icon: <CheckCircleOutlined />,
                },
              ]
              : []),
          ],
        },
      ]
      : []),
    // Standalone My Activity (own activity & screenshots only)
    {
      key: "my-activity",
      label: <Link href={route("my-activity")}>My Activity</Link>,
      icon: <LineChartOutlined style={{ fontSize: "20px" }} />,
    },
    // Standalone User Activity (permission-gated: View Tracking)
    ...(can("View Tracking")
      ? [
        {
          key: "user-activity",
          label: <Link href={route("user.activity")}>User Activity</Link>,
          icon: <TeamOutlined style={{ fontSize: "20px" }} />,
        },
      ]
      : []),
    // storage manager
    ...(can("View Files Manager")
      ? [
        {
          key: "storage-manager",
          label: (
            <Link href={route("storage-manager.index")}>
              Storage Manager
            </Link>
          ),
          icon: <FolderOpenOutlined style={{ fontSize: "20px" }} />,
        },
      ]
      : []),
  ];
};
