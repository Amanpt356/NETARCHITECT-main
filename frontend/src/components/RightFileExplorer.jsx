import React, { useState } from "react";
import {
  FileIcon,
  SearchIcon,
  DownloadIcon,
  CheckIcon,
  PanelLeftCloseIcon,
  FolderIcon,
  ChevronDownIcon,
  ChevronRightIcon,
} from "./Icons";

export default function RightFileExplorer({
  configurations,
  selectedDevice,
  setSelectedDevice,
  activeFile,
  setActiveFile,
  hasPlan,
  implementationPlan,
  planStatus,
  onDownloadAll,
  onSelectFile,
  width,
  onToggleCollapse,
}) {
  const [searchQuery, setSearchQuery] = useState("");
  const [isConfigsFolderOpen, setIsConfigsFolderOpen] = useState(true);

  // Build the list of configurations dynamically based on generated configs
  const configFiles = configurations
    ? Object.keys(configurations).map((devName) => ({
        name: `${devName}.cfg`,
        key: `config-${devName}`,
        device: devName,
        type: "cfg",
        status: "generated",
      }))
    : [];

  // Top-level document files
  const topLevelFiles = [
    ...(implementationPlan
      ? [
          {
            name: "implementation_plan.md",
            key: "implementation_plan.md",
            type: "md",
            status: planStatus === "awaiting_approval" ? "awaiting approval" : "approved",
            isArtifact: true,
          },
        ]
      : []),
    ...(hasPlan
      ? [
          {
            name: "IPandVLANplanner.md",
            key: "IPandVLANplanner.md",
            type: "md",
            status: "generated",
          },
        ]
      : []),
  ];

  const filteredTopFiles = topLevelFiles.filter((f) =>
    f.name.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const filteredConfigFiles = configFiles.filter((f) =>
    f.name.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const totalFilesCount = topLevelFiles.length + configFiles.length;

  const handleFileClick = (file) => {
    setActiveFile(file.name);
    if (file.device) {
      setSelectedDevice(file.device);
    }
    if (onSelectFile) {
      onSelectFile(file);
    }
  };

  // If there's an active query that matches a config file, keep folder expanded
  const folderExpanded = searchQuery ? filteredConfigFiles.length > 0 : isConfigsFolderOpen;

  return (
    <aside
      className="ag-explorer-panel ag-left-explorer"
      style={{ width: width ? `${width}px` : undefined }}
    >
      {/* Explorer Header */}
      <div className="ag-explorer-header">
        <div className="ag-explorer-title-row">
          <span className="ag-explorer-title">GENERATED FILES</span>
          <div className="ag-explorer-header-actions" style={{ display: "flex", alignItems: "center", gap: "6px" }}>
            <span className="ag-file-count-badge">
              {totalFilesCount} {totalFilesCount === 1 ? "file" : "files"}
            </span>
            {onToggleCollapse && (
              <button
                className="ag-panel-collapse-btn"
                onClick={onToggleCollapse}
                title="Hide Explorer Panel"
                aria-label="Hide Explorer"
              >
                <PanelLeftCloseIcon size={14} />
              </button>
            )}
          </div>
        </div>

        {/* Filter input */}
        <div className="ag-explorer-search">
          <SearchIcon size={13} className="ag-explorer-search-icon" />
          <input
            type="text"
            placeholder="Filter files..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="ag-explorer-input"
          />
        </div>
      </div>

      {/* Explorer Tree */}
      <div className="ag-explorer-tree" style={{ padding: "8px 0" }}>
        {totalFilesCount === 0 && !searchQuery ? (
          <div
            className="ag-empty-folder-hint"
            style={{
              padding: "16px 14px",
              color: "var(--ag-text-dim)",
              fontSize: "12px",
              lineHeight: 1.5,
            }}
          >
            No files generated yet. Submit a prompt to generate.
          </div>
        ) : (
          <div className="ag-files-tree-content">
            {/* Top-Level Files */}
            {filteredTopFiles.map((file) => {
              const isSelected = activeFile === file.name;
              return (
                <div
                  key={file.key}
                  className={`ag-file-row ${isSelected ? "selected" : ""}`}
                  onClick={() => handleFileClick(file)}
                  title={`Open ${file.name}`}
                >
                  <FileIcon size={14} ext={file.type} />
                  <span className="ag-file-name">{file.name}</span>

                  <span className="ag-file-tags">
                    {file.status === "generated" && (
                      <span className="ag-file-status-dot green" title="Generated" />
                    )}
                    {file.status === "approved" && (
                      <CheckIcon size={11} className="ag-verified-icon" />
                    )}
                  </span>
                </div>
              );
            })}

            {/* Dropdown Folder: configurations */}
            {(configFiles.length > 0 || hasPlan) && (
              <div className="ag-tree-section" style={{ marginTop: "4px" }}>
                <div
                  className="ag-folder-row"
                  onClick={() => setIsConfigsFolderOpen((prev) => !prev)}
                  title="Toggle configurations folder"
                  style={{
                    userSelect: "none",
                    cursor: "pointer",
                    display: "flex",
                    alignItems: "center",
                    gap: "6px",
                    padding: "4px 8px",
                  }}
                >
                  <span className="ag-chevron" style={{ display: "inline-flex" }}>
                    {folderExpanded ? (
                      <ChevronDownIcon size={13} />
                    ) : (
                      <ChevronRightIcon size={13} />
                    )}
                  </span>
                  <FolderIcon size={15} open={folderExpanded} />
                  <span className="ag-folder-name" style={{ fontWeight: 600 }}>configurations</span>
                  <span className="ag-section-badge">
                    {filteredConfigFiles.length}
                  </span>
                </div>

                {/* Indented Config Files */}
                {folderExpanded && (
                  <div
                    className="ag-files-list ag-folder-children"
                    style={{ paddingLeft: "22px" }}
                  >
                    {filteredConfigFiles.length === 0 ? (
                      <div
                        className="ag-empty-folder-hint"
                        style={{ padding: "4px 8px", fontSize: "11px" }}
                      >
                        {searchQuery ? "No matching configs" : "No device configs yet"}
                      </div>
                    ) : (
                      filteredConfigFiles.map((file) => {
                        const isSelected =
                          activeFile === file.name ||
                          (file.device && selectedDevice === file.device);

                        return (
                          <div
                            key={file.key}
                            className={`ag-file-row ${isSelected ? "selected" : ""}`}
                            onClick={() => handleFileClick(file)}
                            title={`Open ${file.name}`}
                          >
                            <FileIcon size={14} ext="cfg" />
                            <span className="ag-file-name">{file.name}</span>
                            <span className="ag-file-tags">
                              <span className="ag-file-status-dot green" title="Config Generated" />
                            </span>
                          </div>
                        );
                      })
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Explorer Footer Action - Only appears when config files exist */}
      {configurations && Object.keys(configurations).length > 0 && (
        <div className="ag-explorer-footer">
          <button
            className="ag-download-all-btn"
            onClick={onDownloadAll}
            title="Download all generated Cisco configurations as files"
          >
            <DownloadIcon size={14} />
            <span>Export All Configs</span>
          </button>
        </div>
      )}
    </aside>
  );
}
