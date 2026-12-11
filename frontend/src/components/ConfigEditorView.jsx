import React, { useState } from "react";
import PlanDocumentRenderer from "./PlanDocumentRenderer";
import {
  CopyIcon,
  DownloadIcon,
  CheckIcon,
  ShieldCheckIcon,
  CodeFileIcon,
  PlayIcon,
} from "./Icons";

export default function ConfigEditorView({
  configurations,
  selectedDevice,
  setSelectedDevice,
  plan,
  validationResult,
  activeDocumentTab = "config", // "plan" | "config" | "subnets" | "validation"
  setActiveDocumentTab,
  implementationPlan,
  setImplementationPlan,
  planStatus,
  onProceedPlan,
  onApplyPlanSuggestion,
  onSavePlanEdits,
}) {
  const [copied, setCopied] = useState(false);
  const [internalTab, setInternalTab] = useState(implementationPlan ? "plan" : "config");
  const [inlineSuggestion, setInlineSuggestion] = useState("");
  const [isSavingPlan, setIsSavingPlan] = useState(false);

  const currentTab = setActiveDocumentTab ? activeDocumentTab : internalTab;
  const setTab = setActiveDocumentTab || setInternalTab;

  const deviceList = configurations ? Object.keys(configurations) : [];
  const actualConfigText =
    configurations && selectedDevice && configurations[selectedDevice]
      ? configurations[selectedDevice]
      : configurations && deviceList.length > 0
      ? configurations[deviceList[0]]
      : "";

  const hasConfigContent = Boolean(actualConfigText && actualConfigText.trim().length > 0);
  const hasPlanContent = Boolean(implementationPlan && implementationPlan.trim().length > 0);
  const canCopyOrDownload =
    currentTab === "plan"
      ? hasPlanContent
      : currentTab === "config"
      ? hasConfigContent
      : false;

  const currentConfigText = actualConfigText || "! No Cisco configuration generated yet.";

  const handleCopy = async () => {
    if (!canCopyOrDownload) return;
    try {
      const textToCopy = currentTab === "plan" ? (implementationPlan || "") : actualConfigText;
      if (!textToCopy.trim()) return;
      await navigator.clipboard.writeText(textToCopy);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      console.error(err);
    }
  };

  const handleDownload = () => {
    if (!canCopyOrDownload) return;
    const textToDownload = currentTab === "plan" ? (implementationPlan || "") : actualConfigText;
    if (!textToDownload.trim()) return;
    const filename = currentTab === "plan" ? "implementation_plan.md" : `${selectedDevice || "cisco_configuration"}.cfg`;
    const blob = new Blob([textToDownload], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleSuggestionSubmit = (e) => {
    e.preventDefault();
    if (!inlineSuggestion.trim() || !onApplyPlanSuggestion) return;
    onApplyPlanSuggestion(inlineSuggestion);
    setInlineSuggestion("");
  };

  const handleSavePlan = () => {
    if (onSavePlanEdits && implementationPlan) {
      setIsSavingPlan(true);
      onSavePlanEdits(implementationPlan);
      setTimeout(() => setIsSavingPlan(false), 1200);
    }
  };

  // Syntax highlighting helper for Cisco IOS commands
  const renderSyntaxHighlightedCode = (text) => {
    const lines = text.split("\n");
    return lines.map((line, index) => {
      let lineClass = "ag-code-line";
      const trimmed = line.trim();

      if (trimmed.startsWith("!")) {
        lineClass += " comment";
      } else if (
        trimmed.startsWith("interface") ||
        trimmed.startsWith("router ospf") ||
        trimmed.startsWith("vlan") ||
        trimmed.startsWith("hostname")
      ) {
        lineClass += " section-head";
      } else if (
        trimmed.startsWith("ip address") ||
        trimmed.startsWith("network") ||
        trimmed.startsWith("nat") ||
        trimmed.startsWith("switchport")
      ) {
        lineClass += " keyword";
      } else if (trimmed.startsWith("no shutdown") || trimmed.startsWith("permit")) {
        lineClass += " positive";
      } else if (trimmed.startsWith("shutdown") || trimmed.startsWith("deny")) {
        lineClass += " negative";
      }

      return (
        <div key={index} className={lineClass}>
          <span className="ag-line-num">{index + 1}</span>
          <span className="ag-line-content">{line || " "}</span>
        </div>
      );
    });
  };

  return (
    <div className="ag-config-editor-view">
      {/* Top Document / File Tabs */}
      <div className="ag-editor-top-bar">
        <div className="ag-doc-tabs">
          {/* Implementation Plan Tab */}
          {implementationPlan && (
            <button
              className={`ag-doc-tab ${currentTab === "plan" ? "active" : ""}`}
              onClick={() => setTab("plan")}
            >
              <CodeFileIcon size={12} />
              <span>implementation_plan.md</span>
              {planStatus === "awaiting_approval" && (
                <span className="ag-mini-badge amber">REVIEW</span>
              )}
              {planStatus === "completed" && (
                <span className="ag-mini-badge green">APPROVED</span>
              )}
            </button>
          )}

          {/* Device Tabs */}
          {deviceList.map((dev) => (
            <button
              key={dev}
              className={`ag-doc-tab ${currentTab === "config" && selectedDevice === dev ? "active" : ""}`}
              onClick={() => {
                setTab("config");
                setSelectedDevice(dev);
              }}
            >
              <CodeFileIcon size={12} />
              <span>{dev}.cfg</span>
            </button>
          ))}

          {/* Special Table tabs */}
          <button
            className={`ag-doc-tab special ${currentTab === "subnets" ? "active" : ""}`}
            onClick={() => setTab("subnets")}
          >
            <CodeFileIcon size={12} />
            <span>IPandVLANplanner.md</span>
          </button>

          <button
            className={`ag-doc-tab special ${currentTab === "validation" ? "active" : ""}`}
            onClick={() => setTab("validation")}
          >
            <ShieldCheckIcon size={12} />
            <span>Validation Report</span>
            {validationResult?.valid && <span className="ag-mini-badge green">PASS</span>}
          </button>
        </div>

        {/* Action Buttons */}
        <div className="ag-editor-actions">
          {canCopyOrDownload && (
            <>
              <button
                className="ag-editor-btn"
                onClick={handleCopy}
                title="Copy code to clipboard"
              >
                {copied ? <CheckIcon size={13} /> : <CopyIcon size={13} />}
                <span>{copied ? "Copied" : "Copy"}</span>
              </button>

              <button
                className="ag-editor-btn primary"
                onClick={handleDownload}
                title="Download file"
              >
                <DownloadIcon size={13} />
                <span>Download</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Editor Content Area */}
      <div className="ag-editor-body">
        {/* IMPLEMENTATION PLAN VIEW */}
        {currentTab === "plan" && (
          <div className="ag-plan-editor-container">
            {/* Plan Status Banner */}
            <div className="ag-plan-banner">
              <div className="ag-plan-banner-left">
                <span className="ag-plan-filename">
                  <CodeFileIcon size={14} />
                  implementation_plan.md
                </span>
                {planStatus === "awaiting_approval" && (
                  <span className="ag-mini-badge amber">Awaiting Human Approval</span>
                )}
                {planStatus === "completed" && (
                  <span className="ag-mini-badge green">Approved & Implemented</span>
                )}
              </div>
              <div className="ag-plan-banner-actions">
                {planStatus === "awaiting_approval" && (
                  <button
                    className="ag-proceed-btn"
                    onClick={onProceedPlan}
                    title="Approve and proceed with this implementation plan"
                  >
                    <PlayIcon size={12} />
                    <span>Proceed</span>
                  </button>
                )}
              </div>
            </div>

            {/* Inline Suggestion & Command Box */}
            <form className="ag-suggestion-bar" onSubmit={handleSuggestionSubmit}>
              <input
                type="text"
                className="ag-suggestion-input"
                placeholder="Type an inline suggestion or command to enhance the plan (e.g. 'Add a Guest Wi-Fi VLAN with 100 users')..."
                value={inlineSuggestion}
                onChange={(e) => setInlineSuggestion(e.target.value)}
              />
              <button
                type="submit"
                className="ag-apply-suggestion-btn"
                disabled={!inlineSuggestion.trim()}
              >
                Apply Suggestion
              </button>
            </form>

            {/* Clean Structured Plan Document Canvas (Document Only) */}
            <div className="ag-plan-canvas">
              <PlanDocumentRenderer content={implementationPlan || ""} />
            </div>
          </div>
        )}

        {currentTab === "config" && (
          hasConfigContent ? (
            <div className="ag-code-canvas">
              <div className="ag-code-container">
                {renderSyntaxHighlightedCode(actualConfigText)}
              </div>
            </div>
          ) : (
            <div className="ag-empty-canvas">
              <div className="ag-empty-icon">📄</div>
              <h3>Configuration Editor</h3>
              <p>No configuration files generated yet. Prompt the Agent on the right to synthesize architecture.</p>
            </div>
          )
        )}

        {currentTab === "subnets" && (
          <div className="ag-table-view-container">
            <div className="ag-table-section">
              <h3>VLAN & Segmentation Matrix</h3>
              <table className="ag-data-table">
                <thead>
                  <tr>
                    <th>VLAN ID</th>
                    <th>Name</th>
                    <th>Department / Purpose</th>
                    <th>Users</th>
                  </tr>
                </thead>
                <tbody>
                  {plan?.vlans?.map((vlan) => (
                    <tr key={vlan.vlan_id}>
                      <td>
                        <span className="ag-vlan-tag">{vlan.vlan_id}</span>
                      </td>
                      <td>
                        <strong>{vlan.name}</strong>
                      </td>
                      <td>{vlan.purpose}</td>
                      <td>{vlan.estimated_users}</td>
                    </tr>
                  ))}
                  {(!plan?.vlans || plan.vlans.length === 0) && (
                    <tr>
                      <td colSpan={4} className="ag-empty-td">
                        No VLAN data generated yet. Review implementation_plan.md and click "Proceed" to finalize and create the VLAN & Segmentation matrix.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            <div className="ag-table-section">
              <h3>IP Addressing & Subnet Architecture</h3>
              <table className="ag-data-table">
                <thead>
                  <tr>
                    <th>VLAN</th>
                    <th>Network CIDR</th>
                    <th>Default Gateway</th>
                    <th>Subnet Mask</th>
                    <th>DHCP Allocation</th>
                  </tr>
                </thead>
                <tbody>
                  {plan?.ip_networks?.map((net, idx) => (
                    <tr key={idx}>
                      <td>
                        <span className="ag-vlan-tag">{net.vlan_id}</span>
                      </td>
                      <td>
                        <code>{net.network}</code>
                      </td>
                      <td>
                        <code>{net.gateway}</code>
                      </td>
                      <td>{net.subnet_mask || "255.255.255.0"}</td>
                      <td>
                        <span className="ag-dhcp-pill">
                          {net.dhcp_pool || "Relayed Pool"}
                        </span>
                      </td>
                    </tr>
                  ))}
                  {(!plan?.ip_networks || plan.ip_networks.length === 0) && (
                    <tr>
                      <td colSpan={5} className="ag-empty-td">
                        No IP subnet architecture generated yet. Review implementation_plan.md and click "Proceed" to finalize and create the IP addressing tables.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {currentTab === "validation" && (
          <div className="ag-validation-view-container">
            {validationResult ? (
              <div className="ag-val-card">
                <div
                  className={`ag-val-status-banner ${
                    validationResult.valid ? "passed" : "failed"
                  }`}
                >
                  <div className="ag-val-icon">
                    {validationResult.valid ? "✓" : "✗"}
                  </div>
                  <div>
                    <h4>
                      {validationResult.valid
                        ? "Configuration Validation: PASSED"
                        : "Validation Found Warnings"}
                    </h4>
                    <p>{validationResult.summary}</p>
                  </div>
                </div>

                <div className="ag-val-checks-grid">
                  {Object.entries(validationResult.checks || {}).map(
                    ([check, status]) => (
                      <div key={check} className="ag-val-check-row">
                        <span className="ag-check-title">
                          {check.replace(/_/g, " ").toUpperCase()}
                        </span>
                        <span
                          className={`ag-check-status-badge ${
                            status === "PASS" ? "pass" : "fail"
                          }`}
                        >
                          {status}
                        </span>
                      </div>
                    )
                  )}
                </div>

                {validationResult.details?.length > 0 && (
                  <div className="ag-val-details-list">
                    <h5>Automated Audit Details</h5>
                    <ul>
                      {validationResult.details.map((item, idx) => (
                        <li key={idx}>{item}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            ) : (
              <div className="ag-empty-canvas">
                <div className="ag-empty-icon">🛡️</div>
                <h3>Automated Architecture Audit</h3>
                <p>Run validation to verify VLAN consistency, OSPF areas, and syntax.</p>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
