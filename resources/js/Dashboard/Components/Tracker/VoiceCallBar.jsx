import React, { useEffect, useRef, useState, useMemo } from "react";
import { Button, Space, Tag, Popover, Select, Tooltip } from "antd";
import {
  PhoneOutlined,
  AudioOutlined,
  AudioMutedOutlined,
  SoundOutlined,
  UsergroupAddOutlined,
  TeamOutlined,
  CloseOutlined,
  ClockCircleOutlined,
} from "@ant-design/icons";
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

function playGentleRing() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    if (ctx.state === "suspended") {
      ctx.resume().catch(() => {});
    }
    const now = ctx.currentTime;
    // Classic 2-tone audible ring burst
    [
      { freq: 659.25, start: 0.0, dur: 0.22 },
      { freq: 880.0, start: 0.24, dur: 0.28 },
      { freq: 659.25, start: 0.6, dur: 0.22 },
      { freq: 880.0, start: 0.84, dur: 0.28 },
    ].forEach(({ freq, start, dur }) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, now + start);
      gain.gain.setValueAtTime(0.22, now + start);
      gain.gain.exponentialRampToValueAtTime(0.001, now + start + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + start);
      osc.stop(now + start + dur + 0.02);
    });
    setTimeout(() => ctx.close().catch(() => {}), 1400);
  } catch {
    /* ignore */
  }
}

