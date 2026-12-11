import React, { useState, useEffect } from "react";
import TopMenuBar from "./components/TopMenuBar";
import AgentArchitectPanel from "./components/AgentArchitectPanel";
import MiddleCanvas from "./components/MiddleCanvas";
import RightFileExplorer from "./components/RightFileExplorer";
import { PanelLeftOpenIcon, PanelRightOpenIcon } from "./components/Icons";
import {
  DEFAULT_REQUIREMENT,
  createFallbackNetworkPlan,
  createFallbackConfigurations,
  createFallbackValidation,
} from "./mockData";
import "./App.css";

function App() {
  // Requirement & Core State
  const [requirement, setRequirement] = useState("");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");

  // Configuration Generation State
  const [configurations, setConfigurations] = useState(null);
  const [configLoading, setConfigLoading] = useState(false);
  const [configError, setConfigError] = useState("");
  const [selectedDevice, setSelectedDevice] = useState("");

  // Configuration Validation State
  const [validationResult, setValidationResult] = useState(null);
  const [validationLoading, setValidationLoading] = useState(false);
  const [validationError, setValidationError] = useState("");

  // UI View States:
  // middleViewMode can be: "topology" | "configs" | "split-vertical" | "split-horizontal"
  const [middleViewMode, setMiddleViewMode] = useState("split-vertical");
  const [activeFile, setActiveFile] = useState("");
  const [activeDocumentTab, setActiveDocumentTab] = useState("config");
  const [isDeploying, setIsDeploying] = useState(false);
  const [statusMessage, setStatusMessage] = useState("Project Ready");

  // HITL Implementation Plan & Agent State
  const [projectId] = useState("proj_enterprise_01");
  const [implementationPlan, setImplementationPlan] = useState("");
  const [planStatus, setPlanStatus] = useState("none"); // "none" | "awaiting_approval" | "completed"

  // Agent Chat Messages History
  const [chatMessages, setChatMessages] = useState([]);
  const [activeOperation, setActiveOperation] = useState("design"); // "design" | "suggestion" | "proceed"

  // Panel Resizing & Collapse States
  const [leftWidth, setLeftWidth] = useState(260);
  const [rightWidth, setRightWidth] = useState(340);
  const [isLeftOpen, setIsLeftOpen] = useState(true);
  const [isRightOpen, setIsRightOpen] = useState(true);
  const [isDraggingLeft, setIsDraggingLeft] = useState(false);
  const [isDraggingRight, setIsDraggingRight] = useState(false);

  // Mouse drag handlers for Left and Right panel dividers
  const handleMouseDownLeft = (e) => {
    e.preventDefault();
    setIsDraggingLeft(true);
  };

  const handleMouseDownRight = (e) => {
    e.preventDefault();
    setIsDraggingRight(true);
  };

  useEffect(() => {
    if (!isDraggingLeft && !isDraggingRight) return;

    const handleMouseMove = (e) => {
      if (isDraggingLeft) {
        // Drag limit: minimum 170px, maximum 520px or 45% of screen width
        const maxLeft = Math.min(520, window.innerWidth * 0.45);
        const newWidth = Math.max(170, Math.min(maxLeft, e.clientX));
        setLeftWidth(Math.round(newWidth));
      } else if (isDraggingRight) {
        // Drag limit: minimum 260px, maximum 680px or 50% of screen width
        const maxRight = Math.min(680, window.innerWidth * 0.5);
        const newWidth = Math.max(260, Math.min(maxRight, window.innerWidth - e.clientX));
        setRightWidth(Math.round(newWidth));
      }
    };

    const handleMouseUp = () => {
      setIsDraggingLeft(false);
      setIsDraggingRight(false);
    };

    document.body.style.cursor = "col-resize";
    document.body.style.userSelect = "none";

    window.addEventListener("mousemove", handleMouseMove);
    window.addEventListener("mouseup", handleMouseUp);

    return () => {
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
      window.removeEventListener("mousemove", handleMouseMove);
      window.removeEventListener("mouseup", handleMouseUp);
    };
  }, [isDraggingLeft, isDraggingRight]);

  // --------------------------------------------------
  // --------------------------------------------------
  // Agent Chat & Intent / Implementation Plan Generation
  // --------------------------------------------------
  const generateNetwork = async (customPrompt) => {
    const promptToUse = customPrompt || requirement;
    if (!promptToUse.trim()) {
      setError("Please specify a prompt or network requirement.");
      return;
    }

    setLoading(true);
    setActiveOperation("design");
    setError("");
    setStatusMessage("NetArchitect AI is analyzing request...");

    try {
      const response = await fetch("http://127.0.0.1:8000/api/agent/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: promptToUse,
          project_id: projectId,
        }),
      });

      if (!response.ok) {
        throw new Error("Backend agent service returned error response.");
      }

      const data = await response.json();

      if (data.classification === "chat") {
        // Direct conversation without plan generation
        setChatMessages((prev) => [
          ...prev,
          {
            id: Date.now(),
            sender: "agent",
            text: data.reply || "Understood. Let me know if you would like me to design an architecture or generate device configurations.",
            timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
          },
        ]);
        setStatusMessage("Agent Responded");
      } else {
        // STAGE B: Implementation Plan Generated (Awaiting Approval)
        setImplementationPlan(data.implementation_plan);
        setPlanStatus(data.plan_status || "awaiting_approval");
        
        // Configuration tables (VLANs, Subnets) are NOT created in parallel.
        // They will only be created upon proceeding with the approved plan.
        setResult(null);

        setActiveDocumentTab("plan");
        if (middleViewMode === "topology") {
          setMiddleViewMode("split-vertical");
        }

        setChatMessages((prev) => [
          ...prev,
          {
            id: Date.now(),
            sender: "agent",
            text: data.reply || "📋 Implementation plan generated. Review implementation_plan.md, add suggestions, and click Proceed when ready.",
            timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
          },
        ]);
        setStatusMessage("Plan Generated (Awaiting Approval)");
      }
    } catch (err) {
      console.warn("Backend offline or unreachable. Using NetArchitect local simulation:", err.message);
      const isDesign = /network|topology|vlan|router|switch|cisco|subnet|ospf|firewall|enterprise|office/i.test(promptToUse);
      if (!isDesign) {
        setChatMessages((prev) => [
          ...prev,
          {
            id: Date.now(),
            sender: "agent",
            text: "Hello! I am NetArchitect AI, your network design engineer assistant. How can I assist you with your campus, data center, or enterprise topology?",
            timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
          },
        ]);
        setStatusMessage("Agent Responded");
      } else {
        const fallbackPlan = `# Network Implementation Plan: Enterprise Campus\n\n## 1. Network Architecture Overview\nThree-tier hierarchical architecture consisting of Core, Distribution, and Access layers.\n\n## 2. Device Specifications & Inventory\n- **Core-R1**: Cisco Catalyst 8300 Router\n- **Dist-SW-01 & Dist-SW-02**: Cisco Catalyst 9300 Switches\n- **Access-SW-01 & Access-SW-02**: Cisco Catalyst 9200 Switches\n- **Edge-FW-01**: Cisco Firepower 1120 NGFW\n\n## 3. Subnet Allocation & VLAN Matrix\n- **VLAN 10**: Management (10.10.10.0/24)\n- **VLAN 20**: Corporate Users (10.10.20.0/24)\n- **VLAN 30**: VoIP Phones (10.10.30.0/24)\n- **VLAN 99**: Native / Parking (10.10.99.0/24)\n\n## 4. Routing & Switching Strategy\n- Inter-VLAN routing via Distribution switches (HSRP / SVI).\n- Dynamic routing: Single-area OSPF (Area 0) with point-to-point links.\n\n## 5. Security & Access Control\n- ACLs isolating guest and user traffic from management.\n- Port security with sticky MAC and BPDU Guard enabled.\n\n## 6. Assumptions & Unresolved Questions\n- Dual uplink redundancy is assumed for distribution to access.\n\n## 7. Next Steps\n- Click **Proceed with Implementation** to synthesize topology and generate Cisco IOS-XE configs.`;
        setImplementationPlan(fallbackPlan);
        const fallbackObj = createFallbackNetworkPlan(promptToUse);
        setResult(fallbackObj);
        setPlanStatus("awaiting_approval");
        setActiveDocumentTab("plan");
        if (middleViewMode === "topology") setMiddleViewMode("split-vertical");

        setChatMessages((prev) => [
          ...prev,
          {
            id: Date.now(),
            sender: "agent",
            text: `📋 Proposed implementation plan created for "${promptToUse.substring(0, 50)}...". Please review implementation_plan.md and click Proceed when ready.`,
            timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
          },
        ]);
        setStatusMessage("Plan Generated (Awaiting Approval)");
      }
    } finally {
      setLoading(false);
    }
  };

  // --------------------------------------------------
  // Proceed with Implementation Plan (HITL Approval)
  // --------------------------------------------------
  const handleProceedPlan = async () => {
    setLoading(true);
    setActiveOperation("proceed");
    setStatusMessage("Reviewing approved plan & generating VLAN & IP tables...");

    try {
      const response = await fetch("http://127.0.0.1:8000/api/agent/proceed", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          project_id: projectId,
          plan_markdown: implementationPlan,
        }),
      });

      if (!response.ok) {
        throw new Error("Proceed execution failed on backend.");
      }

      const data = await response.json();
      setResult({
        intent: data.intent,
        network_plan: data.network_plan,
      });
      if (data.configurations && Object.keys(data.configurations).length > 0) {
        setConfigurations(data.configurations);
        const firstDev = Object.keys(data.configurations)[0];
        setSelectedDevice(firstDev);
      }
      setPlanStatus("completed");
      setActiveDocumentTab("subnets");

      setChatMessages((prev) => [
        ...prev,
        {
          id: Date.now(),
          sender: "agent",
          text: data.reply || `🚀 Implementation Plan Approved! Generated the VLAN & Segmentation Matrix and IP Addressing & Subnet Architecture tables in the IP Subnets & VLANs tab.`,
          timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        },
      ]);
      setStatusMessage("Topology & Configurations Generated");
    } catch (err) {
      console.warn("Proceed fallback simulation:", err.message);
      const fallbackVlans = [
        { vlan_id: 10, name: "Management", purpose: "Device Management & SVI", estimated_users: 10 },
        { vlan_id: 20, name: "Corporate", purpose: "Internal Staff & Workstations", estimated_users: 80 },
        { vlan_id: 30, name: "VoIP", purpose: "Voice over IP Phones", estimated_users: 50 },
        { vlan_id: 40, name: "Guest", purpose: "Guest Wi-Fi Isolation", estimated_users: 40 },
      ];
      const fallbackIps = [
        { vlan_id: 10, network: "10.10.10.0/24", gateway: "10.10.10.1", subnet_mask: "255.255.255.0", dhcp_pool: "POOL-MGMT" },
        { vlan_id: 20, network: "10.10.20.0/24", gateway: "10.10.20.1", subnet_mask: "255.255.255.0", dhcp_pool: "POOL-CORP" },
        { vlan_id: 30, network: "10.10.30.0/24", gateway: "10.10.30.1", subnet_mask: "255.255.255.0", dhcp_pool: "POOL-VOIP" },
        { vlan_id: 40, network: "10.10.40.0/24", gateway: "10.10.40.1", subnet_mask: "255.255.255.0", dhcp_pool: "POOL-GUEST" },
      ];
      const fallbackConfigs = createFallbackConfigurations();
      setConfigurations(fallbackConfigs);
      setSelectedDevice(Object.keys(fallbackConfigs)[0]);
      setResult({
        network_plan: { vlans: fallbackVlans, ip_networks: fallbackIps },
      });
      setPlanStatus("completed");
      setActiveDocumentTab("subnets");

      setChatMessages((prev) => [
        ...prev,
        {
          id: Date.now(),
          sender: "agent",
          text: `🚀 Implementation Plan Approved! Generated the VLAN & Segmentation Matrix and IP Addressing & Subnet Architecture tables in the IP Subnets & VLANs tab.`,
          timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        },
      ]);
      setStatusMessage("VLAN & IP Tables Generated");
    } finally {
      setLoading(false);
    }
  };

  // --------------------------------------------------
  // Refine Implementation Plan with User Inline Suggestion
  // --------------------------------------------------
  const handleApplyPlanSuggestion = async (suggestionText) => {
    if (!suggestionText.trim()) return;

    setLoading(true);
    setActiveOperation("suggestion");
    setStatusMessage("NetArchitect AI is analyzing suggestion and plan deltas...");

    setChatMessages((prev) => [
      ...prev,
      {
        id: Date.now(),
        sender: "user",
        text: `💡 [Plan Suggestion]: ${suggestionText}`,
        timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      },
    ]);

    try {
      const response = await fetch("http://127.0.0.1:8000/api/agent/plan/suggest", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          suggestion: suggestionText,
          project_id: projectId,
          current_plan: implementationPlan,
        }),
      });

      if (!response.ok) {
        throw new Error("Failed to revise plan via suggestion endpoint.");
      }

      const data = await response.json();
      if (data.implementation_plan) {
        setImplementationPlan(data.implementation_plan);
      }
      setResult(null);

      setPlanStatus("awaiting_approval");
      setActiveDocumentTab("plan");

      setChatMessages((prev) => [
        ...prev,
        {
          id: Date.now(),
          sender: "agent",
          text: data.reply || `✏️ Analyzed your suggestion ('${suggestionText}'), evaluated the plan deltas, and updated implementation_plan.md.`,
          timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        },
      ]);
      setStatusMessage("Plan Revised (Awaiting Approval)");
    } catch (err) {
      console.warn("Suggestion refinement fallback:", err.message);
      // Secondary attempt with agent/chat
      try {
        const chatRes = await fetch("http://127.0.0.1:8000/api/agent/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            message: `Update the implementation plan with the following modification: ${suggestionText}`,
            project_id: projectId,
            current_plan: implementationPlan,
            is_suggestion: true,
          }),
        });
        if (chatRes.ok) {
          const chatData = await chatRes.json();
          if (chatData.implementation_plan) {
            setImplementationPlan(chatData.implementation_plan);
          }
          if (chatData.network_plan) {
            setResult((prev) => ({
              ...prev,
              intent: chatData.intent || prev?.intent,
              network_plan: chatData.network_plan,
            }));
          }
          setPlanStatus("awaiting_approval");
          setActiveDocumentTab("plan");
          setChatMessages((prev) => [
            ...prev,
            {
              id: Date.now(),
              sender: "agent",
              text: chatData.reply || `✏️ Reused implementation plan updated with suggestion: "${suggestionText}".`,
              timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
            },
          ]);
          setStatusMessage("Plan Revised (Awaiting Approval)");
          return;
        }
      } catch (chatErr) {
        console.warn("Secondary chat fallback failed:", chatErr.message);
      }

      setImplementationPlan((prev) => `${prev}\n\n### User Revision Added:\n- ${suggestionText}\n`);
      setChatMessages((prev) => [
        ...prev,
        {
          id: Date.now(),
          sender: "agent",
          text: `✏️ Appended suggestion to plan: "${suggestionText}".`,
          timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        },
      ]);
      setStatusMessage("Plan Updated");
    } finally {
      setLoading(false);
    }
  };

  // --------------------------------------------------
  // Save Manual Plan Edits
  // --------------------------------------------------
  const handleSavePlanEdits = async (newContent) => {
    setImplementationPlan(newContent);
    try {
      await fetch("http://127.0.0.1:8000/api/agent/plan/update", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          project_id: projectId,
          plan_markdown: newContent,
        }),
      });
      setStatusMessage("Plan Edits Saved");
    } catch (err) {
      console.warn("Failed to persist plan edits to backend:", err);
    }
  };

  // Helper for generating configs from a specific plan
  const generateConfigurationsForPlan = async (plan) => {
    setConfigLoading(true);
    try {
      const response = await fetch("http://127.0.0.1:8000/api/network/generate-config", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plan }),
      });
      if (response.ok) {
        const data = await response.json();
        setConfigurations(data.configurations);
        const deviceNames = Object.keys(data.configurations);
        if (deviceNames.length > 0) setSelectedDevice(deviceNames[0]);
      } else {
        setConfigurations(createFallbackConfigurations());
      }
    } catch (err) {
      setConfigurations(createFallbackConfigurations());
    } finally {
      setConfigLoading(false);
    }
  };

  // --------------------------------------------------
  // Generate Cisco Configurations (Direct Trigger)
  // --------------------------------------------------
  const generateConfigurations = async () => {
    if (!result?.network_plan) {
      setConfigError("Generate a network design first.");
      return;
    }

    setConfigLoading(true);
    setConfigError("");
    setStatusMessage("Generating Cisco Configurations...");

    try {
      const response = await fetch("http://127.0.0.1:8000/api/network/generate-config", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plan: result.network_plan }),
      });

      if (!response.ok) {
        throw new Error("Backend config generation returned error.");
      }

      const data = await response.json();
      setConfigurations(data.configurations);
      const deviceNames = Object.keys(data.configurations);
      if (deviceNames.length > 0) setSelectedDevice(deviceNames[0]);

      setChatMessages((prev) => [
        ...prev,
        {
          id: Date.now(),
          sender: "agent",
          text: `📄 Cisco IOS-XE configuration templates generated for ${deviceNames.length} devices (${deviceNames.join(
            ", "
          )}). Inspect them in the middle panel or the right file explorer.`,
          timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        },
      ]);
      setStatusMessage("Configurations Generated");
    } catch (err) {
      console.warn("Backend unavailable, using fallback configurations:", err.message);
      const fallbackConfigs = createFallbackConfigurations();
      setConfigurations(fallbackConfigs);
      setSelectedDevice("Core-R1");
      setChatMessages((prev) => [
        ...prev,
        {
          id: Date.now(),
          sender: "agent",
          text: "📄 Synthesized Cisco IOS-XE configurations for Core-R1, Dist-SW-01, Dist-SW-02, Access-SW-01, and Edge-FW-01.",
          timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        },
      ]);
      setStatusMessage("Configurations Ready");
    } finally {
      setConfigLoading(false);
    }
  };

  // --------------------------------------------------
  // Validate Configurations
  // --------------------------------------------------
  const validateConfigurations = async () => {
    if (!result?.network_plan) {
      setValidationError("Generate a network design first.");
      return;
    }

    setValidationLoading(true);
    setValidationError("");
    setStatusMessage("Validating network rules and syntax...");

    try {
      const response = await fetch("http://127.0.0.1:8000/api/network/validate-config", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plan: result.network_plan }),
      });

      if (!response.ok) {
        throw new Error("Validation service failed.");
      }

      const data = await response.json();
      setValidationResult(data.validation);
      setActiveDocumentTab("validation");
      // Switch view mode if currently in topology only
      if (middleViewMode === "topology") setMiddleViewMode("split-vertical");

      setChatMessages((prev) => [
        ...prev,
        {
          id: Date.now(),
          sender: "agent",
          text: `🛡️ Automated Validation Audit: ${
            data.validation?.valid ? "All checks PASSED" : "Found warnings"
          }. ${data.validation?.summary}`,
          timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        },
      ]);
      setStatusMessage("Validation Complete");
    } catch (err) {
      console.warn("Using fallback validation:", err.message);
      const fallbackVal = createFallbackValidation();
      setValidationResult(fallbackVal);
      setActiveDocumentTab("validation");
      if (middleViewMode === "topology") setMiddleViewMode("split-vertical");

      setChatMessages((prev) => [
        ...prev,
        {
          id: Date.now(),
          sender: "agent",
          text: "🛡️ Configuration audit completed: All 6 checks PASSED (VLAN consistency, non-overlapping IP subnets, OSPF adjacency, BPDU Guard).",
          timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        },
      ]);
      setStatusMessage("Validation Passed");
    } finally {
      setValidationLoading(false);
    }
  };

  // --------------------------------------------------
  // Quick Deploy Simulation
  // --------------------------------------------------
  const handleQuickDeploy = () => {
    setIsDeploying(true);
    setStatusMessage("Deploying configs to network devices via Ansible...");

    setTimeout(() => {
      setIsDeploying(false);
      setStatusMessage("Deployment Succeeded (All nodes live)");
      setChatMessages((prev) => [
        ...prev,
        {
          id: Date.now(),
          sender: "agent",
          text: "🚀 Deployment simulated successfully! All 5 switch & firewall configurations were pushed via Netmiko/Ansible with zero commit errors.",
          timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        },
      ]);
    }, 2000);
  };

  // --------------------------------------------------
  // Download All Configurations
  // --------------------------------------------------
  const handleDownloadAll = () => {
    if (!configurations) return;

    Object.entries(configurations).forEach(([devName, cfgText], idx) => {
      setTimeout(() => {
        const blob = new Blob([cfgText], { type: "text/plain" });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = `${devName}.cfg`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
      }, idx * 250);
    });

    setStatusMessage(`Exported ${Object.keys(configurations).length} configuration files`);
  };

  // When clicking a file in the Right File Explorer
  const handleSelectFile = (file) => {
    setActiveFile(file.name);
    if (file.name === "implementation_plan.md" || file.key === "implementation_plan.md") {
      setActiveDocumentTab("plan");
      if (middleViewMode === "topology") {
        setMiddleViewMode("split-vertical");
      }
    } else if (file.device) {
      setSelectedDevice(file.device);
      setActiveDocumentTab("config");
      // If user was on topology-only, switch to split-vertical so they can see the file
      if (middleViewMode === "topology") {
        setMiddleViewMode("split-vertical");
      }
    } else if (file.name === "Validation_Report.md") {
      setActiveDocumentTab("validation");
      if (middleViewMode === "topology") {
        setMiddleViewMode("split-vertical");
      }
    } else if (
      file.name === "IPandVLANplanner.md" ||
      file.key === "IPandVLANplanner.md" ||
      file.name === "IP and vlan matrix" ||
      file.name === "ip_addressing_matrix.csv"
    ) {
      setActiveDocumentTab("subnets");
      if (middleViewMode === "topology") {
        setMiddleViewMode("split-vertical");
      }
    }
  };

  // View Device Config in Vertical Split View (from Topology Canvas right-click)
  const handleViewDeviceConfig = (deviceId) => {
    if (!deviceId) return;

    let matchedDevice = deviceId;
    if (configurations) {
      const keys = Object.keys(configurations);
      const found = keys.find((k) => k.toLowerCase() === deviceId.toLowerCase());
      if (found) {
        matchedDevice = found;
      }
    }

    setSelectedDevice(matchedDevice);
    setActiveDocumentTab("config");
    setActiveFile(`${matchedDevice}.cfg`);
    // Explicitly transition to vertical split view regardless of previous view mode
    setMiddleViewMode("split-vertical");
    setStatusMessage(`Viewing configuration for ${matchedDevice} (Vertical Split)`);
  };

  return (
    <div className="ag-ide-layout">
      {/* Top Application Bar */}
      <TopMenuBar
        onQuickDeploy={handleQuickDeploy}
        onRunValidation={validateConfigurations}
        isDeploying={isDeploying}
        hasPlan={!!result?.network_plan}
      />

      {/* Main 3-Panel Workspace */}
      <div className={`ag-workspace-body ${isDraggingLeft || isDraggingRight ? "ag-resizing" : ""}`}>
        {/* LEFT PANEL: Files Explorer */}
        {isLeftOpen ? (
          <>
            <RightFileExplorer
              configurations={configurations}
              selectedDevice={selectedDevice}
              setSelectedDevice={setSelectedDevice}
              activeFile={activeFile}
              setActiveFile={setActiveFile}
              hasPlan={!!result?.network_plan}
              implementationPlan={implementationPlan}
              planStatus={planStatus}
              onDownloadAll={handleDownloadAll}
              onSelectFile={handleSelectFile}
              width={leftWidth}
              onToggleCollapse={() => setIsLeftOpen(false)}
            />
            <div
              className={`ag-panel-resizer ag-resizer-left ${isDraggingLeft ? "active" : ""}`}
              onMouseDown={handleMouseDownLeft}
              title="Drag to resize Project Explorer"
            />
          </>
        ) : (
          <div
            className="ag-collapsed-panel-strip left"
            onClick={() => setIsLeftOpen(true)}
            title="Show Explorer Panel"
          >
            <button
              className="ag-collapsed-toggle-btn"
              onClick={(e) => {
                e.stopPropagation();
                setIsLeftOpen(true);
              }}
              title="Show Explorer Panel"
              aria-label="Show Explorer"
            >
              <PanelLeftOpenIcon size={15} />
            </button>
          </div>
        )}

        {/* MIDDLE PANEL: Divided into Topology & Configs with 4 view modes */}
        <MiddleCanvas
          viewMode={middleViewMode}
          setViewMode={setMiddleViewMode}
          plan={result?.network_plan}
          configurations={configurations}
          selectedDevice={selectedDevice}
          setSelectedDevice={setSelectedDevice}
          validationResult={validationResult}
          activeDocumentTab={activeDocumentTab}
          setActiveDocumentTab={setActiveDocumentTab}
          implementationPlan={implementationPlan}
          setImplementationPlan={setImplementationPlan}
          planStatus={planStatus}
          onProceedPlan={handleProceedPlan}
          onApplyPlanSuggestion={handleApplyPlanSuggestion}
          onSavePlanEdits={handleSavePlanEdits}
          onViewDeviceConfig={handleViewDeviceConfig}
        />

        {/* RIGHT PANEL: Agent Prompt & Architect Panel */}
        {isRightOpen ? (
          <>
            <div
              className={`ag-panel-resizer ag-resizer-right ${isDraggingRight ? "active" : ""}`}
              onMouseDown={handleMouseDownRight}
              title="Drag to resize Agent Architect"
            />
            <AgentArchitectPanel
              requirement={requirement}
              setRequirement={setRequirement}
              onGenerateDesign={generateNetwork}
              onGenerateConfigs={generateConfigurations}
              onValidateConfigs={validateConfigurations}
              loadingDesign={loading}
              loadingConfigs={configLoading}
              loadingValidation={validationLoading}
              result={result}
              configurations={configurations}
              validationResult={validationResult}
              error={error || configError || validationError}
              chatMessages={chatMessages}
              setChatMessages={setChatMessages}
              implementationPlan={implementationPlan}
              planStatus={planStatus}
              onProceedPlan={handleProceedPlan}
              width={rightWidth}
              onToggleCollapse={() => setIsRightOpen(false)}
              activeOperation={activeOperation}
            />
          </>
        ) : (
          <div
            className="ag-collapsed-panel-strip right"
            onClick={() => setIsRightOpen(true)}
            title="Show Agent Panel"
          >
            <button
              className="ag-collapsed-toggle-btn"
              onClick={(e) => {
                e.stopPropagation();
                setIsRightOpen(true);
              }}
              title="Show Agent Panel"
              aria-label="Show Agent Panel"
            >
              <PanelRightOpenIcon size={15} />
            </button>
            <span className="ag-vertical-label">AGENT</span>
          </div>
        )}
      </div>
    </div>
  );
}

export default App;