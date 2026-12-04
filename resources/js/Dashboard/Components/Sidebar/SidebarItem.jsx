import React, { useState, useRef, useLayoutEffect, useEffect } from "react";
import { Link, usePage } from "@inertiajs/react";
import styles from "./SidebarItem.module.css";

const ChevronRightIcon = () => (
  <svg
    width="14"
    height="14"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="m9 18 6-6-6-6" />
  </svg>
);

const SubLeafIcon = () => (
  <svg
    width="14"
    height="14"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <circle cx="12" cy="12" r="3" />
  </svg>
);

const SidebarItem = ({
  item,
  isSidebarExpanded,
  isOpen,
  onToggle,
  onOpen,
  isFlyoutActive,
  setFlyoutHovered,
  level = 0,
}) => {
  const [isInternalOpen, setIsInternalOpen] = useState(false);
  const [flyoutTop, setFlyoutTop] = useState(0);
  const itemRef = useRef(null);
  const flyoutRef = useRef(null);

  const { url } = usePage();
  const hasChildren = Array.isArray(item.children) && item.children.length > 0;

  // Extract label string and href
  let labelText = item.label;
  let linkHref = item.href || null;

  if (React.isValidElement(item.label)) {
    if (item.label.props?.href) {
      linkHref = item.label.props.href;
    }
    if (typeof item.label.props?.children === "string") {
      labelText = item.label.props.children;
    }
  }

  // Active state detection
  const isDirectActive = linkHref && (url === linkHref || (linkHref.length > 1 && url.startsWith(linkHref)));

  const isChildActive = (node) => {
    if (!node) return false;
    if (node.href && (url === node.href || (node.href.length > 1 && url.startsWith(node.href)))) return true;
    if (Array.isArray(node.children)) {
      return node.children.some(isChildActive);
    }
    return false;
  };

  const hasActiveDescendant = hasChildren && item.children.some(isChildActive);

  // Auto-expand active parents on load
  useEffect(() => {
    if (hasActiveDescendant) {
      if (level === 0 && !isOpen && onOpen) {
        onOpen();
      } else if (level > 0) {
        setIsInternalOpen(true);
      }
    }
  }, [url, hasActiveDescendant]);

  // Mini mode flyout positioning
  useLayoutEffect(() => {
    if (isFlyoutActive && !isSidebarExpanded && itemRef.current) {
      const itemRect = itemRef.current.getBoundingClientRect();
      let topPos = itemRect.top;
      const windowHeight = window.innerHeight;
      const flyoutHeight = flyoutRef.current ? flyoutRef.current.offsetHeight : 180;

      if (topPos + flyoutHeight > windowHeight - 16) {
        topPos = Math.max(56, windowHeight - flyoutHeight - 16);
      }
      setFlyoutTop(topPos);
    }
  }, [isFlyoutActive, isSidebarExpanded]);

  const effectiveOpen = level === 0 ? isOpen : isInternalOpen;
  const toggleHandler = level === 0 ? onToggle : () => setIsInternalOpen((prev) => !prev);

  const renderIcon = () => {
    if (item.icon) {
      return <span className={styles.icon}>{item.icon}</span>;
    }
    if (level > 0) {
      return (
        <span className={styles.subLeaf}>
          <SubLeafIcon />
        </span>
      );
    }
    return null;
  };

  const headerContent = (
    <div
      className={`
        ${styles.menuHeader}
        ${level > 0 ? styles.nestedHeader : ""}
        ${!isSidebarExpanded ? styles.miniHeader : ""}
        ${effectiveOpen ? styles.activeParent : ""}
      `}
      onClick={hasChildren && isSidebarExpanded ? toggleHandler : undefined}
    >
      {renderIcon()}

      {isSidebarExpanded && (
        <>
          <span className={styles.title}>{labelText}</span>
          {hasChildren && (
            <span className={`${styles.chevron} ${effectiveOpen ? styles.chevronOpen : ""}`}>
              <ChevronRightIcon />
            </span>
          )}
        </>
      )}
    </div>
  );

  return (
    <li
      ref={itemRef}
      className={`
        ${styles.menuItem}
        ${level > 0 ? styles.nestedItem : ""}
        ${isDirectActive ? styles.activeLink : ""}
      `}
      onMouseEnter={() => !isSidebarExpanded && hasChildren && setFlyoutHovered(true)}
      onMouseLeave={() => !isSidebarExpanded && hasChildren && setFlyoutHovered(false)}
    >
      {/* If leaf link with href, wrap in Inertia Link */}
      {!hasChildren && linkHref ? (
        <Link href={linkHref} className={styles.menuLink}>
          {headerContent}
        </Link>
      ) : (
        headerContent
      )}

      {/* Expanded Submenu (styled with reference guidelines) */}
      {hasChildren && isSidebarExpanded && effectiveOpen && (
        <ul className={styles.inlineSubmenu}>
          {item.children.map((child, idx) => (
            <SidebarItem
              key={child.key || idx}
              item={child}
              isSidebarExpanded={isSidebarExpanded}
              level={level + 1}
              isFlyoutActive={false}
              setFlyoutHovered={() => {}}
            />
          ))}
        </ul>
      )}

      {/* Mini Mode Flyout Card */}
      {hasChildren && !isSidebarExpanded && isFlyoutActive && (
        <div
          ref={flyoutRef}
          className={styles.flyout}
          style={{ top: flyoutTop }}
          onMouseEnter={() => setFlyoutHovered(true)}
          onMouseLeave={() => setFlyoutHovered(false)}
        >
          <div className={styles.flyoutHeader}>{labelText}</div>
          <ul className={styles.flyoutList}>
            {item.children.map((child, idx) => {
              let childLabel = child.label;
              let childHref = child.href || null;
              if (React.isValidElement(child.label)) {
                if (child.label.props?.href) childHref = child.label.props.href;
                if (typeof child.label.props?.children === "string") {
                  childLabel = child.label.props.children;
                }
              }

              const isItemActive = childHref && (url === childHref || (childHref.length > 1 && url.startsWith(childHref)));

              return (
                <li key={child.key || idx}>
                  {childHref ? (
                    <Link
                      href={childHref}
                      className={`${styles.flyoutItem} ${isItemActive ? styles.flyoutActive : ""}`}
                    >
                      {child.icon && <span className={styles.subLeaf}>{child.icon}</span>}
                      <span>{childLabel}</span>
                    </Link>
                  ) : (
                    <div className={styles.flyoutItem}>
                      {child.icon && <span className={styles.subLeaf}>{child.icon}</span>}
                      <span>{childLabel}</span>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </li>
  );
};

export default SidebarItem;
