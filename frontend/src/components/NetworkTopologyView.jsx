import React, { useEffect, useRef, useState, useMemo } from "react";
import { Network, DataSet } from "vis-network/standalone";
import { TopologyIcon, CodeFileIcon } from "./Icons";

// Helper color palette for dark IDE aesthetic
const DEVICE_STYLES = {
  Firewall: {
    background: "#241416",
    border: "#f14c4c",
    highlight: { background: "#331618", border: "#ff6b6b" },
    icon: "🛡️",
  },
  Router: {
    background: "#121e2d",
    border: "#3794ff",
    highlight: { background: "#182a40", border: "#6cb6ff" },
    icon: "🌐",
  },
  Core: {
    background: "#121e2d",
    border: "#3794ff",
    highlight: { background: "#182a40", border: "#6cb6ff" },
    icon: "🌐",
  },
  "Distribution Switch": {
    background: "#231526",
    border: "#c586c0",
    highlight: { background: "#301a35", border: "#d9a0d5" },
    icon: "🔀",
  },
  Distribution: {
    background: "#231526",
    border: "#c586c0",
    highlight: { background: "#301a35", border: "#d9a0d5" },
    icon: "🔀",
  },
  "Access Switch": {
    background: "#0f231e",
    border: "#4ec9b0",
    highlight: { background: "#143029", border: "#72dec6" },
    icon: "🔌",
  },
  Access: {
    background: "#0f231e",
    border: "#4ec9b0",
    highlight: { background: "#143029", border: "#72dec6" },
    icon: "🔌",
  },
};

function getStyleForType(type = "") {
  const key = Object.keys(DEVICE_STYLES).find((k) =>
    type.toLowerCase().includes(k.toLowerCase())
  );
  return key
    ? DEVICE_STYLES[key]
    : {
        background: "#161b22",
        border: "#8b949e",
        highlight: { background: "#21262d", border: "#c9d1d9" },
        icon: "🖧",
      };
}

