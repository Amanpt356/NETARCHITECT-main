import React from "react";
import {
  AntigravityLogo,
  RocketIcon,
  ShieldCheckIcon,
} from "./Icons";

export default function TopMenuBar({
  onQuickDeploy,
  onRunValidation,
  isDeploying,
  hasPlan,
}) {
  return (
    <header className="ag-top-bar">
      <div className="ag-top-left">
        <div className="ag-brand">
          <AntigravityLogo size={20} className="ag-brand-icon" />
        </div>

        <nav className="ag-menu-nav">
          <button className="ag-menu-item">File</button>
          <button className="ag-menu-item">Edit</button>
          <button className="ag-menu-item">View</button>
          <button className="ag-menu-item">Project</button>
        </nav>
      </div>

      <div className="ag-top-center">
        <div className="ag-center-title">
          <span className="ag-center-brand-name">NetArchitect</span>
        </div>
      </div>

      <div className="ag-top-right">
        <button
          className="ag-validate-btn"
          onClick={onRunValidation}
          disabled={!hasPlan}
          title="Run Cisco Configuration & Subnet Validation"
        >
          <ShieldCheckIcon size={14} />
          <span>Validate</span>
        </button>

        <button
          className="ag-deploy-btn"
          onClick={onQuickDeploy}
          disabled={!hasPlan || isDeploying}
          title="Simulate network deployment pipeline"
        >
          <RocketIcon size={14} />
          <span>{isDeploying ? "Deploying..." : "DEPLOY"}</span>
        </button>
      </div>
    </header>
  );
}
