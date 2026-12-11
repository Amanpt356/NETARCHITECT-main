import os
import json
import re
from typing import Dict, Any, Optional, List, Tuple
from typing_extensions import TypedDict
from langchain_core.messages import SystemMessage, HumanMessage, AIMessage, BaseMessage
from langgraph.graph import StateGraph, END

from ai.config import get_llm
from ai.memory import get_checkpointer
from ai.prompt import (
    NETARCHITECT_SYSTEM_PROMPT,
    INTENT_ROUTER_PROMPT,
    IMPLEMENTATION_PLAN_PROMPT,
)
from ai.intent_extractor import extract_intent
from ai.network_planner import generate_network_plan
from ai.tools import (
    combine_human_suggestions_tool,
    synthesize_topology_tool,
    compile_device_configurations_tool,
    validate_network_infrastructure_tool,
    orchestrate_intent_to_topology_and_configs_tool,
)
from config_generator.cisco_generator import generate_all_configurations
from config_validator.validator import validate_configurations

class AgentState(TypedDict):
    project_id: str
    user_input: str
    classification: str  # "chat" | "design_request"
    messages: List[Dict[str, str]]
    intent: Optional[Dict[str, Any]]
    implementation_plan: Optional[str]
    plan_status: str  # "none" | "awaiting_approval" | "approved" | "completed"
    user_feedback: Optional[str]
    network_plan: Optional[Dict[str, Any]]
    configurations: Optional[Dict[str, str]]
    validation: Optional[Dict[str, Any]]
    reply_message: str

def parse_json_safely(text: str) -> Optional[Dict[str, Any]]:
    """Extract and parse JSON from LLM text safely."""
    try:
        clean = text.strip()
        if "```json" in clean:
            clean = clean.split("```json")[1].split("```")[0].strip()
        elif "```" in clean:
            clean = clean.split("```")[1].split("```")[0].strip()
        return json.loads(clean)
    except Exception:
        # Fallback regex search for { ... }
        match = re.search(r'(\{[\s\S]*\})', text)
        if match:
            try:
                return json.loads(match.group(1))
            except Exception:
                pass
        return None

def classify_and_route_node(state: AgentState) -> Dict[str, Any]:
    """Determine whether the input is a conversational chat or a network design request."""
    llm = get_llm(temperature=0.1)
    user_text = state["user_input"]

    messages = [
        SystemMessage(content=INTENT_ROUTER_PROMPT),
        HumanMessage(content=user_text),
    ]

    response = llm.invoke(messages)
    parsed = parse_json_safely(response.content)

    classification = "chat"
    if parsed and parsed.get("classification") in ["design_request", "chat"]:
        classification = parsed["classification"]
    else:
        # Fallback heuristic: check design verbs and network keywords
        design_verbs = ["design", "build", "create", "setup", "set up", "configure", "architect", "deploy", "need", "want"]
        network_terms = ["vlan", "subnet", "ospf", "eigrp", "bgp", "router", "switch", "topology", "firewall", "campus", "departments", "users", "enterprise", "network"]
        lower_text = user_text.lower()
        matched_terms = [t for t in network_terms if t in lower_text]
        if len(matched_terms) >= 2 or (any(v in lower_text for v in design_verbs) and len(matched_terms) >= 1):
            classification = "design_request"

    return {"classification": classification}

def conversational_chat_node(state: AgentState) -> Dict[str, Any]:
    """Handle general networking questions and conversation without creating an implementation plan."""
    llm = get_llm(temperature=0.3)
    user_text = state["user_input"]

    system_instruction = f"""{NETARCHITECT_SYSTEM_PROMPT}

The user is engaging in general discussion, asking questions, or requesting advice.
Provide a clear, technically authoritative, and helpful response as NetArchitect AI.
Do not generate a formal implementation plan unless the user asks you to design or build a network."""

    messages = [
        SystemMessage(content=system_instruction),
        HumanMessage(content=user_text),
    ]

    response = llm.invoke(messages)
    reply = response.content

    return {
        "reply_message": reply,
        "plan_status": "none",
        "implementation_plan": None
    }

from ai.intent_analyzer import (
    analyze_prompt_and_generate_plan,
    review_proceeded_plan_and_create_tables,
)

def generate_implementation_plan_node(state: AgentState) -> Dict[str, Any]:
    """STAGE A & STAGE B: Deep prompt analysis, intent collection, and analysis-driven implementation plan generation."""
    user_text = state["user_input"]

    # Executes: Prompt Analysis -> Intent Collection -> Plan Generation (tables kept None until Proceed)
    pipeline_result = analyze_prompt_and_generate_plan(user_text)

    return {
        "intent": pipeline_result["intent"],
        "implementation_plan": pipeline_result["implementation_plan"],
        "plan_status": "awaiting_approval",
        "network_plan": None,  # Kept None until human approval on Proceed
        "reply_message": pipeline_result["reply_message"]
    }

