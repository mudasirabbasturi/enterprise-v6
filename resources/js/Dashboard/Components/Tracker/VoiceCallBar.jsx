import React, { useEffect, useRef, useState } from "react";
import { Button, Space, Tag } from "antd";
import { PhoneOutlined, AudioOutlined, AudioMutedOutlined } from "@ant-design/icons";
import { useTrackerRealtime } from "./TrackerRealtimeContext";

const ICE_SERVERS = [
  { urls: ["stun:stun.l.google.com:19302", "stun:stun1.l.google.com:19302", "stun:stun.cloudflare.com:3478"] },
];

function parseAblyPayload(raw) {
  if (typeof raw === "string") {
    try {
      return JSON.parse(raw);
    } catch {
      return {};
    }
  }
  return raw && typeof raw === "object" ? raw : {};
}

const VoiceCallBar = () => {
  const { voiceCallUser, voiceCallMode, endVoiceCall, getAblyClient } = useTrackerRealtime();
  const isListenOnly = voiceCallMode === "listen_only";
  const audioRef = useRef(null);
  const localStreamRef = useRef(null);
  const [status, setStatus] = useState("connecting");
  const [errorMsg, setErrorMsg] = useState("");
  const [muted, setMuted] = useState(false);

  useEffect(() => {
    if (!voiceCallUser || !voiceCallUser.machineId) return;
    const ably = getAblyClient();
    if (!ably) return;

    let cancelled = false;
    const sessionId = `${isListenOnly ? "listen" : "voice"}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const channel = ably.channels.get(`tenant:1:device:${voiceCallUser.machineId}`);
    const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });

    setStatus("connecting");
    setErrorMsg("");
    setMuted(false);

    pc.createDataChannel("control");

    pc.ontrack = (ev) => {
      if (cancelled) return;
      if (ev.track.kind === "audio" && audioRef.current) {
        audioRef.current.srcObject = ev.streams[0] || new MediaStream([ev.track]);
        audioRef.current.play().catch(() => {});
        setStatus("live");
      }
    };

    const onAnswer = async (msg) => {
      if (cancelled) return;
      const payload = parseAblyPayload(msg?.data);
      if (payload.session_id !== sessionId) return;
      if (payload.error) {
        setErrorMsg(String(payload.error));
        setStatus("error");
        return;
      }
      await pc.setRemoteDescription(new RTCSessionDescription({ type: payload.type || "answer", sdp: payload.sdp }));
      setStatus("live");
    };

    (async () => {
      try {
        if (isListenOnly) {
          // One-way audio: Admin listens only (no admin mic requested)
          pc.addTransceiver("audio", { direction: "recvonly" });
        } else {
          const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
          if (cancelled) {
            stream.getTracks().forEach((t) => t.stop());
            return;
          }
          localStreamRef.current = stream;
          stream.getTracks().forEach((t) => pc.addTrack(t, stream));
        }

        await channel.attach();
        if (cancelled) return;
        channel.subscribe("rtc-answer", onAnswer);

        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        await new Promise((resolve) => {
          if (pc.iceGatheringState === "complete") return resolve();
          const t = setTimeout(resolve, 2500);
          pc.onicegatheringstatechange = () => {
            if (pc.iceGatheringState === "complete") {
              clearTimeout(t);
              resolve();
            }
          };
        });
        if (cancelled) return;
        await channel.publish("rtc-offer", {
          session_id: sessionId,
          type: pc.localDescription.type,
          sdp: pc.localDescription.sdp,
          mode: isListenOnly ? "listen_only" : "audio_only",
          caller_name: "Admin",
        });
      } catch (err) {
        if (!cancelled) {
          setErrorMsg(err?.message || "Connection failed");
          setStatus("error");
        }
      }
    })();

    return () => {
      cancelled = true;
      channel.publish("rtc-stop", { session_id: sessionId }).catch(() => {});
      channel.unsubscribe("rtc-answer", onAnswer);
      localStreamRef.current?.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
      pc.close();
    };
  }, [voiceCallUser, isListenOnly, getAblyClient]);

  if (!voiceCallUser) return null;

  const toggleMute = () => {
    const next = !muted;
    localStreamRef.current?.getAudioTracks().forEach((t) => (t.enabled = !next));
    setMuted(next);
  };

  const accentColor =
    status === "error"
      ? "#ef4444"
      : isListenOnly
      ? "#7c3aed"
      : status === "live"
      ? "#16a34a"
      : "#2563eb";

  return (
    <div
      style={{
        position: "fixed",
        bottom: 20,
        right: 24,
        zIndex: 1200,
        background: "#ffffff",
        color: "#0f172a",
        padding: "12px 16px",
        borderRadius: 14,
        border: `1px solid ${accentColor}`,
        borderLeft: `4px solid ${accentColor}`,
        boxShadow: "0 12px 32px rgba(15, 23, 42, 0.16)",
        display: "flex",
        alignItems: "center",
        gap: 12,
      }}
    >
      <div
        style={{
          width: 34,
          height: 34,
          borderRadius: "50%",
          background: isListenOnly ? "#f5f3ff" : "#ecfdf5",
          color: accentColor,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          fontSize: 16,
          flexShrink: 0,
        }}
      >
        {isListenOnly ? <AudioOutlined /> : <PhoneOutlined />}
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 2, minWidth: 110 }}>
        <Space size={6} align="center">
          <span style={{ fontWeight: 700, fontSize: 14, color: "#0f172a" }}>{voiceCallUser.name}</span>
          <Tag
            color={status === "live" ? (isListenOnly ? "purple" : "green") : status === "error" ? "red" : "processing"}
            style={{ margin: 0, fontSize: 10, fontWeight: 600 }}
          >
            {status === "live" ? (isListenOnly ? "● LISTENING" : "● LIVE TALK") : status.toUpperCase()}
          </Tag>
        </Space>
        {errorMsg ? (
          <span style={{ fontSize: 11, color: "#dc2626" }}>{errorMsg}</span>
        ) : (
          <span style={{ fontSize: 11, color: "#64748b" }}>
            {isListenOnly ? "1-way remote audio monitor" : muted ? "Your mic is muted" : "2-way WebRTC voice active"}
          </span>
        )}
      </div>
      <Space size={8}>
        {!isListenOnly && (
          <Button
            size="small"
            type={muted ? "primary" : "default"}
            ghost={muted}
            icon={muted ? <AudioMutedOutlined /> : <AudioOutlined />}
            onClick={toggleMute}
          >
            {muted ? "Unmute" : "Mute"}
          </Button>
        )}
        <Button size="small" danger type="primary" icon={<PhoneOutlined />} onClick={endVoiceCall}>
          End
        </Button>
      </Space>
      <audio ref={audioRef} autoPlay />
    </div>
  );
};

export default VoiceCallBar;
