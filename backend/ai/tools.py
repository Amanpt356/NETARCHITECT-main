"""
NetArchitect AI Tools Module

Provides standalone, LangChain-compatible structured tools for:
1. Prompt Analysis & Intent Extraction
2. Implementation Plan Generation
3. Human Suggestion & Feedback Prioritization Merging
4. Intent-Driven Topology Synthesis
5. Cisco Configuration Compilation
6. Static Infrastructure Validation
7. End-to-End HITL Orchestration
"""

import json
from typing import Dict, Any, Optional
from langchain_core.tools import tool

from ai.config import get_llm
from ai.prompt import (
    NETARCHITECT_SYSTEM_PROMPT,
    IMPLEMENTATION_PLAN_PROMPT,
    HUMAN_INTENT_MERGE_PROMPT
)
from ai.intent_extractor import extract_intent
from ai.network_planner import generate_network_plan
from config_generator.cisco_generator import generate_all_configurations
from config_validator.validator import validate_configurations
from models.intent_schema import NetworkIntent
from models.network_plan_schema import NetworkPlan
from langchain_core.messages import SystemMessage, HumanMessage


def parse_json_safely(text: str) -> Optional[Dict[str, Any]]:
    """Helper to safely extract JSON from LLM outputs."""
    try:
        clean = text.replace("```json", "").replace("```", "").strip()
        start = clean.find("{")
        end = clean.rfind("}")
        if start != -1 and end != -1:
            return json.loads(clean[start:end + 1])
    except Exception:
        pass
    return None


from ai.intent_analyzer import (
    analyze_prompt_technically,
    collect_intent_from_prompt,
    analyze_prompt_and_generate_plan,
)

@tool
def extract_intent_tool(prompt: str) -> Dict[str, Any]:
    """
    Analyzes the user's natural language network requirement and extracts
    a structured NetworkIntent schema (departments, users, VLANs, protocols, firewalls).
    """
    analysis = analyze_prompt_technically(prompt)
    intent_model = collect_intent_from_prompt(prompt, analysis)
    return intent_model.model_dump()


@tool
def generate_implementation_plan_tool(intent_data: Dict[str, Any], prompt: str) -> str:
    """
    Generates a structured Markdown Implementation Plan Artifact (implementation_plan.md)
    from prompt technical analysis and extracted NetworkIntent specifications.
    """
    res = analyze_prompt_and_generate_plan(prompt)
    return res["implementation_plan"]


@tool
def combine_human_suggestions_tool(
    base_intent: Dict[str, Any],
    human_suggestions: str,
    plan_markdown: Optional[str] = None
) -> Dict[str, Any]:
    """
    Combines the initial NetworkIntent with human suggestions or edits from review.
    CRITICAL: Human suggestions and modifications take absolute priority over initial or default values.
    """
    if not human_suggestions and not plan_markdown:
        return base_intent

    llm = get_llm(temperature=0.1)

    prompt_content = f"""Existing Base Intent:
{json.dumps(base_intent, indent=2)}

Human Suggestions / Responses / Modifications:
{human_suggestions}

Approved / Edited Plan Markdown Snippet:
{plan_markdown[:2000] if plan_markdown else "None"}

Update the intent with HIGHEST PRIORITY given to the human's changes:"""

    messages = [
        SystemMessage(content=HUMAN_INTENT_MERGE_PROMPT),
        HumanMessage(content=prompt_content)
    ]

    response = llm.invoke(messages)
    parsed = parse_json_safely(response.content)

    if parsed:
        try:
            # Validate through Pydantic
            validated = NetworkIntent(**parsed)
            return validated.model_dump()
        except Exception:
            pass

    # Fallback heuristic merging if LLM JSON decode failed
    merged = dict(base_intent)
    low_sug = human_suggestions.lower()

    # Routing protocol overrides
    for proto in ["ospf", "eigrp", "bgp", "rip", "static"]:
        if proto in low_sug:
            merged["routing_protocol"] = proto.upper() if proto != "static" else "Static"

    # Firewall overrides
    if "firewall" in low_sug:
        if "no firewall" in low_sug or "remove firewall" in low_sug or "without firewall" in low_sug:
            merged["firewall_required"] = False
        else:
            merged["firewall_required"] = True

    # VLAN additions
    if "vlan" in low_sug or "guest" in low_sug:
        merged["vlan_required"] = True
        if "guest" in low_sug and "Guest" not in merged.get("departments", []):
            merged.setdefault("departments", []).append("Guest")

    return merged


@tool
def synthesize_topology_tool(intent_data: Dict[str, Any]) -> Dict[str, Any]:
    """
    Synthesizes multi-tier network topology, device inventory, VLAN table,
    and IP subnets based on the prioritized NetworkIntent.
    """
    intent_model = NetworkIntent(**intent_data)
    plan_model = generate_network_plan(intent_model)
    return plan_model.model_dump()


@tool
def compile_device_configurations_tool(network_plan_data: Dict[str, Any]) -> Dict[str, str]:
    """
    Compiles production-ready Cisco IOS-XE device configurations for all devices
    in the network plan.
    """
    return generate_all_configurations(network_plan_data)


@tool
def validate_network_infrastructure_tool(
    network_plan_data: Dict[str, Any],
    configurations: Dict[str, str]
) -> Dict[str, Any]:
    """
    Audits the network architecture against routing rules, non-overlapping IP subnets,
    VLAN consistency, and security policies.
    """
    return validate_configurations(network_plan_data, configurations)


@tool
def orchestrate_intent_to_topology_and_configs_tool(
    prompt: str,
    human_suggestions: Optional[str] = None,
    approved_plan: Optional[str] = None
) -> Dict[str, Any]:
    """
    Complete end-to-end execution tool:
    1. Extracts intent from initial prompt
    2. Combines human suggestions/responses and prioritizes those changes
    3. Synthesizes topology & IP subnets from the prioritized intent
    4. Compiles Cisco IOS-XE device configurations
    5. Validates infrastructure rules
    """
    # Step 1: Extract base intent
    base_intent = extract_intent(prompt).model_dump()

    # Step 2: Combine human suggestions & prioritize
    if human_suggestions or approved_plan:
        prioritized_intent = combine_human_suggestions_tool.invoke({
            "base_intent": base_intent,
            "human_suggestions": human_suggestions or "",
            "plan_markdown": approved_plan or ""
        })
    else:
        prioritized_intent = base_intent

    # Step 3: Synthesize topology from prioritized intent
    plan_data = synthesize_topology_tool.invoke({"intent_data": prioritized_intent})

    # Step 4: Compile configurations
    configs = compile_device_configurations_tool.invoke({"network_plan_data": plan_data})

    # Step 5: Validate
    validation = validate_network_infrastructure_tool.invoke({
        "network_plan_data": plan_data,
        "configurations": configs
    })

    return {
        "intent": prioritized_intent,
        "network_plan": plan_data,
        "configurations": configs,
        "validation": validation
    }
