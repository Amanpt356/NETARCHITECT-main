import React, { useState, useEffect, useRef } from "react";
import NetworkTopologyView from "./NetworkTopologyView";
import ConfigEditorView from "./ConfigEditorView";
import {
  TopologyIcon,
  CodeFileIcon,
  SplitVerticalIcon,
  SplitHorizontalIcon,
} from "./Icons";

export default function MiddleCanvas({
  viewMode, // "topology" | "configs" | "split-vertical" | "split-horizontal"
  setViewMode,
  plan,
  configurations,
  selectedDevice,
  setSelectedDevice,
  validationResult,
  activeDocumentTab,
  setActiveDocumentTab,
  implementationPlan,
  setImplementationPlan,
  planStatus,
  onProceedPlan,
  onApplyPlanSuggestion,
  onSavePlanEdits,
  onViewDeviceConfig,
}) {
  const [splitVerticalRatio, setSplitVerticalRatio] = useState(50);
  const [splitHorizontalRatio, setSplitHorizontalRatio] = useState(50);
  const [isDragging, setIsDragging] = useState(null); // null | "vertical" | "horizontal"
  const containerRef = useRef(null);

  useEffect(() => {
    if (!isDragging) return;

    const handleMouseMove = (e) => {
      if (!containerRef.current) return;
      const rect = containerRef.current.getBoundingClientRect();

      if (isDragging === "vertical") {
        const offsetX = e.clientX - rect.left;
        const minPx = Math.min(120, rect.width * 0.15);
        const maxPx = rect.width - minPx;
        const clampedX = Math.max(minPx, Math.min(maxPx, offsetX));
        const newRatio = (clampedX / rect.width) * 100;
        setSplitVerticalRatio(newRatio);
      } else if (isDragging === "horizontal") {
        const offsetY = e.clientY - rect.top;
        const minPx = Math.min(80, rect.height * 0.15);
        const maxPx = rect.height - minPx;
        const clampedY = Math.max(minPx, Math.min(maxPx, offsetY));
        const newRatio = (clampedY / rect.height) * 100;
        setSplitHorizontalRatio(newRatio);
      }
    };

    const handleMouseUp = () => {
      setIsDragging(null);
    };

    const cursor = isDragging === "vertical" ? "col-resize" : "row-resize";
    document.body.style.cursor = cursor;
    document.body.style.userSelect = "none";

    window.addEventListener("mousemove", handleMouseMove);
    window.addEventListener("mouseup", handleMouseUp);

    return () => {
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
      window.removeEventListener("mousemove", handleMouseMove);
      window.removeEventListener("mouseup", handleMouseUp);
    };
  }, [isDragging]);

  let topologyStyle = undefined;
  let configsStyle = undefined;

  if (viewMode === "split-vertical") {
    topologyStyle = {
      flex: `0 0 ${splitVerticalRatio}%`,
      width: `${splitVerticalRatio}%`,
      maxWidth: `${splitVerticalRatio}%`,
    };
    configsStyle = {
      flex: 1,
      minWidth: 0,
    };
  } else if (viewMode === "split-horizontal") {
    topologyStyle = {
      flex: `0 0 ${splitHorizontalRatio}%`,
      height: `${splitHorizontalRatio}%`,
      maxHeight: `${splitHorizontalRatio}%`,
    };
    configsStyle = {
      flex: 1,
      minHeight: 0,
    };
  }

  const isSplit = viewMode === "split-vertical" || viewMode === "split-horizontal";

  return (
    <main className="ag-middle-canvas-panel">
      {/* Middle Top Toolbar */}
      <div className="ag-canvas-top-toolbar">
        {/* View Title */}
        <div className="ag-canvas-breadcrumb">
          {viewMode === "topology" && (
            <span className="crumb-active ag-pane-title">
              <TopologyIcon size={14} />
              Network Topology Canvas
            </span>
          )}
          {viewMode === "configs" && (
            <span className="crumb-active ag-pane-title">
              <CodeFileIcon size={14} />
              Generated Configurations & Plans
            </span>
          )}
          {viewMode === "split-vertical" && (
            <span className="crumb-active">
              Split Vertical View
            </span>
          )}
          {viewMode === "split-horizontal" && (
            <span className="crumb-active">
              Split Horizontal View
            </span>
          )}
        </div>

        {/* The 4 View Switcher Symbol Buttons */}
        <div className="ag-canvas-mode-switcher">
          <button
            className={`ag-mode-btn ${viewMode === "topology" ? "active" : ""}`}
            onClick={() => setViewMode("topology")}
            title="Topology Only"
            aria-label="Topology Only"
          >
            <TopologyIcon size={15} />
          </button>

          <button
            className={`ag-mode-btn ${viewMode === "configs" ? "active" : ""}`}
            onClick={() => setViewMode("configs")}
            title="Configurations Only"
            aria-label="Configurations Only"
          >
            <CodeFileIcon size={15} />
          </button>

          <button
            className={`ag-mode-btn ${viewMode === "split-vertical" ? "active" : ""}`}
            onClick={() => setViewMode("split-vertical")}
            title="Split Vertically (Topology | Configs)"
            aria-label="Split Vertically"
          >
            <SplitVerticalIcon size={15} />
          </button>

          <button
            className={`ag-mode-btn ${viewMode === "split-horizontal" ? "active" : ""}`}
            onClick={() => setViewMode("split-horizontal")}
            title="Split Horizontally (Topology over Configs)"
            aria-label="Split Horizontally"
          >
            <SplitHorizontalIcon size={15} />
          </button>
        </div>
      </div>

      {/* Middle Canvas Container with Dynamic Split Classes */}
      <div
        ref={containerRef}
        className={`ag-canvas-content-wrapper mode-${viewMode} ${
          isDragging ? "is-dragging" : ""
        }`}
      >
        {/* TOPOLOGY VIEW (shown in topology, split-vertical, split-horizontal) */}
        {(viewMode === "topology" ||
          viewMode === "split-vertical" ||
          viewMode === "split-horizontal") && (
          <div className="ag-pane ag-pane-topology" style={topologyStyle}>
            {isSplit && (
              <div className="ag-pane-header">
                <span className="ag-pane-title">
                  <TopologyIcon size={13} />
                  Network Topology Canvas
                </span>
              </div>
            )}
            <div className="ag-pane-body">
              <NetworkTopologyView
                plan={plan}
                selectedDevice={selectedDevice}
                onSelectDevice={setSelectedDevice}
                onViewDeviceConfig={onViewDeviceConfig}
              />
            </div>
          </div>
        )}

        {/* SPLIT RESIZE / DIVIDER INDICATOR (for split views) */}
        {(viewMode === "split-vertical" || viewMode === "split-horizontal") && (
          <div
            className={`ag-split-handle ${viewMode} ${isDragging ? "active" : ""}`}
            onMouseDown={(e) => {
              e.preventDefault();
              setIsDragging(viewMode === "split-vertical" ? "vertical" : "horizontal");
            }}
            title="Drag to resize split view"
          >
            <span className="ag-handle-grip" />
          </div>
        )}

        {/* CONFIGURATIONS VIEW (shown in configs, split-vertical, split-horizontal) */}
        {(viewMode === "configs" ||
          viewMode === "split-vertical" ||
          viewMode === "split-horizontal") && (
          <div className="ag-pane ag-pane-configs" style={configsStyle}>
            {isSplit && (
              <div className="ag-pane-header">
                <span className="ag-pane-title">
                  <CodeFileIcon size={13} />
                  Generated Configurations & Plans
                </span>
              </div>
            )}
            <div className="ag-pane-body">
              <ConfigEditorView
                configurations={configurations}
                selectedDevice={selectedDevice}
                setSelectedDevice={setSelectedDevice}
                plan={plan}
                validationResult={validationResult}
                activeDocumentTab={activeDocumentTab}
                setActiveDocumentTab={setActiveDocumentTab}
                implementationPlan={implementationPlan}
                setImplementationPlan={setImplementationPlan}
                planStatus={planStatus}
                onProceedPlan={onProceedPlan}
                onApplyPlanSuggestion={onApplyPlanSuggestion}
                onSavePlanEdits={onSavePlanEdits}
              />
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
