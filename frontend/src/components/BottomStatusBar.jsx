import React from "react";

export default function BottomStatusBar({
  activeFile,
  activeDevice,
  statusMessage = "Project Ready",
  isBackendConnected = true,
  middleViewMode,
}) {
  return (
    <footer className="ag-status-bar">
      <div className="ag-status-left">
        <span className="ag-status-pill green">
          <span className="ag-status-dot" />
          {statusMessage}
        </span>

        <span className="ag-status-item">
          <span className="ag-engine-tag">⚡ NVIDIA Nemotron Connected</span>
        </span>

        <span className="ag-status-item ag-hide-mobile">
          Mode: <strong className="ag-highlight">{middleViewMode}</strong>
        </span>
      </div>

      <div className="ag-status-right">
        <span className="ag-status-item ag-git-branch">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <line x1="6" y1="3" x2="6" y2="15" />
            <circle cx="18" cy="6" r="3" />
            <circle cx="6" cy="18" r="3" />
            <path d="M18 9a9 9 0 0 1-9 9" />
          </svg>
          main*
        </span>

        {activeFile && (
          <span className="ag-status-item">
            Active: <code>{activeFile}</code>
          </span>
        )}

        <span className="ag-status-item">Cisco IOS-XE 17.9</span>
        <span className="ag-status-item">UTF-8</span>
        <span className="ag-status-item ag-version">v2.4.1</span>
      </div>
    </footer>
  );
}
