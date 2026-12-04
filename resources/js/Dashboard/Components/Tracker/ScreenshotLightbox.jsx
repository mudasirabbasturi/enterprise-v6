import React, { useEffect, useState, useRef } from "react";
import { Modal, Button, Space, Tag, Popconfirm, Spin } from "antd";
import { LeftOutlined, RightOutlined, DeleteOutlined, PictureOutlined } from "@ant-design/icons";
import dayjs from "dayjs";

const ScreenshotLightbox = ({ open, screenshots = [], index = 0, onClose, onIndexChange, onDelete, deleting = false }) => {
  const shot = screenshots[index] || null;
  const [imgLoading, setImgLoading] = useState(true);
  const [imgError, setImgError] = useState(false);
  const imgRef = useRef(null);

  useEffect(() => {
    if (!open || !shot) return;
    setImgLoading(true);
    setImgError(false);
  }, [open, shot?.id, shot?.imageUrl]);

  useEffect(() => {
    if (!open || !shot) return;
    const el = imgRef.current;
    if (el && el.complete && el.naturalWidth > 0) {
      setImgLoading(false);
    }
  }, [open, shot?.id, shot?.imageUrl]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e) => {
      if (e.key === "ArrowLeft" && index > 0) onIndexChange(index - 1);
      if (e.key === "ArrowRight" && index < screenshots.length - 1) onIndexChange(index + 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, index, screenshots.length, onIndexChange]);

  if (!shot) return null;

  const canPrev = index > 0;
  const canNext = index < screenshots.length - 1;

  const navBtnStyle = (side, disabled) => ({
    position: "absolute",
    top: "50%",
    [side]: 12,
    transform: "translateY(-50%)",
    zIndex: 10,
    width: 44,
    height: 44,
    borderRadius: "50%",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    background: disabled ? "rgba(148, 163, 184, 0.45)" : "#1677ff",
    borderColor: disabled ? "rgba(148, 163, 184, 0.5)" : "#1677ff",
    color: "#ffffff",
    boxShadow: disabled ? "none" : "0 4px 14px rgba(22, 119, 255, 0.45)",
    cursor: disabled ? "not-allowed" : "pointer",
  });

  return (
    <Modal
      open={open}
      onCancel={onClose}
      footer={null}
      width="90vw"
      centered
      styles={{
        body: { padding: 14, background: "#f8fafc", borderRadius: 10 },
      }}
      title={
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8, paddingRight: 28 }}>
          <Space wrap>
            <span style={{ fontWeight: 700, color: "#0f172a" }}>{shot.userName}</span>
            <Tag color="blue">{shot.app || "Desktop"}</Tag>
            <Tag>{shot.capturedAt ? dayjs(shot.capturedAt).format("MMM D, YYYY hh:mm:ss A") : "—"}</Tag>
            <Tag color="geekblue">
              {index + 1} / {screenshots.length}
            </Tag>
          </Space>
          {onDelete && (
            <Popconfirm title="Delete this screenshot from Drive & Local storage?" onConfirm={() => onDelete(shot.id)} okButtonProps={{ danger: true }}>
              <Button size="small" danger loading={deleting} icon={<DeleteOutlined />}>
                {deleting ? "Deleting..." : "Delete"}
              </Button>
            </Popconfirm>
          )}
        </div>
      }
    >
      <div
        style={{
          position: "relative",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          minHeight: 460,
          background: "#ffffff",
          border: "1px solid #e2e8f0",
          borderRadius: 10,
          padding: "12px 68px",
        }}
      >
        <Button
          type="primary"
          shape="circle"
          size="large"
          icon={<LeftOutlined style={{ fontSize: 18 }} />}
          disabled={!canPrev}
          onClick={() => canPrev && onIndexChange(index - 1)}
          style={navBtnStyle("left", !canPrev)}
          title="Previous Screenshot (Left Arrow)"
        />

        {imgLoading && !imgError && (
          <div
            style={{
              position: "absolute",
              inset: 0,
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              gap: 10,
              background: "rgba(255, 255, 255, 0.92)",
              zIndex: 5,
              borderRadius: 10,
              pointerEvents: "none",
            }}
          >
            <Spin size="large" />
            <span style={{ fontSize: 13, color: "#475569", fontWeight: 500 }}>Loading screenshot...</span>
          </div>
        )}

        {imgError ? (
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 8, color: "#64748b", padding: 32 }}>
            <PictureOutlined style={{ fontSize: 36, color: "#94a3b8" }} />
            <span style={{ fontSize: 13 }}>Unable to load screenshot image.</span>
          </div>
        ) : (
          <img
            key={shot.id || shot.imageUrl}
            ref={imgRef}
            src={shot.imageUrl}
            alt={shot.app}
            onLoad={() => {
              setImgLoading(false);
              setImgError(false);
            }}
            onError={() => {
              setImgLoading(false);
              setImgError(true);
            }}
            style={{
              maxWidth: "100%",
              maxHeight: "76vh",
              borderRadius: 6,
              objectFit: "contain",
              boxShadow: "0 2px 12px rgba(15, 23, 42, 0.12)",
              filter: shot.blurred ? "blur(10px)" : "none",
              visibility: imgLoading ? "hidden" : "visible",
            }}
          />
        )}

        <Button
          type="primary"
          shape="circle"
          size="large"
          icon={<RightOutlined style={{ fontSize: 18 }} />}
          disabled={!canNext}
          onClick={() => canNext && onIndexChange(index + 1)}
          style={navBtnStyle("right", !canNext)}
          title="Next Screenshot (Right Arrow)"
        />
      </div>
    </Modal>
  );
};

export default ScreenshotLightbox;
