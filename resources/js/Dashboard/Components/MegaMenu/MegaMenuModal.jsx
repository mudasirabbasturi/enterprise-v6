import React, { useState, useEffect, useMemo, useRef } from "react";
import { Link, usePage } from "@inertiajs/react";
import { useRoute } from "@ziggy";
import {
  ProjectOutlined,
  CalendarOutlined,
  MoneyCollectOutlined,
  SettingOutlined,
  CloseOutlined,
  SearchOutlined,
  RightOutlined,
  LineChartOutlined,
  TeamOutlined,
  FileProtectOutlined,
  WalletOutlined,
  ScheduleOutlined,
  UsergroupAddOutlined,
  BranchesOutlined,
  BankOutlined,
  BulbOutlined,
  GatewayOutlined,
  FieldTimeOutlined,
  CreditCardOutlined,
  FolderOpenOutlined,
  PictureOutlined,
  SafetyOutlined,
  FileTextOutlined,
} from "@ant-design/icons";
import styles from "./MegaMenuModal.module.css";

const MegaMenuModal = ({ isOpen, onClose }) => {
  const [search, setSearch] = useState("");
  const inputRef = useRef(null);
  const route = useRoute();
  const { props } = usePage();
  const user = props?.auth?.user;
  const permissions = user?.role?.permissions || [];

  const can = (perm) => permissions.some((p) => p.name === perm);

  useEffect(() => {
    if (isOpen) {
      setTimeout(() => inputRef.current?.focus(), 50);
    } else {
      setSearch("");
    }
  }, [isOpen]);

  // Construct comprehensive permission-gated navigation tree for Mega Menu
  const categories = useMemo(() => {
    const list = [
      // 1. Team & User Activity (Top Nav)
      {
        id: "activity",
        title: "Team & User Activity",
        icon: <LineChartOutlined />,
        items: [
          ...(user?.id
            ? [
                {
                  label: "Activity Timeline (My Activity)",
                  href: route("my-activity", user.id),
                },
              ]
            : []),
          ...(can("View Tracking")
            ? [
                {
                  label: "User Tracking & Logs",
                  href: route("user.tracking"),
                },
                {
                  label: "Live / Last Screenshots",
                  href: route("user.last-screenshots"),
                },
              ]
            : []),
        ],
      },

      // 2. Project Center (Top Nav)
      {
        id: "project-center",
        title: "Project Center & Reports",
        icon: <ProjectOutlined />,
        items: [
          ...(can("View Project Chart")
            ? [
                {
                  label: "Project Performance Chart",
                  href: route("project.count.chart"),
                },
              ]
            : []),
          ...(can("View Report")
            ? [
                {
                  label: "Company Project Report",
                  href: route("project.report"),
                },
              ]
            : []),
          {
            label: "Active Assigned Projects (Takeoff On Progress)",
            href: route("project.self.status", {
              status: "Takeoff On Progress",
            }),
          },
        ],
      },

      // 3. My Workspace (Top Nav)
      {
        id: "my-workspace",
        title: "My Workspace",
        icon: <ScheduleOutlined />,
        items: [
          {
            label: "My Project Report",
            href: route("project.report", { email: user?.email }),
          },
          {
            label: "My Work Schedule",
            href: route("my-schedule.index"),
          },
          {
            label: "My Attendance History",
            href: route("my-attendance.index"),
          },
          {
            label: "My Leave Balance",
            href: route("my-leave-balances.index"),
          },
          {
            label: "Submit Leave Request",
            href: route("my-leave-requests.index"),
          },
          {
            label: "My Salary & Payroll",
            href: route("my-payroll.index"),
          },
        ],
      },

      // 4. Project Management (Sidebar)
      {
        id: "projects",
        title: "Project Management",
        icon: <ProjectOutlined />,
        items: [
          ...(can("View All Projects")
            ? [{ label: "All Projects", href: route("project.index") }]
            : []),
          ...(can("View Pending Projects")
            ? [{ label: "Project Pending", href: route("project.status", { status: "Pending" }) }]
            : []),
          ...(can("View Takeoff On Progress Projects")
            ? [{ label: "Takeoff In Progress", href: route("project.status", { status: "Takeoff On Progress" }) }]
            : []),
          ...(can("View Pricing On Progress Projects")
            ? [{ label: "Pricing In Progress", href: route("project.status", { status: "Pricing On Progress" }) }]
            : []),
          ...(can("View Completed Projects")
            ? [{ label: "Project Completed", href: route("project.status", { status: "Completed" }) }]
            : []),
          ...(can("View Revision Projects")
            ? [{ label: "Project Revision", href: route("project.status", { status: "Revision" }) }]
            : []),
          ...(can("View Hold Projects")
            ? [{ label: "Project Hold", href: route("project.status", { status: "Hold" }) }]
            : []),
          ...(can("View Deliver Projects")
            ? [{ label: "Project Deliver", href: route("project.status", { status: "Deliver" }) }]
            : []),
          ...(can("View Cancelled Projects")
            ? [{ label: "Project Cancelled", href: route("project.status", { status: "Cancelled" }) }]
            : []),
          ...(can("View Client")
            ? [{ label: "Client Management", href: route("client.index") }]
            : []),
          ...(can("View Contact") || can("View Contacts")
            ? [{ label: "Contact Management", href: route("contact.index") }]
            : []),
          ...(can("View Candidates")
            ? [{ label: "Candidate Applications", href: route("application.index") }]
            : []),
        ],
      },

      // 5. Work Schedule & Attendance (Sidebar)
      {
        id: "work-schedule",
        title: "Work Schedule & Attendance",
        icon: <FieldTimeOutlined />,
        items: [
          ...(can("View Shift")
            ? [{ label: "Shifts Management", href: route("shifts.index") }]
            : []),
          ...(can("View User Shift Schedule")
            ? [{ label: "Users Shift Schedules", href: route("users-schedules.index") }]
            : []),
          ...(can("View User Attendance")
            ? [{ label: "Users Attendance Records", href: route("users-attendance.index") }]
            : []),
        ],
      },

      // 6. Leave Management (Sidebar)
      {
        id: "leave-management",
        title: "Leave Management",
        icon: <CalendarOutlined />,
        items: [
          ...(can("View Leave Request")
            ? [{ label: "Leave Requests", href: route("leave-requests.index") }]
            : []),
          ...(can("View Leave Balance")
            ? [{ label: "Leave Balances", href: route("leave-balances.index") }]
            : []),
          ...(can("View Leave Type")
            ? [{ label: "Leave Types", href: route("leave-types.index") }]
            : []),
          ...(can("View Holiday")
            ? [{ label: "Company Holidays", href: route("holidays.index") }]
            : []),
        ],
      },

      // 7. Payroll Management (Sidebar)
      {
        id: "payroll",
        title: "Payroll Management",
        icon: <CreditCardOutlined />,
        items: [
          ...(can("View Salary Setup")
            ? [{ label: "Salary Setup", href: route("salary-setup.index") }]
            : []),
          ...(can("View Salary Sheets")
            ? [{ label: "Salary Sheets", href: route("salary-sheets.index") }]
            : []),
          ...(can("View Final Sheet")
            ? [{ label: "Final Payroll Sheets", href: route("payroll.final-sheets.index") }]
            : []),
          ...(can("View Tax Management")
            ? [{ label: "Tax Management", href: route("tax-management.index") }]
            : []),
          ...(can("View Salary Packages")
            ? [{ label: "Salary Packages", href: route("salary-packages.index") }]
            : []),
          ...(can("View Penalty Management")
            ? [{ label: "Penalty Management", href: route("penalty-management.index") }]
            : []),
        ],
      },

      // 8. System Administration & Organization (Sidebar)
      {
        id: "administration",
        title: "System Administration",
        icon: <SettingOutlined />,
        items: [
          ...(can("View User")
            ? [{ label: "User & Estimator Directory", href: route("user.index") }]
            : []),
          ...(can("View Branches")
            ? [{ label: "Company Branches", href: route("branch.index") }]
            : []),
          ...(can("View Department")
            ? [{ label: "Department Management", href: route("department.index") }]
            : []),
          ...(can("View Designation")
            ? [{ label: "Designation Management", href: route("designation.index") }]
            : []),
          ...(can("View Role")
            ? [{ label: "Role & Permission", href: route("role.index") }]
            : []),
          ...(can("View Files Manager")
            ? [{ label: "Storage Manager", href: route("storage-manager.index") }]
            : []),
          ...(can("V/U Config")
            ? [
                { label: "AI Models Configuration", href: route("settings.ai-models.index") },
                { label: "Tracker App Release", href: route("settings.tracker-release.index") },
                { label: "Pusher Real-time Settings", href: route("settings.pusher.index") },
                { label: "Google Drive Cloud Storage", href: route("settings.google-drive.index") },
              ]
            : []),
          { label: "Privacy Policy", href: route("privacy.policy") },
          { label: "Terms & Conditions", href: route("terms.conditions") },
        ],
      },
    ];

    // Filter categories that have visible items
    return list.filter((cat) => cat.items.length > 0);
  }, [permissions, user]);

  // Filter based on search input
  const filteredCategories = useMemo(() => {
    if (!search.trim()) return categories;
    const term = search.toLowerCase();

    return categories
      .map((cat) => ({
        ...cat,
        items: cat.items.filter((item) => item.label.toLowerCase().includes(term)),
      }))
      .filter((cat) => cat.items.length > 0);
  }, [categories, search]);

  if (!isOpen) return null;

  return (
    <>
      <div className={styles.megaMenuBackdrop} onClick={onClose} />
      <div className={styles.megaMenuPanel}>
        {/* Header with Search */}
        <div className={styles.megaHeader}>
          <div className={styles.searchWrapper}>
            <SearchOutlined style={{ color: "#94a3b8" }} />
            <input
              ref={inputRef}
              type="text"
              className={styles.searchInput}
              placeholder="Search all navigation menus, pages, or tools... (Press Esc to close)"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <button
            type="button"
            className={styles.closeButton}
            onClick={onClose}
            aria-label="Close"
          >
            <CloseOutlined />
          </button>
        </div>

        {/* Content Body Grid */}
        <div className={styles.megaBody}>
          {filteredCategories.length === 0 ? (
            <div style={{ gridColumn: "1 / -1", textAlign: "center", padding: "40px 20px", color: "#94a3b8" }}>
              <SearchOutlined style={{ fontSize: "32px", marginBottom: "12px" }} />
              <div style={{ fontSize: "15px", fontWeight: "600", color: "#475569" }}>
                No menus found matching "{search}"
              </div>
              <div style={{ fontSize: "13px", marginTop: "4px" }}>
                Try searching for "project", "schedule", "attendance", "leave", or "payroll"
              </div>
            </div>
          ) : (
            filteredCategories.map((cat) => (
              <div key={cat.id} className={styles.categoryCard}>
                <div className={styles.categoryHeader}>
                  <span className={styles.categoryIcon}>{cat.icon}</span>
                  <span>{cat.title}</span>
                </div>
                <ul className={styles.itemList}>
                  {cat.items.map((item, idx) => (
                    <li key={idx}>
                      <Link
                        href={item.href}
                        className={styles.menuItemLink}
                        onClick={onClose}
                      >
                        <RightOutlined style={{ fontSize: "10px", color: "#94a3b8" }} />
                        <span>{item.label}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))
          )}
        </div>
      </div>
    </>
  );
};

export default MegaMenuModal;
