import React, { forwardRef, useImperativeHandle, useEffect, useRef } from "react";
import { Button, Space, Tag } from "antd";
import { EditOutlined, CloseOutlined, CopyOutlined } from "@ant-design/icons";

const HTML_TAG_REGEX = /<\/?(?:p|div|br|ul|ol|li|b|strong|i|em|u|s|span|a|h[1-6]|blockquote|pre|code|table|thead|tbody|tr|td|th|hr)\b[^>]*>/i;

function sanitizeHtml(raw) {
  if (typeof raw !== "string") return "";
  try {
    const parser = new DOMParser();
    const doc = parser.parseFromString(raw, "text/html");
    doc.querySelectorAll("script, style, iframe, object, embed, form, meta, link").forEach((el) => el.remove());
    doc.querySelectorAll("*").forEach((el) => {
      for (const attr of Array.from(el.attributes)) {
        const name = attr.name.toLowerCase();
        const val = String(attr.value || "").trim().toLowerCase();
        if (name.startsWith("on") || val.startsWith("javascript:") || val.startsWith("data:text/html")) {
          el.removeAttribute(attr.name);
        }
      }
      if (el.tagName === "A") {
        el.setAttribute("target", "_blank");
        el.setAttribute("rel", "noopener noreferrer");
      }
    });
    return doc.body.innerHTML;
  } catch {
    return raw.replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, "");
  }
}

function getRawDisplayValue(params) {
  const val = params.value;
  if (val === null || val === undefined || val === "") {
    return "";
  }
  if (typeof val === "object") {
    try {
      return JSON.stringify(val, null, 2);
    } catch {
      return String(val);
    }
  }
  return String(val);
}

/**
 * AG Grid Popup Cell Viewer (triggered on cell double-click):
 * - Renders Rich Text / Quill HTML content cleanly formatted
 * - Renders plain text / long notes with preserved line breaks
 * - Always cancels edit on close (read-only preview) and offers a 1-click Edit button to open the EditColumn Modal
 */
const RichCellPreviewEditor = forwardRef((props, ref) => {
  const containerRef = useRef(null);
  const rawStr = getRawDisplayValue(props);
  const isHtml = HTML_TAG_REGEX.test(rawStr);
  const headerName = props.colDef?.headerName || props.colDef?.field || "Cell Content";
  const canOpenEdit = Boolean(props.canInlineEdit && typeof props.onOpenEditModal === "function");

  useImperativeHandle(ref, () => ({
    getValue: () => props.value,
    isCancelAfterEnd: () => true,
    isPopup: () => true,
  }));

  useEffect(() => {
    containerRef.current?.focus();
  }, []);

  const handleClose = () => {
    props.stopEditing?.(true);
  };

  const handleEditClick = (e) => {
    e.stopPropagation();
    props.stopEditing?.(true);
    props.onOpenEditModal?.({
      ...props.data,
      field: props.colDef?.field,
      value: props.value,
      id: props.data?.id,
    });
  };

  const handleCopy = (e) => {
    e.stopPropagation();
    try {
      const plain = isHtml
        ? new DOMParser().parseFromString(rawStr, "text/html").body.textContent || rawStr
        : rawStr;
      navigator.clipboard?.writeText(plain);
    } catch {
      // ignore
    }
  };

  return (
    <div
      ref={containerRef}
      tabIndex={-1}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.stopPropagation();
          handleClose();
        }
      }}
      style={{
        minWidth: 360,
        maxWidth: 560,
        background: "#ffffff",
        borderRadius: 10,
        border: "1px solid #cbd5e1",
        boxShadow: "0 14px 36px rgba(15, 23, 42, 0.22)",
        overflow: "hidden",
        fontFamily: "inherit",
        outline: "none",
      }}
    >
      {/* Popup Header */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 10,
          padding: "8px 12px",
          background: "#f8fafc",
          borderBottom: "1px solid #e2e8f0",
        }}
      >
        <Space size={6}>
          <span style={{ fontWeight: 700, fontSize: 12, color: "#0f172a" }}>{headerName}</span>
          {isHtml && (
            <Tag color="blue" style={{ margin: 0, fontSize: 10, lineHeight: "16px" }}>
              HTML
            </Tag>
          )}
        </Space>
        <Space size={4}>
          {rawStr && (
            <Button size="small" type="text" icon={<CopyOutlined />} onClick={handleCopy} title="Copy text" />
          )}
          {canOpenEdit && (
            <Button size="small" type="primary" icon={<EditOutlined />} onClick={handleEditClick}>
              Edit
            </Button>
          )}
          <Button size="small" type="text" icon={<CloseOutlined />} onClick={handleClose} title="Close (Esc)" />
        </Space>
      </div>

      {/* Popup Content */}
      <div
        className="ag-rich-html-preview"
        style={{
          padding: "12px 14px",
          maxHeight: 340,
          overflowY: "auto",
          fontSize: 13,
          lineHeight: 1.55,
          color: "#1e293b",
          userSelect: "text",
          cursor: "text",
        }}
      >
        {!rawStr ? (
          <span style={{ color: "#94a3b8", fontStyle: "italic" }}>No content</span>
        ) : isHtml ? (
          <div dangerouslySetInnerHTML={{ __html: sanitizeHtml(rawStr) }} />
        ) : (
          <div style={{ whiteSpace: "pre-wrap", wordBreak: "break-word" }}>{rawStr}</div>
        )}
      </div>
    </div>
  );
});

export default RichCellPreviewEditor;
