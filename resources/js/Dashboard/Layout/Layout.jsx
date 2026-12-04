import React, { useState, useEffect, useRef } from "react";
import Echo from "laravel-echo";
import Pusher from "pusher-js";

// Default fallback Echo will be configured dynamically in DashboardLayout from props.pusher
window.Pusher = Pusher;

import {
  Link,
  router,
  usePage,
  BarChartOutlined,
  WalletOutlined,
  ScheduleOutlined,
  LineChartOutlined,
  TeamOutlined,
  ProjectOutlined,
  FileProtectOutlined,
  CalendarOutlined,
  MoneyCollectOutlined,
  PictureOutlined,
  useRoute,
} from "@shared/ui";
import { notification } from "antd";

import Sidebar from "@component/Sidebar/Sidebar";
import Header from "@component/Header/Header";
import { TrackerRealtimeProvider, useTrackerRealtime } from "@component/Tracker/TrackerRealtimeContext";
import LiveScreenModal from "@component/Tracker/LiveScreenModal";
import VoiceCallBar from "@component/Tracker/VoiceCallBar";
import TrackerSettingsModal from "@component/Tracker/TrackerSettingsModal";
import { LaptopOutlined, BellOutlined, UnorderedListOutlined, SettingOutlined } from "@ant-design/icons";
import styles from "./Layout.module.css";

