import React, { useState, useRef, useEffect } from "react";
import {
  SendIcon,
  PaperclipIcon,
  RefreshCwIcon,
  PanelRightCloseIcon,
} from "./Icons";

export default function AgentArchitectPanel({
  requirement,
  setRequirement,
  onGenerateDesign,
  onGenerateConfigs,
  onValidateConfigs,
  loadingDesign,
  loadingConfigs,
  loadingValidation,
  result,
  configurations,
  validationResult,
  error,
  chatMessages,
  setChatMessages,
  implementationPlan,
  planStatus,
  onProceedPlan,
  width,
  onToggleCollapse,
  activeOperation,
}) {
  const [inputPrompt, setInputPrompt] = useState("");
  const [stageText, setStageText] = useState("Analyzing");
  const [lastPrompt, setLastPrompt] = useState(requirement || "");
  const messagesEndRef = useRef(null);
  const fileInputRef = useRef(null);

  const isNetworkCreationQuery = (queryText) => {
    if (!queryText) return false;
    const lower = queryText.toLowerCase().trim();
    if (lower.includes("[attached file:")) return true;

    const creationVerbs = [
      "design",
      "build",
      "create",
      "setup",
      "set up",
      "architect",
      "deploy",
      "implement",
      "plan",
    ];
    const networkTerms = [
      "network",
      "topology",
      "vlan",
      "vlans",
      "subnet",
      "subnets",
      "campus",
      "enterprise",
      "infrastructure",
      "datacenter",
      "data center",
      "branch",
      "office",
    ];

    const hasVerb = creationVerbs.some((v) => lower.includes(v));
    const hasTerm = networkTerms.some((t) => lower.includes(t));

    if (hasVerb && hasTerm) return true;
    if (lower.startsWith("design") || lower.startsWith("build") || lower.startsWith("create a") || lower.startsWith("setup a")) return true;

    const matchedTerms = networkTerms.filter((t) => lower.includes(t));
    if (matchedTerms.length >= 2) return true;

    return false;
  };

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    scrollToBottom();
  }, [chatMessages, loadingDesign, loadingConfigs, stageText]);

  // Dynamic status stage progression while model is computing
  useEffect(() => {
    const isLoading = loadingDesign || loadingConfigs || loadingValidation;
    if (!isLoading) {
      setStageText("Analyzing");
      return;
    }

    const op = activeOperation || "design";

    // If query is NOT for creating a network, only show "Analyzing"
    const isCreation =
      op === "proceed" ||
      op === "suggestion" ||
      isNetworkCreationQuery(lastPrompt || requirement);

    if (!isCreation) {
      setStageText("Analyzing");
      return;
    }

    let stages = [
      { delay: 0, text: "Analyzing" },
      { delay: 3500, text: "Extracting intents" },
      { delay: 8000, text: "Generating implementation plan" },
    ];

    if (op === "suggestion") {
      stages = [
        { delay: 0, text: "Analyzing" },
        { delay: 3000, text: "Extracting intents" },
        { delay: 7000, text: "Revising implementation plan" },
      ];
    } else if (op === "proceed") {
      stages = [
        { delay: 0, text: "Analyzing approved plan" },
        { delay: 3000, text: "Extracting intents" },
        { delay: 6000, text: "Creating VLAN and IP tables" },
      ];
    }

    setStageText(stages[0].text);

    const timeouts = stages.slice(1).map((s) =>
      setTimeout(() => {
        setStageText(s.text);
      }, s.delay)
    );

    return () => {
      timeouts.forEach(clearTimeout);
    };
  }, [loadingDesign, loadingConfigs, loadingValidation, activeOperation, lastPrompt, requirement]);

  const handleSendPrompt = (textToSend) => {
    const text = textToSend || inputPrompt;
    if (!text.trim()) return;

    setLastPrompt(text);

    // Add user message to chat
    const userMsg = {
      id: Date.now(),
      sender: "user",
      text: text,
      timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    };

    setChatMessages((prev) => [...prev, userMsg]);
    setInputPrompt("");

    // Update global requirement text and trigger generation
    setRequirement(text);
    onGenerateDesign(text);
  };

  const handleKeyDown = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSendPrompt();
    }
  };

  // Local file explorer file picker handler
  const handleFileSelect = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const content = event.target?.result;
      if (typeof content === "string") {
        setInputPrompt((prev) => {
          const fileTag = `[Attached File: ${file.name}]\n`;
          return prev.trim() ? `${prev}\n\n${fileTag}${content}` : `${fileTag}${content}`;
        });
      }
    };
    reader.readAsText(file);
    e.target.value = "";
  };

  return (
    <aside
      className="ag-agent-panel"
      style={{ width: width ? `${width}px` : undefined }}
    >
      {/* Hidden local file input */}
      <input
        type="file"
        ref={fileInputRef}
        style={{ display: "none" }}
        onChange={handleFileSelect}
        accept=".txt,.md,.json,.cfg,.yaml,.yml,.csv"
      />

      {/* Panel Top Header Bar with Hide Symbol Button */}
      <div className="ag-agent-header-minimal">
        <span className="ag-panel-title-clean">AGENT</span>
        {onToggleCollapse && (
          <button
            className="ag-panel-collapse-btn"
            onClick={onToggleCollapse}
            title="Hide Agent Panel"
            aria-label="Hide Agent Panel"
          >
            <PanelRightCloseIcon size={14} />
          </button>
        )}
      </div>

      {/* Chat Messages Stream */}
      <div className="ag-agent-chat-stream">
        {chatMessages.map((msg) => (
          <div
            key={msg.id}
            className={`ag-chat-bubble ${msg.sender === "user" ? "user-bubble" : "agent-bubble"}`}
          >
            <div className="ag-bubble-header">
              <span className="ag-bubble-sender">
                {msg.sender === "user" ? "You" : "NetArchitect"}
              </span>
              <span className="ag-bubble-time">{msg.timestamp}</span>
            </div>
            <div className="ag-bubble-content">{msg.text}</div>
          </div>
        ))}

        {/* Loading / Thinking Indicator with function currently being performed */}
        {(loadingDesign || loadingConfigs || loadingValidation) && (
          <div className="ag-agent-thinking">
            <div className="ag-thinking-dots">
              <span />
              <span />
              <span />
            </div>
            <span>{stageText}</span>
          </div>
        )}

        {error && (
          <div className="ag-chat-error">
            <span>⚠ {error}</span>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Prompt Input Box */}
      <div className="ag-agent-input-container">
        <textarea
          value={inputPrompt}
          onChange={(e) => setInputPrompt(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Ask anything or prompt architecture requirements..."
          className="ag-prompt-textarea"
          rows={3}
        />

        <div className="ag-input-bottom-bar">
          <div className="ag-input-tools">
            <button
              className="ag-icon-tool-btn"
              title="Browse and attach file from device"
              onClick={() => fileInputRef.current?.click()}
            >
              <PaperclipIcon size={14} />
            </button>
            <button
              className="ag-icon-tool-btn"
              title="Reset prompt"
              onClick={() => setInputPrompt("")}
            >
              <RefreshCwIcon size={13} />
            </button>
          </div>

          <div className="ag-input-right-tools">
            <span className="ag-enter-hint">Enter ↵</span>
            <button
              className="ag-send-btn"
              onClick={() => handleSendPrompt()}
              disabled={!inputPrompt.trim() && !requirement}
              title="Send to NetArchitect Agent"
            >
              <SendIcon size={14} />
            </button>
          </div>
        </div>
      </div>
    </aside>
  );
}