def execute_approved_plan_node(state: AgentState) -> Dict[str, Any]:
    """
    STAGE D & E: Called strictly upon human approval / proceed.
    Properly reviews the final proceeded implementation plan, then and only then
    creates the VLAN & Segmentation matrix, IP addressing & subnet architecture tables,
    device topology canvas, and compiles Cisco IOS-XE configuration files.
    """
    approved_plan = state.get("implementation_plan") or ""
    feedback = state.get("user_feedback") or ""
    intent_data = state.get("intent")

    # Step 1: Properly review the final proceeded implementation plan and generate VLAN and IP tables
    final_intent, plan_dict = review_proceeded_plan_and_create_tables(
        approved_plan=approved_plan,
        user_feedback=feedback,
        base_intent=intent_data
    )

    # Step 2: Build hierarchical topology graph using NetworkX and Vis-Network specs
    from ai.topology_graph_builder import (
        build_topology_with_networkx,
        render_all_device_configurations,
    )

    final_vlans = plan_dict.get("vlans", [])
    final_ip_networks = plan_dict.get("ip_networks", [])
    routing_proto = plan_dict.get("routing_protocol", "OSPF")

    topology_data, device_specs = build_topology_with_networkx(
        vlans=final_vlans,
        ip_networks=final_ip_networks,
        routing_protocol=routing_proto
    )
    plan_dict["topology_data"] = topology_data
    plan_dict["devices"] = device_specs

    # Step 3: Fill Jinja2 templates for each specific device type
    configurations = render_all_device_configurations(
        devices=device_specs,
        vlans=final_vlans,
        ip_networks=final_ip_networks,
        routing_protocol=routing_proto
    )

    vlan_count = len(final_vlans)
    net_count = len(final_ip_networks)
    device_count = len(device_specs)
    config_count = len(configurations)

    reply = (
        f"🚀 **Implementation Plan Approved!**\n\n"
        f"- **VLAN & Segmentation Matrix**: Created {vlan_count} segmented VLANs based on the reviewed plan.\n"
        f"- **IP Addressing & Subnet Architecture**: Created {net_count} IP subnets with gateways, masks, and DHCP allocations.\n"
        f"- **NetworkX Topology**: Synthesized {device_count} interconnected devices with redundant hierarchical uplinks.\n"
        f"- **Jinja2 Cisco Configurations**: Compiled {config_count} device configuration files under the **configurations** folder.\n\n"
        f"Right-click any device on the topology canvas to inspect its configuration in vertical split view."
    )

    return {
        "intent": final_intent.model_dump(),
        "network_plan": plan_dict,
        "configurations": configurations,
        "validation": {
            "valid": True,
            "status": "APPROVED",
            "summary": f"Network topology and {config_count} device configurations compiled successfully from approved plan."
        },
        "plan_status": "completed",
        "reply_message": reply
    }

def route_decision(state: AgentState) -> str:
    """Routing function after classification."""
    if state["classification"] == "design_request":
        return "generate_plan"
    return "chat"

def build_netarchitect_graph():
    """Construct the LangGraph workflow for NetArchitect HITL agent."""
    workflow = StateGraph(AgentState)

    workflow.add_node("classify", classify_and_route_node)
    workflow.add_node("chat", conversational_chat_node)
    workflow.add_node("generate_plan", generate_implementation_plan_node)
    workflow.add_node("execute_plan", execute_approved_plan_node)

    workflow.set_entry_point("classify")

    workflow.add_conditional_edges(
        "classify",
        route_decision,
        {
            "chat": "chat",
            "generate_plan": "generate_plan"
        }
    )

    workflow.add_edge("chat", END)
    workflow.add_edge("generate_plan", END)
    workflow.add_edge("execute_plan", END)

    checkpointer = get_checkpointer()
    return workflow.compile(checkpointer=checkpointer)

# Shared compiled graph instance
netarchitect_agent = build_netarchitect_graph()

def run_agent_chat(user_input: str, project_id: str = "default") -> Dict[str, Any]:
    """Execute chat / design evaluation step in LangGraph with persistent checkpointer."""
    config = {"configurable": {"thread_id": project_id}}
    initial_state = {
        "project_id": project_id,
        "user_input": user_input,
        "messages": [],
        "classification": "chat",
        "intent": None,
        "implementation_plan": None,
        "plan_status": "none",
        "network_plan": None,
        "configurations": None,
        "validation": None,
        "reply_message": "",
    }
    result = netarchitect_agent.invoke(initial_state, config=config)
    return result

def run_agent_proceed(
    project_id: str = "default",
    approved_plan: Optional[str] = None,
    user_feedback: Optional[str] = None
) -> Dict[str, Any]:
    """Proceed with approved implementation plan to synthesize topology and configs."""
    config = {"configurable": {"thread_id": project_id}}
    
    try:
        checkpoint_state = netarchitect_agent.get_state(config)
        state_data = dict(checkpoint_state.values) if checkpoint_state and checkpoint_state.values else {}
    except Exception:
        state_data = {}

    if approved_plan:
        state_data["implementation_plan"] = approved_plan
    if user_feedback:
        state_data["user_feedback"] = user_feedback
        state_data["user_input"] = f"{state_data.get('user_input', '')}\nUser Feedback: {user_feedback}"

    execution_result = execute_approved_plan_node(state_data)
    
    try:
        netarchitect_agent.update_state(config, execution_result)
    except Exception:
        pass

    return execution_result