const DashboardLayoutInner = ({ children }) => {
  const { setSettingsModalOpen } = useTrackerRealtime();
  const [api, contextHolder] = notification.useNotification();
  const route = useRoute();
  const { props } = usePage();
  const user = props.auth?.user;
  const pusherConfig = props.pusher;

  // Initialize or reconfigure Echo with dynamic pusher key & cluster from admin settings
  useEffect(() => {
    const key = pusherConfig?.key || "8946887373959785369f";
    const cluster = pusherConfig?.cluster || "ap1";

    if (!window.Echo || window.__currentPusherKey !== key || window.__currentPusherCluster !== cluster) {
      if (window.Echo) {
        try { window.Echo.disconnect(); } catch (e) {}
      }
      window.__currentPusherKey = key;
      window.__currentPusherCluster = cluster;
      window.Pusher = Pusher;
      window.Echo = new Echo({
        broadcaster: "pusher",
        key: key,
        cluster: cluster,
        forceTLS: true,
      });
    }
  }, [pusherConfig?.key, pusherConfig?.cluster]);

  const [sidebarMode, setSidebarMode] = useState(() => {
    return localStorage.getItem("sidebarMode") || "expanded";
  });
  const [isMobile, setIsMobile] = useState(false);

  const hasPermission = (userpermission, permName) =>
    userpermission?.some((p) => p.name === permName);
  const userPermissions = props.auth.user?.role?.permissions || [];
  const can = (perm) => hasPermission(userPermissions, perm);

  const projectSound = useRef(new Audio("/uploads/media/sound_effect/project/project_notification.wav"));

  // Track responsive screen size
  useEffect(() => {
    const handleResize = () => {
      const mobile = window.innerWidth < 768;
      setIsMobile(mobile);
      if (mobile) {
        setSidebarMode("hidden");
      } else {
        const saved = localStorage.getItem("sidebarMode") || "expanded";
        setSidebarMode(saved);
      }
    };

    handleResize();
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  const handleToggleSidebar = () => {
    if (isMobile) {
      setSidebarMode((prev) => (prev === "hidden" ? "expanded" : "hidden"));
    } else {
      setSidebarMode((prev) => {
        const next = prev === "expanded" ? "mini" : "expanded";
        localStorage.setItem("sidebarMode", next);
        return next;
      });
    }
  };

  const handleCollapseComplete = () => {
    setSidebarMode((prev) => {
      const next = prev === "hidden" ? "expanded" : "hidden";
      localStorage.setItem("sidebarMode", next);
      return next;
    });
  };

  // 1. Team & User Activity Menu Items
  const activityMenuItems = [
    {
      key: "my-activity",
      icon: <LineChartOutlined />,
      label: "My Activity",
      href: route("my-activity"),
    },
    ...(can("View Tracking")
      ? [
          {
            key: "user-activity",
            icon: <LineChartOutlined />,
            label: "User Activity",
            href: route("user.activity"),
          },
          {
            key: "last-screenshots",
            icon: <PictureOutlined />,
            label: "Instant Monitor",
            href: route("user.last-screenshots"),
          },
          {
            key: "user-tracking",
            icon: <TeamOutlined />,
            label: "User Tracking & Live Control",
            href: route("user.tracking"),
          },
          {
            key: "tracker-machines",
            icon: <LaptopOutlined />,
            label: "Installed Machines",
            href: route("tracker.machines"),
          },
          {
            key: "tracker-notifications",
            icon: <BellOutlined />,
            label: "Company Notifications",
            href: route("tracker.notifications"),
          },
          {
            key: "tracker-queue-logs",
            icon: <UnorderedListOutlined />,
            label: "Queue Logs & Pending Sync",
            href: route("tracker.queue-logs"),
          },
          {
            key: "tracker-settings",
            icon: <SettingOutlined />,
            label: "Tracker Settings & Updater",
            onClick: () => setSettingsModalOpen(true),
          },
        ]
      : []),
  ];

  // 2. Project Center Menu Items
  const projectMenuItems = [
    ...(can("View Project Chart")
      ? [
          {
            key: "project-chart",
            icon: <BarChartOutlined />,
            label: "Project Performance Chart",
            onClick: () => router.visit(route("project.count.chart")),
          },
        ]
      : []),
    ...(can("View Report")
      ? [
          {
            key: "project-report",
            icon: <FileProtectOutlined />,
            label: "Company Project Report",
            onClick: () => router.visit(route("project.report")),
          },
        ]
      : []),
    {
      key: "self-project",
      icon: <ProjectOutlined />,
      label: "Active Assigned Projects",
      onClick: () =>
        router.visit(
          route("project.self.status", {
            status: "Takeoff On Progress",
          })
        ),
    },
  ];

  // 3. My Workspace Menu Items
  const workspaceMenuItems = [
    {
      key: "self-report",
      icon: <LineChartOutlined />,
      label: "My Project Report",
      onClick: () =>
        router.visit(route("project.report"), {
          method: "get",
          data: { email: user.email },
        }),
    },
    {
      key: "my-schedule",
      icon: <ScheduleOutlined />,
      label: "My Work Schedule",
      href: route("my-schedule.index"),
    },
    {
      key: "my-attendance",
      icon: <CalendarOutlined />,
      label: "My Attendance History",
      href: route("my-attendance.index"),
    },
    {
      key: "my-leave-balance",
      icon: <WalletOutlined />,
      label: "Leave Balances",
      href: route("my-leave-balances.index"),
    },
    {
      key: "request-leave",
      icon: <ScheduleOutlined />,
      label: "Submit Leave Request",
      href: route("my-leave-requests.index"),
    },
    {
      key: "my-payroll",
      icon: <MoneyCollectOutlined />,
      label: "My Salary & Payroll",
      href: route("my-payroll.index"),
    },
  ];

  // Realtime Pusher / Echo Notifications & Central Event Hub
  useEffect(() => {
    if (!user?.id || !window.Echo) return;

    const handleProjectCRUD = (payload) => {
      // payload: { event: 'event-project-...', data: { message, userEmail, project } }
      const eventName = payload.event || "";
      const type = eventName.split("-").pop(); // 'created', 'updated', 'delete', 'joined', 'leave', 'coloumn'
      
      // Don't alert the user who performed the action if userEmail matches
      if (user.email !== payload.data?.userEmail) {
        if (projectSound.current) {
          projectSound.current.play().catch(() => {});
        }
        api.info({
          message: "Project Update",
          description: payload.data?.message || "A project was updated.",
          placement: "topRight",
        });

        // Map event type for Project page table state
        let normalizedType = type;
        if (type === "delete") normalizedType = "deleted";
        else if (type === "coloumn" || type === "joined" || type === "leave") normalizedType = "updated";

        window.dispatchEvent(
          new CustomEvent("project-data-changed", {
            detail: { type: normalizedType, project: payload.data?.project },
          })
        );
      }
    };

    const projectChannel = window.Echo.channel("project-channel");
    const projectEvents = [
      "event-project-created",
      "event-project-updated",
      "event-project-update-coloumn",
      "event-project-delete",
      "event-project-joined",
      "event-project-leave",
      "event-project-bulk-updated",
    ];

    projectEvents.forEach((evt) => {
      projectChannel.listen(`.${evt}`, (data) =>
        handleProjectCRUD({ event: evt, data })
      );
    });

    return () => {
      try {
        window.Echo.leave("project-channel");
      } catch (e) {}
    };
  }, [user?.id, pusherConfig?.key]);

  const mainPositionClass = isMobile
    ? styles.mobileMain
    : sidebarMode === "mini"
    ? styles.mini
    : sidebarMode === "hidden"
    ? styles.hidden
    : styles.expanded;

  return (
    <>
      {contextHolder}
      <div className={styles.layout}>
        {/* Modern Header */}
        <Header
          sidebarMode={sidebarMode}
          isMobile={isMobile}
          onToggleSidebar={handleToggleSidebar}
          user={user}
          activityMenuItems={activityMenuItems}
          projectMenuItems={projectMenuItems}
          workspaceMenuItems={workspaceMenuItems}
        />

        <div className={styles.container}>
          {/* Custom Sidebar */}
          <Sidebar
            sidebarMode={sidebarMode}
            isMobile={isMobile}
            onCollapse={handleCollapseComplete}
          />

          {/* Mobile backdrop */}
          {isMobile && sidebarMode !== "hidden" && (
            <div
              className={styles.backdrop}
              onClick={() => setSidebarMode("hidden")}
            />
          )}

          {/* Main Content Area */}
          <main className={`${styles.mainContent} ${mainPositionClass}`}>
            <div className={styles.contentInner}>{children}</div>
          </main>
        </div>
      </div>
      <LiveScreenModal />
      <VoiceCallBar />
      <TrackerSettingsModal />
    </>
  );
};

const DashboardLayout = ({ children }) => {
  const { props } = usePage();
  const userPermissions = props.auth?.user?.role?.permissions || [];
  const canTrack = userPermissions.some((p) => p.name === "View Tracking");
  return (
    <TrackerRealtimeProvider enabled={canTrack}>
      <DashboardLayoutInner>{children}</DashboardLayoutInner>
    </TrackerRealtimeProvider>
  );
};

export default DashboardLayout;
