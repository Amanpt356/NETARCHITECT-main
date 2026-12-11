import sys
if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")
if hasattr(sys.stderr, "reconfigure"):
    sys.stderr.reconfigure(encoding="utf-8")

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from typing import Dict, Any, Optional
from config_validator.validator import validate_configurations

from ai.intent_extractor import extract_intent
from ai.network_planner import generate_network_plan
from ai.agent_workflow import run_agent_chat, run_agent_proceed
from ai.intent_analyzer import analyze_suggestion_and_revise_plan

from config_generator.cisco_generator import (
    generate_all_configurations
)


app = FastAPI(
    title="NetArchitect AI",
    description="AI-Assisted Intent-Based Network Design and Automation Platform with HITL LangGraph Agent",
    version="2.0.0"
)


# ============================================================
# CORS
# ============================================================

app.add_middleware(
    CORSMiddleware,
    allow_origin_regex=r"https?://.*",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ============================================================
# REQUEST MODELS
# ============================================================

class NetworkRequest(BaseModel):
    requirement: str


class ConfigRequest(BaseModel):
    plan: Dict[str, Any]


class AgentChatRequest(BaseModel):
    message: str
    project_id: Optional[str] = "default"
    current_plan: Optional[str] = None
    is_suggestion: Optional[bool] = False


class PlanSuggestionRequest(BaseModel):
    project_id: Optional[str] = "default"
    suggestion: str
    current_plan: Optional[str] = None


class AgentProceedRequest(BaseModel):
    project_id: Optional[str] = "default"
    approved_plan: Optional[str] = None
    plan_markdown: Optional[str] = None
    user_feedback: Optional[str] = None


class AgentPlanUpdateRequest(BaseModel):
    project_id: Optional[str] = "default"
    plan_content: Optional[str] = None
    plan_markdown: Optional[str] = None


# In-memory plan buffer for live edits
_plans_cache: Dict[str, str] = {}


# ============================================================
# ROOT
# ============================================================

@app.get("/")
def root():
    return {
        "message": "NetArchitect AI backend is running with LangGraph HITL Orchestration"
    }


# ============================================================
# HITL AGENT ORCHESTRATION ENDPOINTS
# ============================================================

@app.post("/api/agent/chat")
async def agent_chat(request: AgentChatRequest):
    """
    Main entry point for user prompt.
    If the request is an inline suggestion to an existing plan, executes:
    1. Analyze the applied inline suggestion
    2. Analyze the current implementation plan
    3. Analyze what should be changed in the implementation
    4. Apply changes to the reused implementation plan artifact
    Otherwise, routes between casual chat and network design requirement.
    """
    cached_plan = _plans_cache.get(request.project_id or "default")
    plan_to_reuse = request.current_plan or cached_plan

    # Check if this is an inline suggestion on an existing plan
    if plan_to_reuse and (
        request.is_suggestion
        or "update the implementation plan" in request.message.lower()
        or "suggestion" in request.message.lower()
        or request.message.startswith("💡")
    ):
        suggestion_clean = request.message
        if "Update the implementation plan with the following modification:" in suggestion_clean:
            suggestion_clean = suggestion_clean.replace(
                "Update the implementation plan with the following modification:", ""
            ).strip()

        result = analyze_suggestion_and_revise_plan(
            suggestion=suggestion_clean,
            current_plan=plan_to_reuse
        )

        updated_plan = result.get("implementation_plan")
        if updated_plan:
            _plans_cache[request.project_id or "default"] = updated_plan

        return {
            "classification": "suggestion_revision",
            "plan_status": "awaiting_approval",
            "reply": result.get("reply_message", ""),
            "implementation_plan": updated_plan,
            "intent": result.get("intent"),
            "network_plan": result.get("network_plan"),
            "suggestion_analysis": result.get("suggestion_analysis"),
            "plan_analysis": result.get("plan_analysis"),
            "delta_changes": result.get("delta_changes", [])
        }

    # Standard chat / design evaluation
    result = run_agent_chat(
        user_input=request.message,
        project_id=request.project_id or "default"
    )

    plan = result.get("implementation_plan")
    if plan:
        _plans_cache[request.project_id or "default"] = plan

    return {
        "classification": result.get("classification", "chat"),
        "plan_status": result.get("plan_status", "none"),
        "reply": result.get("reply_message", ""),
        "implementation_plan": plan,
        "intent": result.get("intent"),
        "network_plan": result.get("network_plan")
    }


@app.post("/api/agent/plan/suggest")
async def agent_plan_suggest(request: PlanSuggestionRequest):
    """
    Dedicated endpoint for applied inline suggestions:
    1. Analyzes the applied inline suggestion.
    2. Analyzes the existing implementation plan.
    3. Analyzes what should be changed in the implementation.
    4. Applies changes to the reused implementation plan artifact.
    """
    plan_to_reuse = request.current_plan or _plans_cache.get(request.project_id or "default") or ""
    
    result = analyze_suggestion_and_revise_plan(
        suggestion=request.suggestion,
        current_plan=plan_to_reuse
    )
    
    updated_plan = result.get("implementation_plan")
    if updated_plan:
        _plans_cache[request.project_id or "default"] = updated_plan

    return {
        "status": "success",
        "plan_status": "awaiting_approval",
        "reply": result.get("reply_message", ""),
        "implementation_plan": updated_plan,
        "intent": result.get("intent"),
        "network_plan": result.get("network_plan"),
        "suggestion_analysis": result.get("suggestion_analysis"),
        "plan_analysis": result.get("plan_analysis"),
        "delta_changes": result.get("delta_changes", [])
    }


@app.post("/api/agent/proceed")
async def agent_proceed(request: AgentProceedRequest):
    """
    STAGE C to STAGE D & E: Human-in-the-loop approval signal.
    Synthesizes topology, device configs, and validation.
    """
    plan_to_use = request.plan_markdown or request.approved_plan or _plans_cache.get(request.project_id or "default")

    result = run_agent_proceed(
        project_id=request.project_id or "default",
        approved_plan=plan_to_use,
        user_feedback=request.user_feedback
    )

    return {
        "type": "execution_completed",
        "plan_status": "completed",
        "reply": result.get("reply_message", ""),
        "intent": result.get("intent"),
        "network_plan": result.get("network_plan"),
        "configurations": result.get("configurations"),
        "validation": result.get("validation")
    }


@app.post("/api/agent/plan/update")
async def agent_update_plan(request: AgentPlanUpdateRequest):
    """
    Allows user to save inline suggestions or edits to implementation_plan.md.
    """
    plan_text = request.plan_markdown or request.plan_content or ""
    _plans_cache[request.project_id or "default"] = plan_text
    return {
        "message": "Implementation plan updated successfully",
        "status": "success",
        "plan_length": len(plan_text),
        "project_id": request.project_id or "default"
    }


# ============================================================
# NETWORK DESIGN
# ============================================================

@app.post("/api/network/design")
def design_network(request: NetworkRequest):

    intent = extract_intent(
        request.requirement
    )

    plan = generate_network_plan(
        intent
    )

    return {
        "intent": intent.model_dump(),
        "network_plan": plan.model_dump()
    }


# ============================================================
# CISCO CONFIGURATION GENERATION
# ============================================================

@app.post("/api/network/generate-config")
def generate_config(request: ConfigRequest):

    configurations = generate_all_configurations(
        request.plan
    )

    return {
        "message": "Cisco configurations generated successfully",
        "configurations": configurations
    }

@app.post("/api/network/validate-config")
def validate_config(request: ConfigRequest):
    configurations = generate_all_configurations(request.plan)

    validation_result = validate_configurations(
        request.plan,
        configurations
    )

    return {
        "message": "Configuration validation completed",
        "validation": validation_result
    }