const VoiceCallBar = () => {
  const {
    users,
    voiceCallParticipants,
    voiceCallMode,
    incomingCallQueue,
    endVoiceCall,
    addUserToGroupCall,
    removeUserFromGroupCall,
    acceptQueuedCall,
    holdQueuedCall,
    declineQueuedCall,
    getAblyClient,
  } = useTrackerRealtime();

  const isListenOnly = voiceCallMode === "listen_only";
  const isGroup = voiceCallParticipants.length > 1;

  const peersRef = useRef({}); // { [machineId]: { pc, channel, sessionId, onAnswer, destNode, remoteSource, remoteStream, audioEl } }
  const audioCtxRef = useRef(null);
  const localStreamRef = useRef(null);
  const adminSourceRef = useRef(null);
  const prevQueueCountRef = useRef(0);

  const [peerStates, setPeerStates] = useState({}); // { [machineId]: { status, error, micName, micError } }
  const [muted, setMuted] = useState(false);
  const [autoplayBlocked, setAutoplayBlocked] = useState(false);
  const [addPickerOpen, setAddPickerOpen] = useState(false);
  const [selectedAddMachine, setSelectedAddMachine] = useState(null);

  // Repeat audible ring every 2.4s while any incoming call is actively ringing
  useEffect(() => {
    const hasRinging = incomingCallQueue.some((r) => r.status === "ringing");
    if (!hasRinging) return;
    playGentleRing();
    const timer = setInterval(() => {
      playGentleRing();
    }, 2400);
    return () => clearInterval(timer);
  }, [incomingCallQueue]);

  // Helper: ensure shared AudioContext + Admin Mic source exist (for 2-way / Group mix-minus)
  const ensureAdminAudioReady = async () => {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!audioCtxRef.current && AudioCtx) {
      audioCtxRef.current = new AudioCtx();
    }
    if (audioCtxRef.current?.state === "suspended") {
      await audioCtxRef.current.resume().catch(() => {});
    }
    if (!isListenOnly && !localStreamRef.current) {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
        video: false,
      });
      localStreamRef.current = stream;
      if (audioCtxRef.current) {
        adminSourceRef.current = audioCtxRef.current.createMediaStreamSource(stream);
      }
    }
  };

  // Helper: connect all other peers' remoteSource into targetPeer's destNode (Mix-Minus!)
  const rewireMixMinus = () => {
    if (isListenOnly || !audioCtxRef.current) return;
    const entries = Object.entries(peersRef.current);
    for (const [targetId, targetPeer] of entries) {
      if (!targetPeer.destNode) continue;
      if (adminSourceRef.current) {
        try {
          adminSourceRef.current.connect(targetPeer.destNode);
        } catch {
          /* already connected */
        }
      }
      for (const [otherId, otherPeer] of entries) {
        if (otherId === targetId || !otherPeer.remoteSource) continue;
        try {
          otherPeer.remoteSource.connect(targetPeer.destNode);
        } catch {
          /* already connected */
        }
      }
    }
  };

  const closePeer = (machineId) => {
    const entry = peersRef.current[machineId];
    if (!entry) return;
    delete peersRef.current[machineId];
    try {
      entry.channel?.publish("rtc-stop", { session_id: entry.sessionId }).catch(() => {});
      entry.channel?.unsubscribe("rtc-answer", entry.onAnswer);
    } catch {
      /* ignore */
    }
    try {
      entry.remoteSource?.disconnect();
    } catch {
      /* ignore */
    }
    try {
      if (entry.audioEl) {
        entry.audioEl.pause();
        entry.audioEl.srcObject = null;
        entry.audioEl.remove();
      }
    } catch {
      /* ignore */
    }
    try {
      entry.pc?.close();
    } catch {
      /* ignore */
    }
    setPeerStates((prev) => {
      const next = { ...prev };
      delete next[machineId];
      return next;
    });
  };

  // Sync peersRef with voiceCallParticipants list
  useEffect(() => {
    const ably = getAblyClient();
    const desiredIds = new Set(voiceCallParticipants.map((u) => u.machineId).filter(Boolean));

    // 1. Close removed peers
    for (const existingId of Object.keys(peersRef.current)) {
      if (!desiredIds.has(existingId)) {
        closePeer(existingId);
      }
    }

    // 2. If no participants remain, clean up mic & AudioContext
    if (desiredIds.size === 0) {
      localStreamRef.current?.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
      adminSourceRef.current = null;
      if (audioCtxRef.current) {
        audioCtxRef.current.close().catch(() => {});
        audioCtxRef.current = null;
      }
      setMuted(false);
      setAutoplayBlocked(false);
      return;
    }

    if (!ably) return;

    // 3. Connect newly added participants
    (async () => {
      try {
        await ensureAdminAudioReady();
      } catch (err) {
        for (const u of voiceCallParticipants) {
          setPeerStates((prev) => ({
            ...prev,
            [u.machineId]: { status: "error", error: err?.message || "Mic permission denied" },
          }));
        }
        return;
      }

      for (const user of voiceCallParticipants) {
        const machineId = user.machineId;
        if (!machineId || peersRef.current[machineId]) continue;

        const sessionId = `${isListenOnly ? "listen" : "voice"}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        const channel = ably.channels.get(`tenant:1:device:${machineId}`);
        const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });

        // Create hidden <audio> element for this participant so Admin hears them
        const audioEl = document.createElement("audio");
        audioEl.autoplay = true;
        audioEl.playsInline = true;
        audioEl.style.display = "none";
        document.body.appendChild(audioEl);

        // Create per-peer Mix-Minus destination node so this employee hears Admin + all OTHER employees
        let destNode = null;
        if (!isListenOnly && audioCtxRef.current) {
          destNode = audioCtxRef.current.createMediaStreamDestination();
          if (adminSourceRef.current) {
            try {
              adminSourceRef.current.connect(destNode);
            } catch {
              /* ignore */
            }
          }
        }

        const entry = {
          pc,
          channel,
          sessionId,
          onAnswer: null,
          destNode,
          remoteSource: null,
          remoteStream: null,
          audioEl,
        };
        peersRef.current[machineId] = entry;

        setPeerStates((prev) => ({
          ...prev,
          [machineId]: { status: "connecting", error: "", micName: "", micError: "" },
        }));

        pc.createDataChannel("control");

        const tryPlayEl = async (stream) => {
          try {
            if (audioEl.srcObject !== stream) audioEl.srcObject = stream;
            audioEl.muted = false;
            audioEl.volume = 1.0;
            await audioEl.play();
            setAutoplayBlocked(false);
          } catch (err) {
            if (err?.name === "NotAllowedError" || String(err?.message || "").toLowerCase().includes("interact")) {
              setAutoplayBlocked(true);
            }
          }
        };

        pc.ontrack = (ev) => {
          if (peersRef.current[machineId] !== entry) return;
          if (ev.track.kind === "audio") {
            const stream = (ev.streams && ev.streams[0]) || new MediaStream([ev.track]);
            entry.remoteStream = stream;
            tryPlayEl(stream);
            ev.track.onunmute = () => {
              if (peersRef.current[machineId] === entry) tryPlayEl(stream);
            };
            // Connect this employee's voice into every OTHER employee's mix-minus bus
            if (!isListenOnly && audioCtxRef.current && !entry.remoteSource) {
              try {
                entry.remoteSource = audioCtxRef.current.createMediaStreamSource(stream);
                rewireMixMinus();
              } catch {
                /* ignore */
              }
            }
          }
        };

        const syncState = () => {
          if (peersRef.current[machineId] !== entry) return;
          const ice = pc.iceConnectionState;
          const conn = pc.connectionState;
          if (conn === "connected" || ice === "connected" || ice === "completed") {
            setPeerStates((prev) => ({
              ...prev,
              [machineId]: { ...(prev[machineId] || {}), status: "live", error: "" },
            }));
            if (entry.remoteStream) tryPlayEl(entry.remoteStream);
            rewireMixMinus();
          } else if (conn === "failed" || ice === "failed") {
            setPeerStates((prev) => ({
              ...prev,
              [machineId]: { ...(prev[machineId] || {}), status: "error", error: "P2P blocked by firewall/NAT" },
            }));
          }
        };

        pc.oniceconnectionstatechange = syncState;
        pc.onconnectionstatechange = syncState;

        const onAnswer = async (msg) => {
          if (peersRef.current[machineId] !== entry) return;
          const payload = parseAblyPayload(msg?.data);
          if (payload.session_id !== sessionId) return;
          if (payload.error) {
            setPeerStates((prev) => ({
              ...prev,
              [machineId]: { ...(prev[machineId] || {}), status: "error", error: String(payload.error) },
            }));
            return;
          }
          setPeerStates((prev) => ({
            ...prev,
            [machineId]: {
              ...(prev[machineId] || {}),
              micName: payload.mic_device || "",
              micError: payload.mic_error || "",
            },
          }));
          try {
            await pc.setRemoteDescription(new RTCSessionDescription({ type: payload.type || "answer", sdp: payload.sdp }));
          } catch (e) {
            setPeerStates((prev) => ({
              ...prev,
              [machineId]: { ...(prev[machineId] || {}), status: "error", error: e?.message || "SDP error" },
            }));
          }
        };
        entry.onAnswer = onAnswer;

        try {
          if (isListenOnly) {
            pc.addTransceiver("audio", { direction: "recvonly" });
          } else if (destNode) {
            destNode.stream.getAudioTracks().forEach((t) => pc.addTrack(t, destNode.stream));
          } else if (localStreamRef.current) {
            localStreamRef.current.getAudioTracks().forEach((t) => pc.addTrack(t, localStreamRef.current));
          }

          await channel.attach();
          if (peersRef.current[machineId] !== entry) continue;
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
          if (peersRef.current[machineId] !== entry) continue;

          await channel.publish("rtc-offer", {
            session_id: sessionId,
            type: pc.localDescription.type,
            sdp: pc.localDescription.sdp,
            mode: isListenOnly ? "listen_only" : "audio_only",
            caller_name: isGroup ? "Super Admin (Group Call)" : "Admin",
            employee_initiated: Boolean(user.employeeInitiated),
          });
        } catch (err) {
          setPeerStates((prev) => ({
            ...prev,
            [machineId]: { ...(prev[machineId] || {}), status: "error", error: err?.message || "Connection failed" },
          }));
        }
      }
    })();
  }, [voiceCallParticipants, isListenOnly, isGroup, getAblyClient]);

  // Cleanup everything on unmount
  useEffect(() => {
    return () => {
      for (const id of Object.keys(peersRef.current)) {
        closePeer(id);
      }
      localStreamRef.current?.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
      if (audioCtxRef.current) {
        audioCtxRef.current.close().catch(() => {});
        audioCtxRef.current = null;
      }
    };
  }, []);

  const availableOnlineToAdd = useMemo(() => {
    const activeIds = new Set(voiceCallParticipants.map((p) => p.machineId));
    return (users || []).filter(
      (u) => u.machineId && u.runnerStatus === "active_socket" && !activeIds.has(u.machineId)
    );
  }, [users, voiceCallParticipants]);

  if (voiceCallParticipants.length === 0 && incomingCallQueue.length === 0) {
    return null;
  }

  const toggleMute = () => {
    const next = !muted;
    localStreamRef.current?.getAudioTracks().forEach((t) => (t.enabled = !next));
    setMuted(next);
  };

  const handleManualUnlockAudio = () => {
    for (const entry of Object.values(peersRef.current)) {
      if (entry.audioEl) {
        entry.audioEl.muted = false;
        entry.audioEl.volume = 1.0;
        entry.audioEl.play().then(() => setAutoplayBlocked(false)).catch(() => {});
      }
    }
    if (audioCtxRef.current?.state === "suspended") {
      audioCtxRef.current.resume().catch(() => {});
    }
  };

  const activeCount = voiceCallParticipants.length;
  const anyLive = Object.values(peerStates).some((s) => s.status === "live");
  const accentColor = isListenOnly ? "#7c3aed" : anyLive ? "#16a34a" : "#2563eb";

  return (
    <div
      style={{
        position: "fixed",
        bottom: 20,
        right: 24,
        zIndex: 1200,
        display: "flex",
        flexDirection: "column",
        gap: 10,
        maxWidth: 420,
      }}
    >
      {/* 1. Incoming & Waiting Call Queue (Super Admin) */}
      {incomingCallQueue.length > 0 && (
        <div
          style={{
            background: "#ffffff",
            color: "#0f172a",
            padding: "12px 14px",
            borderRadius: 14,
            border: "1px solid #f59e0b",
            borderLeft: "4px solid #f59e0b",
            boxShadow: "0 12px 32px rgba(15, 23, 42, 0.18)",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 8 }}>
            <Space size={6}>
              <PhoneOutlined style={{ color: "#f59e0b" }} />
              <span style={{ fontWeight: 700, fontSize: 13 }}>
                Incoming Call Queue ({incomingCallQueue.length})
              </span>
            </Space>
            <Tag color="warning" style={{ margin: 0, fontSize: 10 }}>
              Super Admin
            </Tag>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {incomingCallQueue.map((req, idx) => (
              <div
                key={req.request_id}
                style={{
                  background: "#f8fafc",
                  border: "1px solid #e2e8f0",
                  borderRadius: 10,
                  padding: "8px 10px",
                  display: "flex",
                  flexDirection: "column",
                  gap: 6,
                }}
              >
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                  <span style={{ fontWeight: 700, fontSize: 13 }}>{req.user_name}</span>
                  <Tag color={req.status === "queued" ? "orange" : "processing"} style={{ margin: 0, fontSize: 10 }}>
                    {req.status === "queued" ? `ON HOLD #${idx + 1}` : "RINGING"}
                  </Tag>
                </div>
                <Space size={6} wrap>
                  <Button
                    size="small"
                    type="primary"
                    style={{ background: "#16a34a", borderColor: "#16a34a", fontSize: 11 }}
                    onClick={() => acceptQueuedCall(req, "replace")}
                  >
                    {activeCount > 0 ? "Switch" : "Accept"}
                  </Button>
                  {activeCount > 0 && !isListenOnly && (
                    <Button
                      size="small"
                      type="primary"
                      icon={<UsergroupAddOutlined />}
                      style={{ background: "#2563eb", borderColor: "#2563eb", fontSize: 11 }}
                      onClick={() => acceptQueuedCall(req, "group")}
                    >
                      + Group
                    </Button>
                  )}
                  {req.status !== "queued" && (
                    <Button
                      size="small"
                      icon={<ClockCircleOutlined />}
                      style={{ fontSize: 11 }}
                      onClick={() => holdQueuedCall(req)}
                    >
                      Hold
                    </Button>
                  )}
                  <Button
                    size="small"
                    danger
                    style={{ fontSize: 11 }}
                    onClick={() => declineQueuedCall(req)}
                  >
                    Decline
                  </Button>
                </Space>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 2. Active Call Bar (1-to-1, 1-Way Listen, or Multi-User Group Call) */}
      {activeCount > 0 && (
        <div
          style={{
            background: "#ffffff",
            color: "#0f172a",
            padding: "12px 16px",
            borderRadius: 14,
            border: `1px solid ${accentColor}`,
            borderLeft: `4px solid ${accentColor}`,
            boxShadow: "0 12px 32px rgba(15, 23, 42, 0.16)",
            display: "flex",
            flexDirection: "column",
            gap: 10,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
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
                {isGroup ? <TeamOutlined /> : isListenOnly ? <AudioOutlined /> : <PhoneOutlined />}
              </div>
              <div>
                <Space size={6}>
                  <span style={{ fontWeight: 700, fontSize: 14 }}>
                    {isGroup ? `Group Call (${activeCount})` : voiceCallParticipants[0]?.name}
                  </span>
                  <Tag
                    color={anyLive ? (isListenOnly ? "purple" : "green") : "processing"}
                    style={{ margin: 0, fontSize: 10, fontWeight: 600 }}
                  >
                    {anyLive ? (isListenOnly ? "● LISTENING" : isGroup ? "● GROUP LIVE" : "● LIVE TALK") : "CONNECTING"}
                  </Tag>
                </Space>
                <div style={{ fontSize: 11, color: "#64748b" }}>
                  {isListenOnly
                    ? "1-way remote audio monitor"
                    : isGroup
                    ? "All participants hear Admin & each other"
                    : muted
                    ? "Your mic is muted"
                    : "2-way WebRTC voice active"}
                </div>
              </div>
            </div>
          </div>

          {/* Per-Participant Pills */}
          <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            {voiceCallParticipants.map((p) => {
              const st = peerStates[p.machineId] || { status: "connecting" };
              return (
                <div
                  key={p.machineId}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 8,
                    padding: "4px 8px",
                    borderRadius: 8,
                    background: "#f8fafc",
                    border: "1px solid #e2e8f0",
                    fontSize: 12,
                  }}
                >
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <span style={{ fontWeight: 600 }}>{p.name}</span>
                    {st.error ? (
                      <span style={{ marginLeft: 6, fontSize: 11, color: "#dc2626" }}>{st.error}</span>
                    ) : st.micError ? (
                      <span style={{ marginLeft: 6, fontSize: 11, color: "#d97706" }}>{st.micError}</span>
                    ) : st.micName ? (
                      <span style={{ marginLeft: 6, fontSize: 10, color: "#64748b" }}>({st.micName})</span>
                    ) : null}
                  </div>
                  <Space size={4}>
                    <Tag
                      color={st.status === "live" ? "green" : st.status === "error" ? "red" : "processing"}
                      style={{ margin: 0, fontSize: 10 }}
                    >
                      {st.status}
                    </Tag>
                    {isGroup && (
                      <Tooltip title={`Remove ${p.name}`}>
                        <Button
                          size="small"
                          type="text"
                          danger
                          icon={<CloseOutlined style={{ fontSize: 10 }} />}
                          onClick={() => removeUserFromGroupCall(p.machineId)}
                        />
                      </Tooltip>
                    )}
                  </Space>
                </div>
              );
            })}
          </div>

          {/* Controls */}
          <Space size={8} wrap>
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
              <>
                <Button
                  size="small"
                  type={muted ? "primary" : "default"}
                  ghost={muted}
                  icon={muted ? <AudioMutedOutlined /> : <AudioOutlined />}
                  onClick={toggleMute}
                >
                  {muted ? "Unmute" : "Mute"}
                </Button>
                <Popover
                  open={addPickerOpen}
                  onOpenChange={setAddPickerOpen}
                  trigger="click"
                  placement="topRight"
                  zIndex={1500}
                  title="Add Online Employee to Group Call"
                  content={
                    <div style={{ width: 250, display: "flex", flexDirection: "column", gap: 8 }}>
                      <Select
                        showSearch
                        placeholder="Select online employee"
                        optionFilterProp="label"
                        getPopupContainer={(trigger) => trigger.parentElement}
                        value={selectedAddMachine}
                        onChange={setSelectedAddMachine}
                        options={availableOnlineToAdd.map((u) => ({
                          label: `${u.name} (${u.machineId})`,
                          value: u.machineId,
                        }))}
                      />
                      <Button
                        size="small"
                        type="primary"
                        disabled={!selectedAddMachine}
                        onClick={() => {
                          const target = availableOnlineToAdd.find((u) => u.machineId === selectedAddMachine);
                          if (target) addUserToGroupCall(target);
                          setSelectedAddMachine(null);
                          setAddPickerOpen(false);
                        }}
                      >
                        Add to Call
                      </Button>
                    </div>
                  }
                >
                  <Button size="small" icon={<UsergroupAddOutlined />} disabled={availableOnlineToAdd.length === 0}>
                    + Add User
                  </Button>
                </Popover>
              </>
            )}
            <Button size="small" danger type="primary" icon={<PhoneOutlined />} onClick={endVoiceCall}>
              {isGroup ? "End All" : "End"}
            </Button>
          </Space>
        </div>
      )}
    </div>
  );
};

export default VoiceCallBar;
