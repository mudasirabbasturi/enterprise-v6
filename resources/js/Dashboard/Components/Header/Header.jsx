import React, { useState, useEffect, useRef, useLayoutEffect } from "react";
import { Link, router, usePage } from "@inertiajs/react";
import {
  UserOutlined,
  LogoutOutlined,
  CloudDownloadOutlined,
  SearchOutlined,
  LeftOutlined,
  RightOutlined,
} from "@ant-design/icons";
import MegaMenuModal from "@component/MegaMenu/MegaMenuModal";
import styles from "./Header.module.css";

const ChevronToggleIcon = ({ collapsed }) => (
  <svg
    width="15"
    height="15"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d={collapsed ? "M9 5l7 7-7 7" : "M15 5l-7 7 7 7"} />
  </svg>
);

const DownChevronIcon = () => (
  <svg
    width="12"
    height="12"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="m6 9 6 6 6-6" />
  </svg>
);

const Header = ({
  sidebarMode,
  isMobile,
  onToggleSidebar,
  user,
  activityMenuItems,
  projectMenuItems,
  workspaceMenuItems,
}) => {
  const [openDropdown, setOpenDropdown] = useState(null);
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [isMegaMenuOpen, setIsMegaMenuOpen] = useState(false);
  const [dropdownPos, setDropdownPos] = useState({ top: 0, right: 0 });

  // Scroll arrows state
  const [showLeftArrow, setShowLeftArrow] = useState(false);
  const [showRightArrow, setShowRightArrow] = useState(false);

  const containerRef = useRef(null);
  const scrollTrackRef = useRef(null);
  const navTriggerRefs = useRef({});
  const { url } = usePage();

  const isMini = sidebarMode === "mini";
  const isHidden = sidebarMode === "hidden";

  const positionClass = isMobile
    ? styles.headerMobile
    : isMini
      ? styles.headerMini
      : isHidden
        ? styles.headerHidden
        : "";

  const toggleIsAttached = !isMobile && !isHidden;

  // Check scroll track overflow and position
  const checkScrollState = () => {
    const el = scrollTrackRef.current;
    if (el) {
      const hasOverflow = el.scrollWidth > el.clientWidth;
      setShowLeftArrow(hasOverflow && el.scrollLeft > 5);
      setShowRightArrow(hasOverflow && el.scrollLeft < el.scrollWidth - el.clientWidth - 5);
    }
  };

  useEffect(() => {
    checkScrollState();
    window.addEventListener("resize", checkScrollState);
    return () => window.removeEventListener("resize", checkScrollState);
  }, []);

  const handleScroll = (direction) => {
    const el = scrollTrackRef.current;
    if (el) {
      const offset = direction === "left" ? -160 : 160;
      el.scrollBy({ left: offset, behavior: "smooth" });
      setTimeout(checkScrollState, 250);
    }
  };

  // Close dropdowns on click outside or Escape
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpenDropdown(null);
        setIsProfileOpen(false);
      }
    };

    const handleKeyDown = (e) => {
      if (e.key === "Escape") {
        setOpenDropdown(null);
        setIsProfileOpen(false);
        setIsMegaMenuOpen(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  // Update fixed position of dropdown whenever openDropdown changes or window resizes/scrolls
  const updateDropdownPosition = (id) => {
    const btn = navTriggerRefs.current[id];
    if (btn) {
      const rect = btn.getBoundingClientRect();
      setDropdownPos({
        top: rect.bottom + 4,
        right: Math.max(8, window.innerWidth - rect.right),
      });
    }
  };

  useLayoutEffect(() => {
    if (openDropdown) {
      updateDropdownPosition(openDropdown);
    }
  }, [openDropdown]);

  useEffect(() => {
    if (!openDropdown) return;
    const handleScrollOrResize = () => updateDropdownPosition(openDropdown);
    window.addEventListener("resize", handleScrollOrResize);
    window.addEventListener("scroll", handleScrollOrResize, true);
    return () => {
      window.removeEventListener("resize", handleScrollOrResize);
      window.removeEventListener("scroll", handleScrollOrResize, true);
    };
  }, [openDropdown]);

  const toggleNavDropdown = (id) => {
    setIsProfileOpen(false);
    setOpenDropdown((prev) => {
      if (prev === id) return null;
      updateDropdownPosition(id);
      return id;
    });
  };

  const toggleProfile = () => {
    setOpenDropdown(null);
    setIsProfileOpen((prev) => !prev);
  };

  const navSections = [
    {
      id: "activity",
      title: "Team & User Activity",
      items: activityMenuItems,
    },
    {
      id: "project",
      title: "Project Center",
      items: projectMenuItems,
    },
    {
      id: "workspace",
      title: "My Workspace",
      items: workspaceMenuItems,
    },
  ];

  const activeSection = navSections.find((s) => s.id === openDropdown);

  return (
    <>
      <header className={`${styles.header} ${positionClass}`}>
        {/* Left section: Sidebar Edge Toggle */}
        <div className={styles.leftSection}>
          <button
            type="button"
            className={`${styles.panelToggle} ${toggleIsAttached ? styles.panelToggleAttached : styles.panelToggleFloating
              }`}
            onClick={onToggleSidebar}
            title={isMini || isHidden ? "Expand sidebar" : "Collapse sidebar"}
          >
            <ChevronToggleIcon collapsed={isMini || isHidden} />
          </button>
        </div>

        {/* Right section: Horizontal Scrollable Track + Find Menu + Profile */}
        <div ref={containerRef} className={styles.rightSection}>
          {/* YouTube-style Left/Right Arrow Nav Track */}
          <div className={styles.scrollTrackWrapper}>
            {showLeftArrow && (
              <button
                type="button"
                className={styles.scrollArrowBtn}
                onClick={() => handleScroll("left")}
                aria-label="Scroll left"
              >
                <LeftOutlined style={{ fontSize: "11px" }} />
              </button>
            )}

            <div
              ref={scrollTrackRef}
              className={styles.navScrollTrack}
              onScroll={checkScrollState}
            >
              <nav className={styles.headerNav}>
                {navSections.map((section) => {
                  const isOpen = openDropdown === section.id;
                  const hasVisibleItems = section.items && section.items.length > 0;
                  if (!hasVisibleItems) return null;

                  return (
                    <div key={section.id} className={styles.navItem}>
                      <button
                        ref={(el) => (navTriggerRefs.current[section.id] = el)}
                        type="button"
                        className={`${styles.navTrigger} ${isOpen ? styles.navTriggerOpen : ""}`}
                        onClick={() => toggleNavDropdown(section.id)}
                        aria-expanded={isOpen}
                      >
                        <span>{section.title}</span>
                        <span className={`${styles.chevron} ${isOpen ? styles.chevronOpen : ""}`}>
                          <DownChevronIcon />
                        </span>
                      </button>
                    </div>
                  );
                })}
              </nav>
            </div>

            {showRightArrow && (
              <button
                type="button"
                className={styles.scrollArrowBtn}
                onClick={() => handleScroll("right")}
                aria-label="Scroll right"
              >
                <RightOutlined style={{ fontSize: "11px" }} />
              </button>
            )}
          </div>

          {/* Fixed Floating Dropdown Menu Panel (Outside overflow track to prevent clipping) */}
          {activeSection && (
            <div
              className={styles.panel}
              style={{
                position: "fixed",
                top: `${dropdownPos.top}px`,
                right: `${dropdownPos.right}px`,
                left: "auto",
                zIndex: 1400,
              }}
            >
              <div className={styles.panelHeaderTitle}>{activeSection.title}</div>
              <ul className={styles.navPanelList}>
                {activeSection.items.map((item, idx) => {
                  const isItemActive =
                    item.href &&
                    (url === item.href || (item.href.length > 1 && url.startsWith(item.href)));

                  const handleClick = () => {
                    setOpenDropdown(null);
                    if (item.onClick) {
                      item.onClick();
                    }
                  };

                  if (item.href) {
                    return (
                      <li key={item.key || idx}>
                        <Link
                          href={item.href}
                          className={`${styles.navPanelItem} ${isItemActive ? styles.itemActive : ""
                            }`}
                          onClick={() => setOpenDropdown(null)}
                        >
                          {item.icon && <span className={styles.itemIcon}>{item.icon}</span>}
                          <span>{item.label}</span>
                        </Link>
                      </li>
                    );
                  }

                  return (
                    <li key={item.key || idx}>
                      <div
                        className={`${styles.navPanelItem} ${isItemActive ? styles.itemActive : ""
                          }`}
                        onClick={handleClick}
                      >
                        {item.icon && <span className={styles.itemIcon}>{item.icon}</span>}
                        <span>{item.label}</span>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}

          {/* Find Menu Mega Menu Button (Search Icon) */}
          <button
            type="button"
            className={styles.quickViewBtn}
            onClick={() => setIsMegaMenuOpen(true)}
            title="Find Menu"
          >
            <SearchOutlined style={{ fontSize: "15px" }} />
            <span>Find Menu</span>
          </button>

          {/* Reference User Profile Dropdown */}
          <div className={styles.profileContainer}>
            <button
              type="button"
              className={`${styles.profileButton} ${isProfileOpen ? styles.profileButtonActive : ""}`}
              onClick={toggleProfile}
              aria-label="User Profile Menu"
            >
              {user?.media?.length > 0 ? (
                <img
                  src={`/${user.media[0].file_path}`}
                  alt="Profile"
                  className={styles.avatar}
                />
              ) : (
                <div
                  className={styles.avatar}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    backgroundColor: "#f1f5f9",
                    color: "#64748b",
                  }}
                >
                  <UserOutlined />
                </div>
              )}
              <div className={styles.userInfo}>
                <span className={styles.userName}>{user?.name}</span>
                <span className={styles.userRole}>
                  {user?.role?.name || "Member"}
                </span>
              </div>
              <DownChevronIcon />
            </button>

            {isProfileOpen && (
              <div className={styles.dropdownMenu}>
                <div className={styles.dropdownHeader}>
                  <span className={styles.dropdownLabel}>
                    {user?.email || "User Account"}
                  </span>
                </div>

                <Link
                  href={route("user.profile", user?.id)}
                  className={styles.dropdownItem}
                  onClick={() => setIsProfileOpen(false)}
                >
                  <UserOutlined />
                  <span>My Profile</span>
                </Link>

                <div className={styles.dropdownDivider} />

                <button
                  type="button"
                  className={styles.dropdownItem}
                  style={{ color: "#ef4444" }}
                  onClick={() => {
                    setIsProfileOpen(false);
                    try {
                      router.post(route("logout"));
                    } catch (e) {
                      router.post("/logout");
                    }
                  }}
                >
                  <LogoutOutlined />
                  <span>Logout</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Mega Menu Modal */}
      <MegaMenuModal
        isOpen={isMegaMenuOpen}
        onClose={() => setIsMegaMenuOpen(false)}
      />
    </>
  );
};

export default Header;
