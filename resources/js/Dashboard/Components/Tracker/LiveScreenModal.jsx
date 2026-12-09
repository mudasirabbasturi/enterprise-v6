import React, { useEffect, useRef, useState } from "react";
import { Modal, Button, Tag, Space, Alert } from "antd";
import { AudioOutlined, AudioMutedOutlined, VideoCameraOutlined } from "@ant-design/icons";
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

const LiveScreenModal = () => {
  const { liveViewUser, closeLiveView, getAblyClient } = useTrackerRealtime();
  const videoRef = useRef(null);
  const audioRef = useRef(null);
  const pcRef = useRef(null);
  const localAudioStreamRef = useRef(null);
  const [status, setStatus] = useState("connecting");
  const [errorMsg, setErrorMsg] = useState("");
  const [voiceMode, setVoiceMode] = useState(false);
  const [micMuted, setMicMuted] = useState(false);

  useEffect(() => {
    if (!liveViewUser || !liveViewUser.machineId) return;
    const ably = getAblyClient();
    if (!ably) {
      setStatus("error");
      setErrorMsg("Ably realtime is not connected yet.");
      return;
    }

    let cancelled = false;
    const sessionId = `rtc-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const channel = ably.channels.get(`tenant:1:device:${liveViewUser.machineId}`);
    const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
    pcRef.current = pc;

    setStatus("connecting");
    setErrorMsg("");
    setMicMuted(false);

    pc.createDataChannel("control");

    pc.ontrack = (ev) => {
      if (cancelled) return;
      if (ev.track.kind === "video" && videoRef.current) {
        videoRef.current.srcObject = ev.streams[0] || new MediaStream([ev.track]);
        videoRef.current.play().catch(() => {});
        setStatus("connected");
      }
      if (ev.track.kind === "audio" && audioRef.current) {
        const audioStream = (ev.streams && ev.streams[0]) || new MediaStream([ev.track]);
        audioRef.current.srcObject = audioStream;
        audioRef.current.muted = false;
        audioRef.current.volume = 1.0;
        audioRef.current.play().catch(() => {});
        ev.track.onunmute = () => {
          if (!cancelled && audioRef.current) {
            audioRef.current.play().catch(() => {});
          }
        };
      }
    };

    pc.oniceconnectionstatechange = () => {
      if (pc.iceConnectionState === "connected" || pc.iceConnectionState === "completed") {
        setStatus("connected");
      } else if (pc.iceConnectionState === "failed") {
        setStatus("error");
        setErrorMsg("Direct P2P connection failed (firewall/NAT).");
      }
    };

    const onAnswer = async (msg) => {
      if (cancelled) return;
      const payload = parseAblyPayload(msg?.data);
      if (payload.session_id !== sessionId) return;
      if (payload.error) {
        setStatus("error");
        setErrorMsg(payload.error);
        return;
      }
      try {
        await pc.setRemoteDescription(new RTCSessionDescription({ type: payload.type || "answer", sdp: payload.sdp }));
      } catch (e) {
        if (!cancelled) {
          setStatus("error");
          setErrorMsg(e.message);
        }
      }
    };

    (async () => {
      try {
        pc.addTransceiver("video", { direction: "recvonly" });

        if (voiceMode) {
          try {
            const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
            if (cancelled) {
              stream.getTracks().forEach((t) => t.stop());
              return;
            }
            localAudioStreamRef.current = stream;
            stream.getAudioTracks().forEach((t) => pc.addTrack(t, stream));
          } catch (mediaErr) {
            if (!cancelled) {
              setErrorMsg(`Microphone permission denied: ${mediaErr.message}`);
              setVoiceMode(false);
            }
            return;
          }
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
          mode: voiceMode ? "voice" : "screen",
          monitor: "combined",
          caller_name: "Admin",
        });
      } catch (e) {
        if (!cancelled) {
          setStatus("error");
          setErrorMsg(e.message);
        }
      }
    })();

    return () => {
      cancelled = true;
      try {
        channel.publish("rtc-stop", { session_id: sessionId }).catch(() => {});
        channel.unsubscribe("rtc-answer", onAnswer);
      } catch {
        /* ignore */
      }
      localAudioStreamRef.current?.getTracks().forEach((t) => t.stop());
      localAudioStreamRef.current = null;
      pc.close();
      pcRef.current = null;
    };
  }, [liveViewUser, voiceMode, getAblyClient]);

  useEffect(() => {
    if (!liveViewUser) setVoiceMode(false);
  }, [liveViewUser]);

  const handleVoiceButton = () => {
    if (!voiceMode) {
      setVoiceMode(true);
    } else {
      const nextMuted = !micMuted;
      localAudioStreamRef.current?.getAudioTracks().forEach((t) => (t.enabled = !nextMuted));
      setMicMuted(nextMuted);
    }
  };

  return (
    <Modal
      open={Boolean(liveViewUser)}
      onCancel={closeLiveView}
      footer={null}
      width="86vw"
      centered
      destroyOnClose
      title={
        liveViewUser ? (
          <Space wrap>
            <VideoCameraOutlined style={{ color: "#1677ff" }} />
            <span>Live Screen — {liveViewUser.name}</span>
            <Tag color="geekblue">{liveViewUser.machineId}</Tag>
            <Tag color={status === "connected" ? "green" : status === "error" ? "red" : "processing"}>
              {status.toUpperCase()} · P2P WebRTC
            </Tag>
            <Button
              size="small"
              type={voiceMode && !micMuted ? "primary" : "default"}
              danger={voiceMode && micMuted}
              icon={micMuted ? <AudioMutedOutlined /> : <AudioOutlined />}
              onClick={handleVoiceButton}
            >
              {!voiceMode ? "Start Voice Talk" : micMuted ? "Unmute Mic" : "Mute Mic"}
            </Button>
          </Space>
        ) : null
      }
    >
      {errorMsg && <Alert type="error" message={errorMsg} style={{ marginBottom: 10 }} showIcon />}
      <div style={{ background: "#0b1120", borderRadius: 10, minHeight: 420, display: "flex", alignItems: "center", justifyContent: "center" }}>
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          style={{ width: "100%", maxHeight: "74vh", borderRadius: 8, objectFit: "contain" }}
        />
        <audio ref={audioRef} autoPlay />
      </div>
    </Modal>
  );
};

export default LiveScreenModal;
