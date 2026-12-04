import React, { useState, useRef } from "react";
import SimpleBar from "simplebar-react";
import "simplebar-react/dist/simplebar.min.css";
import { Link, usePage } from "@inertiajs/react";
import { useRoute } from "@ziggy";
import { getSidebarItems } from "@component/Sidebar/sidebarItems";
import SidebarItem from "./SidebarItem";
import styles from "./Sidebar.module.css";

const CollapseLeftIcon = () => (
  <svg
    width="16"
    height="16"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.7"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="M9.5 5v14" />
    <path d="M16 8.5 12.5 12l3.5 3.5" />
  </svg>
);

const AppLogoIcon = () => (
  <svg
    width="20"
    height="20"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <rect width="7" height="9" x="3" y="3" rx="1" />
    <rect width="7" height="5" x="14" y="3" rx="1" />
    <rect width="7" height="9" x="14" y="12" rx="1" />
    <rect width="7" height="5" x="3" y="16" rx="1" />
  </svg>
);

const Sidebar = ({ sidebarMode, isMobile, onCollapse }) => {
  const [openMenuIndex, setOpenMenuIndex] = useState(null);
  const [hoveredIndex, setHoveredIndex] = useState(null);
  const timeoutRef = useRef(null);

  const route = useRoute();
  const { props } = usePage();
  const user = props?.auth?.user ?? {};
  const permissions = props?.permissions ?? [];
  const userPermissions = props?.auth?.user?.role?.permissions ?? [];

  const isExpanded = sidebarMode === "expanded";

  const handleToggleMenu = (index) => {
    setOpenMenuIndex((prev) => (prev === index ? null : index));
  };

  const handleHover = (index) => {
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }

    if (index !== null) {
      setHoveredIndex(index);
    } else {
      timeoutRef.current = setTimeout(() => {
        setHoveredIndex(null);
      }, 180);
    }
  };

  // Retain exact existing items and permission configuration
  const items = getSidebarItems({
    route,
    user,
    permissions,
    userpermission: userPermissions,
    collapsed: !isExpanded,
  });

  return (
    <aside
      className={`
        ${styles.sidebar}
        ${styles[sidebarMode]}
        ${isMobile ? styles.mobile : ""}
      `}
    >
      {/* Brand Header */}
      <Link href={route("project.index")} className={styles.brand}>
        <span className={styles.brandMark}>
          <AppLogoIcon />
        </span>
        <span className={styles.brandText}>Enterprise</span>
      </Link>

      {/* Navigation with SimpleBar */}
      <div className={styles.scrollArea}>
        <SimpleBar style={{ height: "100%" }}>
          <nav className={styles.nav}>
            <ul className={styles.menuList}>
              {items.map((item, index) => (
                <SidebarItem
                  key={item.key || index}
                  item={item}
                  isSidebarExpanded={isExpanded}
                  isOpen={openMenuIndex === index}
                  onToggle={() => handleToggleMenu(index)}
                  isFlyoutActive={hoveredIndex === index}
                  setFlyoutHovered={(hovered) => handleHover(hovered ? index : null)}
                />
              ))}
            </ul>
          </nav>
        </SimpleBar>
      </div>

      {/* Footer Toggle */}
      <div className={styles.footer}>
        <button
          type="button"
          className={styles.collapseBtn}
          onClick={onCollapse}
          title="Collapse sidebar"
        >
          <CollapseLeftIcon />
          <span className={styles.collapseText}>Collapse</span>
        </button>
      </div>
    </aside>
  );
};

export default Sidebar;
