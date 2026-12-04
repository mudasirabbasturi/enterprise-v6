import React, { useState, useRef, useEffect } from "react";
import { Head, Link, usePage } from "@inertiajs/react";
import axios from "axios";
import {
  RobotOutlined,
  SendOutlined,
  SettingOutlined,
  DatabaseOutlined,
  ClearOutlined,
  CopyOutlined,
  CheckOutlined,
  ThunderboltOutlined,
  BulbOutlined,
  UserOutlined,
  CodeOutlined,
  DownOutlined,
  RightOutlined,
  PlusOutlined,
  MessageOutlined,
  DeleteOutlined,
  SearchOutlined,
} from "@ant-design/icons";
import { Button, Tag, Tooltip, notification, Spin, Popconfirm, Input } from "antd";

const SUGGESTED_PROMPTS = [
  "Show all active employees, their designations and departments",
  "Which employees currently have pending leave requests?",
  "List all projects, their status and team members assigned",
  "Show the upcoming holidays and shift schedules for this month",
  "Which employees joined recently and who are their managers?",
];

const AiAssistantIndex = ({ activeProvider, models, initialConversations = [] }) => {
  const [conversations, setConversations] = useState(initialConversations || []);
  const [currentConversationId, setCurrentConversationId] = useState(0);
  const [conversationTitle, setConversationTitle] = useState("New Conversation");
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [expandedQueries, setExpandedQueries] = useState({});
  const [copiedIndex, setCopiedIndex] = useState(null);
  const [historySearch, setHistorySearch] = useState("");

  const messagesEndRef = useRef(null);
  const inputRef = useRef(null);
  const [api, contextHolder] = notification.useNotification();
  const { props } = usePage();
  const canConfig = props.auth?.user?.role?.permissions?.some((p) => p.name === "V/U Config");

  const currentModel = models?.[activeProvider] || "gpt-4o";

  const providerLabels = {
    openai: "OpenAI",
    deepseek: "DeepSeek",
    claude: "Claude",
  };

  const providerColors = {
    openai: "#10a37f",
    deepseek: "#4f46e5",
    claude: "#d97706",
  };

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages, loading]);

  // Load conversation list from server
  const loadConversations = async () => {
    try {
      const res = await axios.get("/ai-assistant/conversations");
      if (res.data?.success && Array.isArray(res.data?.data)) {
        setConversations(res.data.data);
      }
    } catch (err) {
      console.error("Failed to load conversation history:", err);
    }
  };

  // Select and load a conversation's messages
  const handleSelectConversation = async (convId) => {
    if (convId === currentConversationId) return;

    if (convId === 0) {
      setCurrentConversationId(0);
      setConversationTitle("New Conversation");
      setMessages([]);
      setTimeout(() => inputRef.current?.focus(), 100);
      return;
    }

    setLoadingMessages(true);
    try {
      const res = await axios.get(`/ai-assistant/messages/${convId}`);
      if (res.data?.success) {
        setCurrentConversationId(convId);
        setConversationTitle(res.data.conversation?.title || `Conversation #${convId}`);
        setMessages(res.data.data || []);
      }
    } catch (err) {
      api.error({
        message: "Error",
        description: "Failed to load conversation messages.",
      });
    } finally {
      setLoadingMessages(false);
      setTimeout(() => inputRef.current?.focus(), 100);
    }
  };

  // Delete a conversation
  const handleDeleteConversation = async (e, convId) => {
    if (e) e.stopPropagation();
    try {
      const res = await axios.delete(`/ai-assistant/conversations/${convId}`);
      if (res.data?.success) {
        setConversations((prev) => prev.filter((c) => c.id !== convId));
        if (currentConversationId === convId) {
          setCurrentConversationId(0);
          setConversationTitle("New Conversation");
          setMessages([]);
        }
        api.success({
          message: "Deleted",
          description: "Conversation removed from history.",
        });
      }
    } catch (err) {
      api.error({
        message: "Error",
        description: "Failed to delete conversation.",
      });
    }
  };

  // Clear all conversations
  const handleClearAll = async () => {
    try {
      const res = await axios.post("/ai-assistant/conversations/clear");
      if (res.data?.success) {
        setConversations([]);
        setCurrentConversationId(0);
        setConversationTitle("New Conversation");
        setMessages([]);
        api.success({
          message: "Cleared",
          description: "All conversations have been cleared.",
        });
      }
    } catch (err) {
      api.error({
        message: "Error",
        description: "Failed to clear conversations.",
      });
    }
  };

  const toggleQuery = (idx) => {
    setExpandedQueries((prev) => ({ ...prev, [idx]: !prev[idx] }));
  };

  const copyToClipboard = (text, idx) => {
    navigator.clipboard.writeText(text);
    setCopiedIndex(idx);
    setTimeout(() => setCopiedIndex(null), 2000);
  };

  const handleSend = async (customPrompt) => {
    const questionText = (customPrompt || input).trim();
    if (!questionText || loading) return;

    const userMessage = {
      role: "user",
      content: questionText,
      timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    };

    const nextMessages = [...messages, userMessage];
    setMessages(nextMessages);
    setInput("");
    setLoading(true);

    // Format history for backend
    const historyPayload = messages.map((m) => ({
      role: m.role,
      content: m.content,
    }));

    try {
      const res = await axios.post("/ai-assistant/ask", {
        question: questionText,
        history: historyPayload,
        conversation_id: currentConversationId,
      });

      const assistantMessage = {
        role: "assistant",
        content: res.data?.answer || "No response received.",
        queries: res.data?.queries || [],
        timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      };

      setMessages((prev) => [...prev, assistantMessage]);

      if (res.data?.conversation_id) {
        if (currentConversationId !== res.data.conversation_id) {
          setCurrentConversationId(res.data.conversation_id);
          if (res.data.conversation_title) {
            setConversationTitle(res.data.conversation_title);
          }
        }
        loadConversations();
      }
    } catch (err) {
      const errorMsg =
        err.response?.data?.message || err.message || "Failed to communicate with AI Engine.";
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content: `⚠️ **Agent Error**: ${errorMsg}\n\nPlease check your API keys in AI Models settings.`,
          queries: [],
          timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
          isError: true,
        },
      ]);
    } finally {
      setLoading(false);
      setTimeout(() => inputRef.current?.focus(), 100);
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  // Simple clean markdown renderer for lists, bold, and code blocks
  const renderFormattedContent = (content) => {
    if (!content) return null;
    const lines = content.split("\n");
    return lines.map((line, i) => {
      if (line.startsWith("### ")) {
        return (
          <h4 key={i} style={{ margin: "10px 0 4px 0", fontSize: 15, fontWeight: 700, color: "#0f172a" }}>
            {line.replace("### ", "")}
          </h4>
        );
      }
      if (line.startsWith("## ")) {
        return (
          <h3 key={i} style={{ margin: "14px 0 6px 0", fontSize: 16, fontWeight: 700, color: "#0f172a" }}>
            {line.replace("## ", "")}
          </h3>
        );
      }
      if (line.startsWith("# ")) {
        return (
          <h2 key={i} style={{ margin: "16px 0 8px 0", fontSize: 18, fontWeight: 700, color: "#0f172a" }}>
            {line.replace("# ", "")}
          </h2>
        );
      }

      if (line.trim().startsWith("- ") || line.trim().startsWith("* ")) {
        const bulletText = line.trim().substring(2);
        return (
          <div key={i} style={{ display: "flex", gap: 8, margin: "3px 0", paddingLeft: 8 }}>
            <span style={{ color: "#6366f1", fontWeight: 700 }}>•</span>
            <span>{parseInlineBoldAndCode(bulletText)}</span>
          </div>
        );
      }

      if (!line.trim()) {
        return <div key={i} style={{ height: 8 }} />;
      }

      return (
        <p key={i} style={{ margin: "4px 0", lineHeight: 1.6 }}>
          {parseInlineBoldAndCode(line)}
        </p>
      );
    });
  };

  const parseInlineBoldAndCode = (text) => {
    const parts = text.split(/(`[^`]+`|\*\*[^*]+\*\*)/g);
    return parts.map((part, idx) => {
      if (part.startsWith("`") && part.endsWith("`")) {
        return (
          <code
            key={idx}
            style={{
              background: "#e0e7ff",
              color: "#3730a3",
              padding: "1px 6px",
              borderRadius: 4,
              fontSize: "12.5px",
              fontFamily: "monospace",
            }}
          >
            {part.slice(1, -1)}
          </code>
        );
      }
      if (part.startsWith("**") && part.endsWith("**")) {
        return (
          <strong key={idx} style={{ color: "#0f172a", fontWeight: 700 }}>
            {part.slice(2, -2)}
          </strong>
        );
      }
      return part;
    });
  };

  // Filter conversations based on search
  const filteredConversations = conversations.filter((c) =>
    (c.title || "").toLowerCase().includes(historySearch.toLowerCase())
  );

  return (
    <>
      <Head title="AI Assistant | Enterprise Portal" />
      {contextHolder}

      <div
        style={{
          maxWidth: 1350,
          margin: "0 auto",
          padding: "12px 16px",
          height: "calc(100vh - 95px)",
          boxSizing: "border-box",
        }}
      >
        <div
          style={{
            display: "flex",
            height: "100%",
            background: "#ffffff",
            borderRadius: 16,
            border: "1px solid #e2e8f0",
            boxShadow: "0 4px 20px rgba(0, 0, 0, 0.04)",
            overflow: "hidden",
          }}
        >
          {/* ================= LEFT SIDEBAR (HISTORY) ================= */}
          <div
            style={{
              width: 280,
              background: "#f8fafc",
              borderRight: "1px solid #e2e8f0",
              display: "flex",
              flexDirection: "column",
              flexShrink: 0,
            }}
          >
            {/* Sidebar Top Header & New Chat Button */}
            <div style={{ padding: "16px", borderBottom: "1px solid #edf2f7" }}>
              <button
                type="button"
                onClick={() => handleSelectConversation(0)}
                style={{
                  width: "100%",
                  background: "#4f46e5",
                  color: "#ffffff",
                  border: "none",
                  borderRadius: 10,
                  padding: "10px 14px",
                  fontSize: "13.5px",
                  fontWeight: 700,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 8,
                  cursor: "pointer",
                  boxShadow: "0 4px 12px rgba(79, 70, 229, 0.25)",
                  transition: "all 0.15s ease",
                }}
                onMouseEnter={(e) => (e.currentTarget.style.background = "#4338ca")}
                onMouseLeave={(e) => (e.currentTarget.style.background = "#4f46e5")}
              >
                <PlusOutlined style={{ fontSize: 14, color: "#ffffff" }} />
                <span style={{ color: "#ffffff" }}>New Conversation</span>
              </button>

              {/* History Search */}
              {conversations.length > 4 && (
                <div style={{ marginTop: 12 }}>
                  <Input
                    prefix={<SearchOutlined style={{ color: "#94a3b8" }} />}
                    placeholder="Search history..."
                    size="small"
                    value={historySearch}
                    onChange={(e) => setHistorySearch(e.target.value)}
                    allowClear
                    style={{ borderRadius: 8, fontSize: 12 }}
                  />
                </div>
              )}
            </div>

            {/* Conversation History List */}
            <div
              style={{
                flex: 1,
                overflowY: "auto",
                padding: "12px 10px",
                display: "flex",
                flexDirection: "column",
                gap: 4,
              }}
            >
              <div
                style={{
                  fontSize: 11,
                  fontWeight: 700,
                  color: "#94a3b8",
                  textTransform: "uppercase",
                  letterSpacing: 0.5,
                  padding: "4px 8px",
                  marginBottom: 4,
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                }}
              >
                <span>Chat History</span>
                <span style={{ fontSize: 10, color: "#cbd5e1" }}>
                  {filteredConversations.length}
                </span>
              </div>

              {filteredConversations.length > 0 ? (
                filteredConversations.map((c) => {
                  const isActive = currentConversationId === c.id;
                  return (
                    <div
                      key={c.id}
                      onClick={() => handleSelectConversation(c.id)}
                      style={{
                        padding: "9px 12px",
                        borderRadius: 10,
                        cursor: "pointer",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: 8,
                        fontSize: 13,
                        fontWeight: isActive ? 700 : 500,
                        color: isActive ? "#4f46e5" : "#334155",
                        background: isActive ? "#eef2ff" : "transparent",
                        borderLeft: isActive ? "3px solid #4f46e5" : "3px solid transparent",
                        transition: "all 0.15s ease",
                      }}
                      onMouseEnter={(e) => {
                        if (!isActive) e.currentTarget.style.background = "#edf2f7";
                        const delBtn = e.currentTarget.querySelector(".del-conv-btn");
                        if (delBtn) delBtn.style.opacity = "1";
                      }}
                      onMouseLeave={(e) => {
                        if (!isActive) e.currentTarget.style.background = "transparent";
                        const delBtn = e.currentTarget.querySelector(".del-conv-btn");
                        if (delBtn) delBtn.style.opacity = "0";
                      }}
                    >
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: 8,
                          overflow: "hidden",
                          flex: 1,
                        }}
                      >
                        <MessageOutlined
                          style={{
                            fontSize: 13,
                            color: isActive ? "#4f46e5" : "#94a3b8",
                            flexShrink: 0,
                          }}
                        />
                        <span
                          style={{
                            whiteSpace: "nowrap",
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            fontSize: 12.5,
                          }}
                        >
                          {c.title || `Chat #${c.id}`}
                        </span>
                      </div>

                      <button
                        type="button"
                        className="del-conv-btn"
                        onClick={(e) => handleDeleteConversation(e, c.id)}
                        title="Delete chat"
                        style={{
                          opacity: isActive ? 0.7 : 0,
                          background: "transparent",
                          border: "none",
                          color: "#ef4444",
                          cursor: "pointer",
                          padding: "2px 4px",
                          borderRadius: 4,
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          transition: "opacity 0.15s ease",
                        }}
                        onMouseEnter={(e) => (e.currentTarget.style.opacity = "1")}
                      >
                        <DeleteOutlined style={{ fontSize: 13 }} />
                      </button>
                    </div>
                  );
                })
              ) : (
                <div
                  style={{
                    textAlign: "center",
                    padding: "32px 12px",
                    color: "#94a3b8",
                    fontSize: 12.5,
                  }}
                >
                  <MessageOutlined style={{ fontSize: 24, color: "#cbd5e1", marginBottom: 8 }} />
                  <div>No saved chats yet.</div>
                  <div style={{ fontSize: 11, color: "#cbd5e1", marginTop: 4 }}>
                    Start a conversation to see history here.
                  </div>
                </div>
              )}
            </div>

            {/* Sidebar Footer: Clear History */}
            {conversations.length > 0 && (
              <div
                style={{
                  padding: "10px 16px",
                  borderTop: "1px solid #edf2f7",
                  display: "flex",
                  justifyContent: "center",
                }}
              >
                <Popconfirm
                  title="Clear all chat history?"
                  description="This will permanently delete all your previous AI conversations."
                  onConfirm={handleClearAll}
                  okText="Yes, Clear All"
                  cancelText="Cancel"
                  okButtonProps={{ danger: true }}
                >
                  <button
                    type="button"
                    style={{
                      background: "transparent",
                      border: "none",
                      color: "#94a3b8",
                      fontSize: 11.5,
                      fontWeight: 600,
                      cursor: "pointer",
                      display: "flex",
                      alignItems: "center",
                      gap: 6,
                    }}
                    onMouseEnter={(e) => (e.currentTarget.style.color = "#ef4444")}
                    onMouseLeave={(e) => (e.currentTarget.style.color = "#94a3b8")}
                  >
                    <ClearOutlined /> Clear All History
                  </button>
                </Popconfirm>
              </div>
            )}
          </div>

          {/* ================= RIGHT MAIN CHAT AREA ================= */}
          <div
            style={{
              flex: 1,
              display: "flex",
              flexDirection: "column",
              height: "100%",
              overflow: "hidden",
            }}
          >
            {/* Chat Top Header */}
            <div
              style={{
                padding: "14px 20px",
                borderBottom: "1px solid #e2e8f0",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                background: "#ffffff",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                <div
                  style={{
                    width: 38,
                    height: 38,
                    borderRadius: 10,
                    background: "linear-gradient(135deg, #6366f1, #8b5cf6)",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    color: "#ffffff",
                    fontSize: 20,
                    boxShadow: "0 3px 10px rgba(99,102,241,0.25)",
                  }}
                >
                  <RobotOutlined />
                </div>
                <div>
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <h2 style={{ margin: 0, fontSize: 16, fontWeight: 800, color: "#0f172a" }}>
                      {conversationTitle}
                    </h2>
                    <Tag
                      color="purple"
                      style={{
                        borderRadius: 20,
                        padding: "1px 8px",
                        fontWeight: 600,
                        fontSize: 10.5,
                        display: "flex",
                        alignItems: "center",
                        gap: 4,
                      }}
                    >
                      <DatabaseOutlined /> MySQL Agent
                    </Tag>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 2 }}>
                    <span style={{ fontSize: 12, color: "#64748b" }}>Engine:</span>
                    <span
                      style={{
                        fontSize: 11.5,
                        fontWeight: 700,
                        color: providerColors[activeProvider] || "#6366f1",
                      }}
                    >
                      {providerLabels[activeProvider] || activeProvider} ({currentModel})
                    </span>
                  </div>
                </div>
              </div>

              <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                {canConfig && (
                  <Link href="/settings/ai-models">
                    <Button
                      icon={<SettingOutlined />}
                      size="small"
                      style={{
                        borderRadius: 8,
                        borderColor: "#6366f1",
                        color: "#6366f1",
                        fontWeight: 600,
                      }}
                    >
                      AI Models
                    </Button>
                  </Link>
                )}
              </div>
            </div>

            {/* Messages Thread Container */}
            <div
              style={{
                flex: 1,
                overflowY: "auto",
                background: "#f8fafc",
                padding: "20px 24px",
                display: "flex",
                flexDirection: "column",
                gap: 16,
              }}
            >
              {loadingMessages ? (
                <div style={{ margin: "auto", textAlign: "center", padding: "40px" }}>
                  <Spin size="large" />
                  <div style={{ marginTop: 12, color: "#64748b", fontSize: 13 }}>
                    Loading conversation messages...
                  </div>
                </div>
              ) : messages.length === 0 ? (
                <div
                  style={{
                    margin: "auto",
                    maxWidth: 620,
                    textAlign: "center",
                    padding: "24px 16px",
                  }}
                >
                  <div
                    style={{
                      width: 56,
                      height: 56,
                      borderRadius: 16,
                      background: "linear-gradient(135deg, #6366f1, #a855f7)",
                      display: "inline-flex",
                      alignItems: "center",
                      justifyContent: "center",
                      color: "#ffffff",
                      fontSize: 28,
                      marginBottom: 14,
                      boxShadow: "0 6px 18px rgba(99,102,241,0.25)",
                    }}
                  >
                    <RobotOutlined />
                  </div>
                  <h3 style={{ fontSize: 19, fontWeight: 800, color: "#0f172a", marginBottom: 6 }}>
                    How can I assist you with enterprise data today?
                  </h3>
                  <p style={{ fontSize: 13.5, color: "#64748b", lineHeight: 1.6, marginBottom: 20 }}>
                    Connected directly to your MySQL database views. Ask me about employee details, attendance trends, project deliverables, leave requests, or shift schedules.
                  </p>

                  <div style={{ textAlign: "left" }}>
                    <div
                      style={{
                        fontSize: 11.5,
                        fontWeight: 700,
                        color: "#94a3b8",
                        textTransform: "uppercase",
                        letterSpacing: 0.5,
                        marginBottom: 8,
                      }}
                    >
                      <BulbOutlined style={{ marginRight: 6 }} /> Suggested Inquiries
                    </div>
                    <div style={{ display: "flex", flexDirection: "column", gap: 7 }}>
                      {SUGGESTED_PROMPTS.map((prompt, idx) => (
                        <button
                          key={idx}
                          onClick={() => handleSend(prompt)}
                          style={{
                            textAlign: "left",
                            background: "#ffffff",
                            border: "1px solid #e2e8f0",
                            borderRadius: 10,
                            padding: "9px 14px",
                            fontSize: 13,
                            color: "#1e293b",
                            cursor: "pointer",
                            transition: "all 0.15s ease",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "space-between",
                          }}
                          onMouseEnter={(e) => {
                            e.currentTarget.style.borderColor = "#6366f1";
                            e.currentTarget.style.background = "#f5f3ff";
                          }}
                          onMouseLeave={(e) => {
                            e.currentTarget.style.borderColor = "#e2e8f0";
                            e.currentTarget.style.background = "#ffffff";
                          }}
                        >
                          <span>{prompt}</span>
                          <RightOutlined style={{ fontSize: 10, color: "#94a3b8" }} />
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              ) : (
                messages.map((m, idx) => (
                  <div
                    key={idx}
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      alignItems: m.role === "user" ? "flex-end" : "flex-start",
                      gap: 4,
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        gap: 10,
                        maxWidth: m.role === "user" ? "75%" : "88%",
                        alignItems: "flex-start",
                        flexDirection: m.role === "user" ? "row-reverse" : "row",
                      }}
                    >
                      {/* Avatar */}
                      <div
                        style={{
                          width: 32,
                          height: 32,
                          borderRadius: 8,
                          background:
                            m.role === "user"
                              ? "#2563eb"
                              : m.isError
                              ? "#ef4444"
                              : "linear-gradient(135deg, #6366f1, #8b5cf6)",
                          color: "#ffffff",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          fontSize: 16,
                          flexShrink: 0,
                        }}
                      >
                        {m.role === "user" ? <UserOutlined /> : <RobotOutlined />}
                      </div>

                      {/* Bubble Content */}
                      <div
                        style={{
                          background: m.role === "user" ? "#2563eb" : "#ffffff",
                          color: m.role === "user" ? "#ffffff" : "#0f172a",
                          borderRadius: 14,
                          padding: "12px 18px",
                          border: m.role === "user" ? "none" : "1px solid #e2e8f0",
                          boxShadow: "0 2px 6px rgba(0,0,0,0.03)",
                          fontSize: 13.5,
                          lineHeight: 1.6,
                          wordBreak: "break-word",
                        }}
                      >
                        {m.role === "user" ? (
                          <span style={{ whiteSpace: "pre-wrap" }}>{m.content}</span>
                        ) : (
                          <div>{renderFormattedContent(m.content)}</div>
                        )}
                      </div>
                    </div>

                    {/* SQL Queries Executed Accordion */}
                    {m.queries && m.queries.length > 0 && (
                      <div style={{ marginLeft: 42, maxWidth: "85%", width: "100%" }}>
                        <div
                          onClick={() => toggleQuery(idx)}
                          style={{
                            display: "inline-flex",
                            alignItems: "center",
                            gap: 6,
                            cursor: "pointer",
                            fontSize: 11.5,
                            fontWeight: 600,
                            color: "#6366f1",
                            background: "#e0e7ff",
                            padding: "3px 10px",
                            borderRadius: 6,
                            userSelect: "none",
                            marginTop: 4,
                          }}
                        >
                          <CodeOutlined />
                          <span>
                            Executed SQL ({m.queries.length}{" "}
                            {m.queries.length === 1 ? "query" : "queries"})
                          </span>
                          {expandedQueries[idx] ? (
                            <DownOutlined style={{ fontSize: 9 }} />
                          ) : (
                            <RightOutlined style={{ fontSize: 9 }} />
                          )}
                        </div>

                        {expandedQueries[idx] && (
                          <div
                            style={{
                              background: "#0f172a",
                              borderRadius: 10,
                              padding: "12px 14px",
                              marginTop: 8,
                              display: "flex",
                              flexDirection: "column",
                              gap: 10,
                              boxShadow: "0 4px 12px rgba(0,0,0,0.15)",
                            }}
                          >
                            {m.queries.map((q, qIdx) => (
                              <div key={qIdx} style={{ position: "relative" }}>
                                <div
                                  style={{
                                    display: "flex",
                                    justifyContent: "space-between",
                                    alignItems: "center",
                                    marginBottom: 4,
                                  }}
                                >
                                  <span
                                    style={{
                                      fontSize: 10,
                                      color: "#64748b",
                                      textTransform: "uppercase",
                                      fontWeight: 700,
                                    }}
                                  >
                                    Query #{qIdx + 1}
                                  </span>
                                  <Button
                                    type="text"
                                    size="small"
                                    icon={
                                      copiedIndex === `${idx}-${qIdx}` ? (
                                        <CheckOutlined style={{ color: "#4ade80" }} />
                                      ) : (
                                        <CopyOutlined style={{ color: "#94a3b8" }} />
                                      )
                                    }
                                    onClick={() => copyToClipboard(q, `${idx}-${qIdx}`)}
                                    style={{ padding: "0 4px", height: 22 }}
                                  >
                                    <span
                                      style={{
                                        color:
                                          copiedIndex === `${idx}-${qIdx}`
                                            ? "#4ade80"
                                            : "#94a3b8",
                                        fontSize: 11,
                                      }}
                                    >
                                      {copiedIndex === `${idx}-${qIdx}` ? "Copied" : "Copy"}
                                    </span>
                                  </Button>
                                </div>
                                <pre
                                  style={{
                                    margin: 0,
                                    background: "#1e293b",
                                    color: "#38bdf8",
                                    padding: "8px 12px",
                                    borderRadius: 6,
                                    fontSize: 11.5,
                                    fontFamily: "Consolas, Menlo, Monaco, monospace",
                                    overflowX: "auto",
                                    whiteSpace: "pre-wrap",
                                    wordBreak: "break-all",
                                  }}
                                >
                                  {q}
                                </pre>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}

                    {/* Timestamp */}
                    <span
                      style={{
                        fontSize: 10,
                        color: "#94a3b8",
                        marginLeft: m.role === "user" ? 0 : 42,
                        marginRight: m.role === "user" ? 42 : 0,
                      }}
                    >
                      {m.timestamp || ""}
                    </span>
                  </div>
                ))
              )}

              {/* Loading Indicator */}
              {loading && (
                <div style={{ display: "flex", gap: 10, alignItems: "center", paddingLeft: 4 }}>
                  <div
                    style={{
                      width: 32,
                      height: 32,
                      borderRadius: 8,
                      background: "linear-gradient(135deg, #6366f1, #8b5cf6)",
                      color: "#ffffff",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      fontSize: 16,
                    }}
                  >
                    <RobotOutlined />
                  </div>
                  <div
                    style={{
                      background: "#ffffff",
                      borderRadius: 14,
                      padding: "10px 16px",
                      border: "1px solid #e2e8f0",
                      display: "flex",
                      alignItems: "center",
                      gap: 10,
                    }}
                  >
                    <Spin size="small" />
                    <span style={{ fontSize: 13, color: "#64748b" }}>
                      Autonomous Agent is inspecting schema and querying database views...
                    </span>
                  </div>
                </div>
              )}

              <div ref={messagesEndRef} />
            </div>

            {/* Chat Bottom Input Bar */}
            <div
              style={{
                background: "#ffffff",
                borderTop: "1px solid #e2e8f0",
                padding: "12px 18px",
              }}
            >
              <div
                style={{
                  display: "flex",
                  gap: 10,
                  alignItems: "center",
                  background: "#f8fafc",
                  border: "1px solid #e2e8f0",
                  borderRadius: 12,
                  padding: "4px 6px 4px 14px",
                  transition: "border-color 0.2s ease",
                }}
              >
                <input
                  ref={inputRef}
                  type="text"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={handleKeyDown}
                  disabled={loading}
                  placeholder="Ask anything about enterprise staff, attendance, leaves, projects, or shifts..."
                  style={{
                    flex: 1,
                    border: "none",
                    outline: "none",
                    fontSize: 13.5,
                    color: "#0f172a",
                    background: "transparent",
                    padding: "8px 0",
                  }}
                />

                {/* Send Button: High Contrast, Crisp Pure White Text & Icon */}
                <button
                  type="button"
                  disabled={loading || !input.trim()}
                  onClick={() => handleSend()}
                  style={{
                    background: !input.trim() ? "#818cf8" : "#4f46e5",
                    color: "#ffffff",
                    border: "none",
                    borderRadius: 9,
                    height: 38,
                    padding: "0 18px",
                    display: "flex",
                    alignItems: "center",
                    gap: 7,
                    cursor: loading || !input.trim() ? "not-allowed" : "pointer",
                    boxShadow: "0 2px 8px rgba(79, 70, 229, 0.25)",
                    transition: "all 0.15s ease",
                    opacity: 1,
                  }}
                  onMouseEnter={(e) => {
                    if (input.trim() && !loading) {
                      e.currentTarget.style.background = "#4338ca";
                    }
                  }}
                  onMouseLeave={(e) => {
                    if (input.trim() && !loading) {
                      e.currentTarget.style.background = "#4f46e5";
                    }
                  }}
                >
                  <SendOutlined style={{ color: "#ffffff", fontSize: 14 }} />
                  <span
                    style={{
                      color: "#ffffff",
                      fontWeight: 700,
                      fontSize: 13.5,
                      letterSpacing: "0.2px",
                    }}
                  >
                    Send
                  </span>
                </button>
              </div>

              <div
                style={{
                  fontSize: 11,
                  color: "#94a3b8",
                  marginTop: 6,
                  display: "flex",
                  justifyContent: "space-between",
                  paddingLeft: 4,
                  paddingRight: 4,
                }}
              >
                <span>Press Enter to send. Safe read-only MySQL queries.</span>
                <span>Security: Multi-layer SQL validation & MariaDB views</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </>
  );
};

export default AiAssistantIndex;
