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

  return (
    <div
      style={{
        position: "fixed",
        bottom: 20,
        right: 24,
        zIndex: 1200,
        background: "#0f172a",
        color: "#f8fafc",
        padding: "12px 16px",
        borderRadius: 12,
        border: "1px solid #22c55e",
        boxShadow: "0 10px 30px rgba(0,0,0,0.35)",
      }}
    >
      <Space size={12}>
        <Tag color={status === "live" ? (isListenOnly ? "purple" : "green") : status === "error" ? "red" : "processing"} style={{ margin: 0 }}>
          {status === "live" ? (isListenOnly ? "● LISTENING" : "● LIVE TALK") : status.toUpperCase()}
        </Tag>
        <span style={{ fontWeight: 700 }}>{voiceCallUser.name}</span>
        {errorMsg && <span style={{ fontSize: 11, color: "#fca5a5" }}>{errorMsg}</span>}
        {!isListenOnly && (
          <Button size="small" icon={muted ? <AudioMutedOutlined /> : <AudioOutlined />} onClick={toggleMute}>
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