export default function NetworkTopologyView({
  plan,
  selectedDevice,
  onSelectDevice,
  onViewDeviceConfig,
}) {
  const containerRef = useRef(null);
  const networkRef = useRef(null);
  const nodesDataSetRef = useRef(null);
  const edgesDataSetRef = useRef(null);

  // Right-click context menu state
  const [contextMenu, setContextMenu] = useState(null);

  // Extract or synthesize nodes & edges for Vis-Network
  const { visNodes, visEdges } = useMemo(() => {
    if (!plan) return { visNodes: [], visEdges: [] };

    const topo = plan.topology_data;

    // 1. If backend returned pre-built Vis-Network nodes and edges
    if (topo?.nodes && topo.nodes.length > 0 && topo.edges) {
      const nodes = topo.nodes.map((n) => {
        const styling = getStyleForType(n.device_type || "");
        const isSelected =
          selectedDevice &&
          n.id.toLowerCase() === selectedDevice.toLowerCase();

        return {
          id: n.id,
          label: n.label || `${styling.icon} ${n.id}\n[${n.device_type}]`,
          title: n.title || `<b>${n.id}</b><br/>Type: ${n.device_type}<br/>Right-click to View Config`,
          x: n.x,
          y: n.y,
          shape: "box",
          margin: { top: 12, bottom: 12, left: 16, right: 16 },
          borderWidth: isSelected ? 2.5 : 1.5,
          color: {
            background: styling.background,
            border: isSelected ? "#ffffff" : styling.border,
            highlight: {
              background: styling.highlight.background,
              border: "#ffffff",
            },
            hover: {
              background: styling.highlight.background,
              border: styling.highlight.border,
            },
          },
          font: {
            color: "#e6edf3",
            face: "Segoe UI, monospace",
            size: 11.5,
            multi: "html",
          },
          shadow: {
            enabled: true,
            color: "rgba(0,0,0,0.5)",
            size: 8,
            x: 0,
            y: 4,
          },
          device_type: n.device_type,
          hostname: n.hostname || n.id,
        };
      });

      const edges = topo.edges.map((e) => ({
        id: e.id,
        from: e.from,
        to: e.to,
        label: e.label || "",
        color: e.color || { color: "#3794ff", highlight: "#58a6ff" },
        width: e.width || 1.8,
        smooth: {
          type: "cubicBezier",
          forceDirection: "vertical",
          roundness: 0.25,
        },
        font: {
          color: "#8b949e",
          size: 9.5,
          strokeWidth: 2,
          strokeColor: "#141414",
          align: "middle",
        },
      }));

      return { visNodes: nodes, visEdges: edges };
    }

    // 2. Synthesize clean hierarchical Vis-Network nodes from plan.devices or legacy connections
    const rawDevices = plan.devices || [
      { id: "Edge-FW1", hostname: "Edge-FW1", device_type: "Firewall", level: 0 },
      { id: "Core-R1", hostname: "Core-R1", device_type: "Router", level: 1 },
      { id: "Dist-SW1", hostname: "Dist-SW1", device_type: "Distribution Switch", level: 2 },
      { id: "Dist-SW2", hostname: "Dist-SW2", device_type: "Distribution Switch", level: 2 },
      { id: "Access-SW1", hostname: "Access-SW1", device_type: "Access Switch", level: 3 },
      { id: "Access-SW2", hostname: "Access-SW2", device_type: "Access Switch", level: 3 },
    ];

    const levelGroups = {};
    rawDevices.forEach((dev) => {
      const lvl = dev.level ?? 2;
      if (!levelGroups[lvl]) levelGroups[lvl] = [];
      levelGroups[lvl].push(dev);
    });

    const synthNodes = [];
    const centerX = 500;

    Object.entries(levelGroups).forEach(([lvlStr, group]) => {
      const lvl = parseInt(lvlStr, 10);
      const y = 70 + lvl * 135;
      const count = group.length;
      const spacing = count <= 2 ? 240 : 180;
      const totalWidth = (count - 1) * spacing;
      const startX = centerX - totalWidth / 2;

      group.forEach((dev, idx) => {
        const x = startX + idx * spacing;
        const styling = getStyleForType(dev.device_type || "");
        const isSelected =
          selectedDevice &&
          dev.id.toLowerCase() === selectedDevice.toLowerCase();

        synthNodes.push({
          id: dev.id,
          label: `${styling.icon} <b>${dev.id}</b>\n[${dev.device_type}]`,
          title: `<b>${dev.id}</b><br/>Type: ${dev.device_type}<br/>Right-click to View Config`,
          x: Math.round(x),
          y: y,
          shape: "box",
          margin: { top: 12, bottom: 12, left: 16, right: 16 },
          borderWidth: isSelected ? 2.5 : 1.5,
          color: {
            background: styling.background,
            border: isSelected ? "#ffffff" : styling.border,
            highlight: {
              background: styling.highlight.background,
              border: "#ffffff",
            },
            hover: {
              background: styling.highlight.background,
              border: styling.highlight.border,
            },
          },
          font: {
            color: "#e6edf3",
            face: "Segoe UI, monospace",
            size: 11.5,
            multi: "html",
          },
          shadow: {
            enabled: true,
            color: "rgba(0,0,0,0.5)",
            size: 8,
            x: 0,
            y: 4,
          },
          device_type: dev.device_type,
          hostname: dev.id,
        });
      });
    });

    const synthEdges = [
      { id: "e1", from: "Edge-FW1", to: "Core-R1", label: "10G Point-to-Point", color: { color: "#3794ff" }, width: 2 },
      { id: "e2", from: "Core-R1", to: "Dist-SW1", label: "10G OSPF Routed", color: { color: "#3794ff" }, width: 2 },
      { id: "e3", from: "Core-R1", to: "Dist-SW2", label: "10G OSPF Routed", color: { color: "#3794ff" }, width: 2 },
      { id: "e4", from: "Dist-SW1", to: "Dist-SW2", label: "20G LACP Trunk", color: { color: "#c586c0" }, width: 1.8 },
      { id: "e5", from: "Dist-SW1", to: "Access-SW1", label: "1G 802.1Q Trunk", color: { color: "#4ec9b0" }, width: 1.5 },
      { id: "e6", from: "Dist-SW2", to: "Access-SW1", label: "1G 802.1Q Trunk", color: { color: "#4ec9b0" }, width: 1.5 },
      { id: "e7", from: "Dist-SW1", to: "Access-SW2", label: "1G 802.1Q Trunk", color: { color: "#4ec9b0" }, width: 1.5 },
      { id: "e8", from: "Dist-SW2", to: "Access-SW2", label: "1G 802.1Q Trunk", color: { color: "#4ec9b0" }, width: 1.5 },
    ];

    return { visNodes: synthNodes, visEdges: synthEdges };
  }, [plan, selectedDevice]);

  // Initialize and update Vis-Network instance
  useEffect(() => {
    if (!containerRef.current || visNodes.length === 0) return;

    const nodesDataSet = new DataSet(visNodes);
    const edgesDataSet = new DataSet(visEdges);

    nodesDataSetRef.current = nodesDataSet;
    edgesDataSetRef.current = edgesDataSet;

    const options = {
      physics: {
        enabled: false,
      },
      interaction: {
        hover: true,
        hoverConnectedEdges: true,
        selectConnectedEdges: false,
        dragNodes: true,
        dragView: true,
        zoomView: true,
        keyboard: true,
        navigationButtons: false,
      },
      nodes: {
        shape: "box",
        borderWidth: 1.5,
        margin: 12,
        shadow: true,
      },
      edges: {
        smooth: {
          type: "cubicBezier",
          forceDirection: "vertical",
          roundness: 0.25,
        },
      },
    };

    const network = new Network(
      containerRef.current,
      { nodes: nodesDataSet, edges: edgesDataSet },
      options
    );

    networkRef.current = network;

    // Left click: select node
    network.on("click", (params) => {
      setContextMenu(null);
      if (params.nodes && params.nodes.length > 0) {
        const clickedId = params.nodes[0];
        if (onSelectDevice) {
          onSelectDevice(clickedId);
        }
      }
    });

    // Right click: show context menu on device
    network.on("oncontext", (params) => {
      params.event.preventDefault();
      const clickedNodeId = network.getNodeAt(params.pointer.DOM);

      if (clickedNodeId) {
        const nodeObj = nodesDataSet.get(clickedNodeId);
        setContextMenu({
          visible: true,
          x: params.pointer.DOM.x,
          y: params.pointer.DOM.y,
          deviceId: clickedNodeId,
          deviceLabel: nodeObj?.hostname || clickedNodeId,
          rawNode: nodeObj,
        });
      } else {
        setContextMenu(null);
      }
    });

    network.on("dragStart", () => setContextMenu(null));
    network.on("zoom", () => setContextMenu(null));

    // Initial fit view with nice margin
    setTimeout(() => {
      try {
        network.fit({ animation: { duration: 400, easingFunction: "easeInOutQuad" } });
      } catch (e) {
        // Safe fallback
      }
    }, 100);

    return () => {
      network.destroy();
      networkRef.current = null;
    };
  }, [visNodes, visEdges]);

  // Close context menu on outside click
  useEffect(() => {
    const handleOutsideClick = () => setContextMenu(null);
    window.addEventListener("click", handleOutsideClick);
    return () => window.removeEventListener("click", handleOutsideClick);
  }, []);

  // Update selected highlight in network
  useEffect(() => {
    if (!networkRef.current || !selectedDevice) return;
    try {
      networkRef.current.selectNodes([selectedDevice]);
    } catch (e) {
      // Ignore
    }
  }, [selectedDevice]);

  const handleFitView = () => {
    if (networkRef.current) {
      networkRef.current.fit({ animation: { duration: 300, easingFunction: "easeInOutQuad" } });
    }
  };

  const handleZoomIn = () => {
    if (networkRef.current) {
      const scale = networkRef.current.getScale();
      networkRef.current.moveTo({ scale: scale * 1.25, animation: { duration: 200 } });
    }
  };

  const handleZoomOut = () => {
    if (networkRef.current) {
      const scale = networkRef.current.getScale();
      networkRef.current.moveTo({ scale: scale * 0.8, animation: { duration: 200 } });
    }
  };

  const handleViewConfigClick = (e) => {
    e.stopPropagation();
    if (contextMenu?.deviceId && onViewDeviceConfig) {
      onViewDeviceConfig(contextMenu.deviceId);
    }
    setContextMenu(null);
  };

  if (!plan) {
    return (
      <div className="ag-empty-canvas">
        <div className="ag-empty-icon">🌐</div>
        <h3>Network Topology Canvas</h3>
        <p>No network plan generated yet. Prompt the Agent on the right panel to synthesize architecture.</p>
      </div>
    );
  }

  return (
    <div className="ag-topology-full-view" style={{ position: "relative", width: "100%", height: "100%" }}>
      {/* Top Banner on Canvas */}
      <div className="ag-canvas-badge-bar">
        <div className="ag-canvas-badge">
          <span>Engine:</span>
          <strong>NetworkX + Vis-Network</strong>
        </div>
        <div className="ag-canvas-badge">
          <span>Architecture:</span>
          <strong>{plan.organization_type ? `${plan.organization_type} Hierarchical` : "3-Tier Hierarchical"}</strong>
        </div>
        <div className="ag-canvas-badge">
          <span>Routing:</span>
          <strong>{plan.routing_protocol || "OSPF Area 0"}</strong>
        </div>
        <div className="ag-canvas-badge" style={{ marginLeft: "auto", color: "var(--ag-text-dim)" }}>
          <span>Tip:</span>
          <em>Right-click any device to view config</em>
        </div>
      </div>

      {/* Vis-Network Canvas DOM Container */}
      <div
        ref={containerRef}
        style={{
          width: "100%",
          height: "calc(100% - 36px)",
          backgroundColor: "#101216",
          outline: "none",
        }}
      />

      {/* Floating Canvas Controls */}
      <div
        className="ag-topology-toolbar"
        style={{
          position: "absolute",
          bottom: "16px",
          right: "16px",
          display: "flex",
          gap: "6px",
          background: "rgba(22, 27, 34, 0.88)",
          backdropFilter: "blur(6px)",
          padding: "4px 6px",
          borderRadius: "6px",
          border: "1px solid #30363d",
          boxShadow: "0 4px 12px rgba(0,0,0,0.4)",
          zIndex: 10,
        }}
      >
        <button
          onClick={handleZoomIn}
          title="Zoom In"
          style={{
            background: "transparent",
            border: "none",
            color: "#c9d1d9",
            cursor: "pointer",
            padding: "4px 8px",
            fontSize: "14px",
            borderRadius: "4px",
          }}
        >
          +
        </button>
        <button
          onClick={handleZoomOut}
          title="Zoom Out"
          style={{
            background: "transparent",
            border: "none",
            color: "#c9d1d9",
            cursor: "pointer",
            padding: "4px 8px",
            fontSize: "14px",
            borderRadius: "4px",
          }}
        >
          -
        </button>
        <button
          onClick={handleFitView}
          title="Reset Zoom & Center Topology"
          style={{
            background: "transparent",
            border: "none",
            color: "#c9d1d9",
            cursor: "pointer",
            padding: "4px 8px",
            fontSize: "12px",
            borderRadius: "4px",
          }}
        >
          Fit
        </button>
      </div>

      {/* RIGHT-CLICK CONTEXT MENU: "View Config file" */}
      {contextMenu?.visible && (
        <div
          className="ag-topology-context-menu"
          style={{
            position: "absolute",
            left: `${contextMenu.x}px`,
            top: `${contextMenu.y}px`,
            zIndex: 1000,
            background: "#1e1e1e",
            border: "1px solid #3c3c3c",
            borderRadius: "6px",
            boxShadow: "0 8px 24px rgba(0, 0, 0, 0.65)",
            padding: "4px",
            minWidth: "190px",
            userSelect: "none",
            animation: "fadeIn 0.1s ease-out",
          }}
          onClick={(e) => e.stopPropagation()}
        >
          <div
            style={{
              padding: "4px 8px 6px 8px",
              borderBottom: "1px solid #2d2d2d",
              marginBottom: "3px",
              fontSize: "10.5px",
              color: "#8b949e",
              fontWeight: 600,
              textTransform: "uppercase",
              letterSpacing: "0.5px",
            }}
          >
            {contextMenu.deviceLabel}
          </div>

          <div
            className="ag-context-menu-item"
            onClick={handleViewConfigClick}
            style={{
              display: "flex",
              alignItems: "center",
              gap: "8px",
              padding: "6px 10px",
              fontSize: "12px",
              color: "#e6edf3",
              borderRadius: "4px",
              cursor: "pointer",
              transition: "background 0.12s ease",
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.backgroundColor = "#094771";
              e.currentTarget.style.color = "#ffffff";
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.backgroundColor = "transparent";
              e.currentTarget.style.color = "#e6edf3";
            }}
          >
            <CodeFileIcon size={14} />
            <span style={{ fontWeight: 500 }}>View Config file</span>
            <span
              style={{
                marginLeft: "auto",
                fontSize: "10px",
                color: "#8b949e",
                fontFamily: "monospace",
              }}
            >
              Split View
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
