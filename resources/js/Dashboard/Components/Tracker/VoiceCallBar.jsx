import React, { useEffect, useRef, useState } from "react";
import { Button, Space, Tag } from "antd";
import { PhoneOutlined, AudioOutlined, AudioMutedOutlined, SoundOutlined } from "@ant-design/icons";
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
  const remoteStreamRef = useRef(null);
  const audioCtxRef = useRef(null);
  const rafRef = useRef(null);

  const [status, setStatus] = useState("connecting");
  const [errorMsg, setErrorMsg] = useState("");
  const [muted, setMuted] = useState(false);
  const [autoplayBlocked, setAutoplayBlocked] = useState(false);
  const [remoteMicName, setRemoteMicName] = useState("");
  const [remoteMicError, setRemoteMicError] = useState("");
  const [audioLevel, setAudioLevel] = useState(0);

  const startPlayback = async (stream) => {
    const el = audioRef.current;
    if (!el || !stream) return;
    try {
      if (el.srcObject !== stream) {
        el.srcObject = stream;
      }
      el.muted = false;
      el.volume = 1.0;
      await el.play();
      setAutoplayBlocked(false);
    } catch (err) {
      if (err?.name === "NotAllowedError" || String(err?.message || "").toLowerCase().includes("interact")) {
        setAutoplayBlocked(true);
      }
    }

    // Visual incoming audio level meter (Web Audio AnalyserNode) so admin can see live sound waves
    try {
      if (!audioCtxRef.current) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) {
          const ctx = new AudioCtx();
          audioCtxRef.current = ctx;
          const src = ctx.createMediaStreamSource(stream);
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 256;
          src.connect(analyser);
          const dataArr = new Uint8Array(analyser.frequencyBinCount);
          const tick = () => {
            if (!audioCtxRef.current) return;
            analyser.getByteTimeDomainData(dataArr);
            let sum = 0;
            for (let i = 0; i < dataArr.length; i++) {
              const v = (dataArr[i] - 128) / 128;
              sum += v * v;
            }
            const rms = Math.sqrt(sum / dataArr.length);
            setAudioLevel(Math.min(100, Math.round(rms * 350)));
            rafRef.current = requestAnimationFrame(tick);
          };
          rafRef.current = requestAnimationFrame(tick);
        }
      }
      if (audioCtxRef.current?.state === "suspended") {
        audioCtxRef.current.resume().catch(() => {});
      }
    } catch {
      /* ignore meter errors */
    }
  };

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
    setAutoplayBlocked(false);
    setRemoteMicName("");
    setRemoteMicError("");
    setAudioLevel(0);

    pc.createDataChannel("control");

    pc.ontrack = (ev) => {
      if (cancelled) return;
      if (ev.track.kind === "audio") {
        const stream = (ev.streams && ev.streams[0]) || new MediaStream([ev.track]);
        remoteStreamRef.current = stream;
        startPlayback(stream);
        ev.track.onunmute = () => {
          if (!cancelled) startPlayback(stream);
        };
      }
    };

    const syncConnectionState = () => {
      if (cancelled) return;
      const ice = pc.iceConnectionState;
      const conn = pc.connectionState;
      if (conn === "connected" || ice === "connected" || ice === "completed") {
        setStatus("live");
        if (remoteStreamRef.current) {
          startPlayback(remoteStreamRef.current);
        }
      } else if (conn === "failed" || ice === "failed") {
        setStatus("error");
        setErrorMsg("P2P audio blocked by firewall/NAT.");
      } else if (conn === "disconnected" || ice === "disconnected") {
        setStatus("connecting");
      }
    };

    pc.oniceconnectionstatechange = syncConnectionState;
    pc.onconnectionstatechange = syncConnectionState;

    const onAnswer = async (msg) => {
      if (cancelled) return;
      const payload = parseAblyPayload(msg?.data);
      if (payload.session_id !== sessionId) return;
      if (payload.error) {
        setErrorMsg(String(payload.error));
        setStatus("error");
        return;
      }
      if (payload.mic_device) setRemoteMicName(String(payload.mic_device));
      if (payload.mic_error) setRemoteMicError(String(payload.mic_error));
      try {
        await pc.setRemoteDescription(new RTCSessionDescription({ type: payload.type || "answer", sdp: payload.sdp }));
      } catch (e) {
        if (!cancelled) {
          setErrorMsg(e?.message || "Failed to apply WebRTC answer");
          setStatus("error");
        }
      }
    };

    (async () => {
      try {
        if (isListenOnly) {
          // One-way audio: Admin listens only (no admin mic requested)
          pc.addTransceiver("audio", { direction: "recvonly" });
        } else {
          const stream = await navigator.mediaDevices.getUserMedia({
            audio: {
              echoCancellation: true,
              noiseSuppression: true,
              autoGainControl: true,
            },
            video: false,
          });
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
      if (rafRef.current) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      if (audioCtxRef.current) {
        audioCtxRef.current.close().catch(() => {});
        audioCtxRef.current = null;
      }
      remoteStreamRef.current = null;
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

  const handleManualUnlockAudio = () => {
    if (remoteStreamRef.current) {
      startPlayback(remoteStreamRef.current);
    } else if (audioRef.current) {
      audioRef.current.muted = false;
      audioRef.current.volume = 1.0;
      audioRef.current.play().then(() => setAutoplayBlocked(false)).catch(() => {});
    }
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
      <div style={{ display: "flex", flexDirection: "column", gap: 3, minWidth: 145 }}>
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
        ) : remoteMicError ? (
          <span style={{ fontSize: 11, color: "#d97706" }}>Employee mic: {remoteMicError}</span>
        ) : (
          <span style={{ fontSize: 11, color: "#64748b" }}>
            {remoteMicName
              ? `Mic: ${remoteMicName}`
              : isListenOnly
              ? "1-way remote audio monitor"
              : muted
              ? "Your mic is muted"
              : "2-way WebRTC voice active"}
          </span>
        )}
        {status === "live" && (
          <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 2 }}>
            <span style={{ fontSize: 10, color: "#94a3b8" }}>Audio</span>
            <div style={{ flex: 1, height: 5, background: "#e2e8f0", borderRadius: 4, overflow: "hidden", minWidth: 70 }}>
              <div
                style={{
                  width: `${audioLevel}%`,
                  height: "100%",
                  background: audioLevel > 5 ? "#16a34a" : "#94a3b8",
                  transition: "width 80ms linear",
                }}
              />
            </div>
          </div>
        )}
      </div>
      <Space size={8}>
        {autoplayBlocked && (
          <Button
            size="small"
            type="primary"
            style={{ background: "#f59e0b", borderColor: "#f59e0b" }}
            icon={<SoundOutlined />}
            onClick={handleManualUnlockAudio}
          >
            Enable Sound
          </Button>
        )}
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
      <audio ref={audioRef} autoPlay playsInline />
    </div>
  );
};

export default VoiceCallBar;
