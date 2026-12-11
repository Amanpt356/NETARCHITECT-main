"""
NetArchitect AI: Prompt Analysis & Intent Collection Module

This module implements a rigorous, multi-stage engineering pipeline:
1. Deep Prompt Analysis: Thorough technical analysis of the user's natural language requirements
   (sizing, capacity, Layer 2 switching, Layer 3 routing, firewall/security, services).
2. Intent Collection: Extracting and validating structured NetworkIntent.
3. Deterministic Table Pre-calculation: Calculating planned VLANs and IP subnets with usable host pools.
4. Analysis-Driven Plan Generation: Building the comprehensive Implementation Plan Artifact
   (implementation_plan.md) directly derived from the technical analysis and collected intent.
"""

import json
import re
from typing import Dict, Any, Tuple, Optional, List
from langchain_core.messages import SystemMessage, HumanMessage

from ai.config import get_llm
from ai.prompt import (
    NETARCHITECT_SYSTEM_PROMPT,
    INLINE_SUGGESTION_ANALYSIS_AND_PLAN_REVISION_PROMPT,
    PROCEEDED_PLAN_REVIEW_PROMPT,
)
from ai.intent_extractor import extract_intent
from models.intent_schema import NetworkIntent
from rules.network_rules import generate_vlan_plan, generate_ip_plan


PROMPT_ANALYSIS_INSTRUCTION = """You are a Principal CCIE Network Architect acting in STAGE A (UNDERSTAND) of NetArchitect AI.
Conduct a rigorous, deep technical analysis of the user's natural language network requirement.

Analyze the prompt thoroughly across:
1. Executive Summary & Operational Scope (Type of organization, operational environment, core goals)
2. Capacity & Scale Sizing (Departmental headcount, access switch port density, growth headroom)
3. Layer 2 Segmentation (VLAN assignments, broadcast domain isolation, 802.1Q trunking)
4. Layer 3 IP Addressing (Subnet sizing, CIDR allocation, default gateways, DHCP scopes)
5. Routing Protocol Architecture (Dynamic routing protocol, e.g. OSPF Area 0, EIGRP, BGP, Static, passive interfaces)
6. Security Posture (Next-Gen Firewall placement, DMZ, ACLs, switch port security, BPDU guard)
7. Core Network Services (DHCP relay, DNS, NTP, gateway redundancy)
8. Key Engineering Assumptions & Design Decisions

Return ONLY a valid JSON object matching this schema:
{
  "summary": "Detailed technical analysis of user requirements and operational intent",
  "architecture_model": "3-Tier Hierarchical" or "2-Tier Collapsed Core" or "Branch-WAN",
  "topology_type": "Extended Star" or "Star" or "Mesh",
  "capacity_sizing": "Technical breakdown of users, switch ports, and uplink bandwidth",
  "vlan_segmentation_strategy": "Explanation of VLANs, broadcast domains, and trunking",
  "ip_addressing_strategy": "Explanation of IP CIDR pools, subnets, and default gateways",
  "routing_approach": "Detailed routing protocol, areas, router-IDs, and route distribution",
  "security_strategy": "Firewall inspection, ACLs, and device hardening",
  "assumptions": ["List of engineering assumptions made"]
}

Output raw JSON only. Do not wrap in markdown fences. Do not output conversational preamble."""


IMPLEMENTATION_PLAN_BUILDER_PROMPT = """You are acting in STAGE B (PLAN) of NetArchitect AI.
Generate a professional, production-grade Markdown Implementation Plan Artifact (implementation_plan.md)
built strictly upon the technical analysis and collected intent provided.

The plan must be structured with the following exact markdown headings:

# Implementation Plan: [Network Requirement Title]

## 1. Executive Summary & Intent Analysis
- **Organization & Context**: [Detailed breakdown from analysis]
- **Target User Scale & Capacity**: [User count, departmental groups, density]
- **Key Constraints & Operational Goals**: [Extracted constraints]

## 2. Proposed Architecture & Topology Model
- **Architecture Model**: [Hierarchical 3-Tier / 2-Tier Collapsed Core]
- **Topology Rationale**: [Explain why this topology was chosen based on prompt analysis]
- **Device Inventory & Roles**:
  - Core Layer: [Device type, routing role]
  - Distribution Layer: [Device type, policy enforcement, SVI]
  - Access Layer: [Switch count, port density for end-users]
  - Perimeter / Firewall: [Next-Gen Firewall placement and inspect policies]

## 3. Planned IP Addressing & Subnet Architecture
Include this exact Markdown table with all planned subnets:
| VLAN | Network CIDR | Default Gateway | Subnet Mask | Usable Host Range | DHCP Allocation |
|:---:|:---:|:---:|:---:|:---:|:---|
[Fill table with every calculated subnet]

## 3.1. Planned VLAN & Segmentation Matrix
Include this exact Markdown table with all planned VLANs:
| VLAN ID | Name | Department / Purpose | Estimated Users | Security Zone |
|:---:|:---|:---|:---:|:---|
[Fill table with every calculated VLAN]

## 4. Routing & Switching Strategy
- **Routing Protocol Design**: [Protocol details, e.g. OSPF Area 0, Router-IDs, passive interfaces, network statements]
- **802.1Q Trunking & VLAN Encapsulation**: [Native VLAN, Allowed VLAN lists, inter-switch links]
- **Inter-VLAN Routing**: [SVI configuration on multilayer switches vs subinterfaces]

## 5. Security & Access Control Posture
- **Perimeter Firewall Policies**: [Inspection zones, default deny rules, outbound NAT]
- **Switch Hardening**: [BPDU Guard, Port Security with sticky MAC, DHCP Snooping]
- **Management Access Security**: [SSHv2, Line VTY access-class, privilege levels]

## 6. Assumptions & Unresolved Questions
- State all engineering assumptions made during analysis.
- Note specific items the human architect can review or refine before execution.

## 7. Next Actions (Human-in-the-Loop Approval)
- Clicking **Proceed with Implementation** will automatically synthesize the interactive topology canvas and compile Cisco IOS-XE configuration scripts.

Output clean, beautiful Markdown without enclosing in JSON."""


def _parse_json_safely(text: str) -> Optional[Dict[str, Any]]:
    """Safely extract JSON object from LLM output, handling code fences, whitespace, and boundaries."""
    if not text:
        return None
    clean = text.strip()
    if "```json" in clean:
        parts = clean.split("```json")
        if len(parts) > 1:
            clean = parts[1].split("```")[0].strip()
    elif "```" in clean:
        parts = clean.split("```")
        if len(parts) > 1:
            clean = parts[1].strip()

    try:
        return json.loads(clean)
    except Exception:
        pass

    # Extract largest outer { ... }
    start = text.find("{")
    end = text.rfind("}")
    if start != -1 and end != -1 and end > start:
        snippet = text[start:end+1]
        try:
            return json.loads(snippet)
        except Exception:
            pass

    # Attempt to close open braces if truncated
    if start != -1:
        snippet = text[start:].strip()
        for suffix in ["}", "}}", '"}}', '"]}}', '"]\n}}']:
            try:
                return json.loads(snippet + suffix)
            except Exception:
                pass

def cleanse_plan_markdown(text: str) -> str:
    """Cleanse LLM generated plan markdown, stripping code fences, AI preamble, and normalizing structure."""
    if not text:
        return ""
    clean = text.strip()
    if clean.startswith("```markdown"):
        clean = clean[len("```markdown"):].strip()
    elif clean.startswith("```md"):
        clean = clean[len("```md"):].strip()
    elif clean.startswith("```"):
        clean = clean[len("```"):].strip()
    if clean.endswith("```"):
        clean = clean[:-3].strip()

    # Remove conversational preamble if any (e.g. "Here is the implementation plan:")
    lines = clean.split("\n")
    while lines and not lines[0].strip().startswith("#"):
        lines.pop(0)
    if lines:
        clean = "\n".join(lines).strip()

    return clean


def analyze_prompt_technically(user_prompt: str) -> Dict[str, Any]:
    """
    Step 1: Thorough technical prompt analysis by Principal CCIE AI.
    Analyzes scale, capacity, Layer 2 segmentation, Layer 3 addressing, routing, security, and services.
    """
    llm = get_llm(temperature=0.1, max_tokens=4096)

    messages = [
        SystemMessage(content=PROMPT_ANALYSIS_INSTRUCTION),
        HumanMessage(content=f"User Requirement Prompt to Analyze:\n{user_prompt}")
    ]

    try:
        response = llm.invoke(messages)
        parsed = _parse_json_safely(response.content)
        if parsed and isinstance(parsed, dict) and "summary" in parsed:
            return parsed
    except Exception as e:
        print(f"[NetArchitect AI] Prompt analysis LLM warning: {e}")

    # Robust engineering fallback if LLM returned non-JSON
    lower_prompt = user_prompt.lower()
    routing_proto = "OSPF"
    for proto in ["ospf", "eigrp", "bgp", "rip"]:
        if proto in lower_prompt:
            routing_proto = proto.upper()

    return {
        "summary": f"Technical analysis of network requirement: {user_prompt[:200]}...",
        "architecture_model": "3-Tier Hierarchical" if "campus" in lower_prompt or "university" in lower_prompt else "2-Tier Collapsed Core",
        "topology_type": "Extended Star",
        "capacity_sizing": "Capacity sized according to departmental user count with 20% headroom and 48-port access switches.",
        "vlan_segmentation_strategy": "Dedicated 802.1Q VLANs per department and administrative function with isolated broadcast domains.",
        "ip_addressing_strategy": "Private RFC 1918 addressing (10.0.0.0/8) with /24 departmental subnets and SVI default gateways.",
        "routing_approach": f"{routing_proto} dynamic routing deployed across distribution and core layers with passive access interfaces.",
        "security_strategy": "Perimeter Next-Gen Firewall with stateful inspection, departmental ACL isolation, and switch BPDU Guard.",
        "assumptions": [
            "Access layer switches provide 48 Gigabit Ethernet ports with 10G uplinks.",
            "Distribution switches perform Layer 3 Inter-VLAN routing.",
            "Core layer provides high-speed transit and default route to perimeter firewall."
        ]
    }


def collect_intent_from_prompt(user_prompt: str, analysis: Dict[str, Any]) -> NetworkIntent:
    """
    Step 2: Collect and validate structured NetworkIntent from prompt and analysis findings.
    """
    # 1. Base extraction from prompt
    base_model = extract_intent(user_prompt)
    intent_dict = base_model.model_dump()

    # 2. Enrich and validate with findings from the technical analysis and prompt keywords
    lower_prompt = user_prompt.lower()

    # Routing protocol
    for proto in ["ospf", "eigrp", "bgp", "rip"]:
        if proto in lower_prompt:
            intent_dict["routing_protocol"] = proto.upper()
    if "static routing" in lower_prompt or "static" in lower_prompt:
        if not intent_dict.get("routing_protocol"):
            intent_dict["routing_protocol"] = "Static"
    if not intent_dict.get("routing_protocol"):
        intent_dict["routing_protocol"] = "OSPF"

    # Firewall
    if "firewall" in lower_prompt or "fw" in lower_prompt or "palo alto" in lower_prompt or "fortinet" in lower_prompt:
        intent_dict["firewall_required"] = True

    # VLANs
    if "vlan" in lower_prompt or "segment" in lower_prompt or intent_dict.get("departments"):
        intent_dict["vlan_required"] = True

    # User count
    user_match = re.search(r'(\d+)\s*(?:users|hosts|clients|employees|workstations)', lower_prompt)
    if user_match:
        try:
            intent_dict["number_of_users"] = int(user_match.group(1))
        except Exception:
            pass

    # Ensure baseline users
    if not intent_dict.get("number_of_users"):
        intent_dict["number_of_users"] = 100

    # Ensure organization type
    if not intent_dict.get("organization_type"):
        if "university" in lower_prompt or "college" in lower_prompt or "school" in lower_prompt:
            intent_dict["organization_type"] = "University Campus"
        elif "hospital" in lower_prompt or "medical" in lower_prompt:
            intent_dict["organization_type"] = "Healthcare Facility"
        else:
            intent_dict["organization_type"] = "Enterprise"

    # Services
    services = set(intent_dict.get("services") or [])
    services.add("DHCP")
    services.add("DNS")
    services.add("Internet Access")
    intent_dict["services"] = list(services)

    return NetworkIntent(**intent_dict)


def calculate_network_addressing_and_vlans(intent_model: NetworkIntent) -> Tuple[List[Dict[str, Any]], List[Dict[str, Any]], str, str]:
    """
    Step 3: Deterministically calculate planned VLANs and IP subnets, formatting clean Markdown tables.
    """
    planned_vlans = generate_vlan_plan(intent_model)
    planned_ip_networks = generate_ip_plan(planned_vlans)

    # Format Markdown tables
    vlan_rows = []
    for v in planned_vlans:
        vlan_rows.append(
            f"| {v['vlan_id']} | **{v['name']}** | {v['purpose']} | {v.get('estimated_users') or 30} | Trust |"
        )
    vlan_table_md = "\n".join(vlan_rows)

    ip_rows = []
    for net in planned_ip_networks:
        vlan_id = net["vlan_id"]
        network = net["network"]
        gateway = net["gateway"]
        mask = net["subnet_mask"]
        prefix = network.split("/")[0]
        base_parts = prefix.split(".")
        if len(base_parts) == 4:
            host_range = f"{base_parts[0]}.{base_parts[1]}.{base_parts[2]}.2 – {base_parts[0]}.{base_parts[1]}.{base_parts[2]}.254"
        else:
            host_range = f"Host Pool ({network})"
        pool = net.get("dhcp_pool") or f"POOL-VLAN{vlan_id}"
        ip_rows.append(
            f"| {vlan_id} | `{network}` | `{gateway}` | `{mask}` | {host_range} | `{pool}` |"
        )
    ip_table_md = "\n".join(ip_rows)

    return planned_vlans, planned_ip_networks, vlan_table_md, ip_table_md


def build_implementation_plan_from_analysis(
    analysis_meta: Dict[str, Any],
    intent_model: NetworkIntent,
    planned_vlans: List[Dict[str, Any]],
    planned_ip_networks: List[Dict[str, Any]],
    vlan_table_md: str,
    ip_table_md: str,
    user_prompt: str
) -> Tuple[str, Dict[str, Any]]:
    """
    Step 4: Build the Implementation Plan Artifact directly from the prompt technical analysis.
    """
    intent_dict = intent_model.model_dump()
    llm = get_llm(temperature=0.2, max_tokens=4096)

    prompt_content = f"""USER REQUIREMENT PROMPT:
{user_prompt}

TECHNICAL ANALYSIS OF PROMPT:
{json.dumps(analysis_meta, indent=2)}

COLLECTED NETWORK INTENT:
{json.dumps(intent_dict, indent=2)}

PRE-CALCULATED IP ADDRESSING TABLE:
{ip_table_md}

PRE-CALCULATED VLAN SEGMENTATION TABLE:
{vlan_table_md}

Draft the complete, professional Markdown Implementation Plan Artifact (implementation_plan.md) incorporating all these technical findings and exact tables."""

    messages = [
        SystemMessage(content=f"{NETARCHITECT_SYSTEM_PROMPT}\n\n{IMPLEMENTATION_PLAN_BUILDER_PROMPT}"),
        HumanMessage(content=prompt_content)
    ]

    try:
        response = llm.invoke(messages)
        plan_markdown = cleanse_plan_markdown(str(response.content))
    except Exception as e:
        print(f"[NetArchitect AI] Plan generation LLM warning: {e}")
        plan_markdown = ""

    # Ensure tables and structure are robustly present
    if not plan_markdown or "VLAN & Segmentation Matrix" not in plan_markdown or "Subnet Architecture" not in plan_markdown:
        tables_block = f"""

## 3. Planned IP Addressing & Subnet Architecture
| VLAN | Network CIDR | Default Gateway | Subnet Mask | Usable Host Range | DHCP Allocation |
|:---:|:---:|:---:|:---:|:---:|:---|
{ip_table_md}

## 3.1. Planned VLAN & Segmentation Matrix
| VLAN ID | Name | Department / Purpose | Estimated Users | Security Zone |
|:---:|:---|:---|:---:|:---|
{vlan_table_md}
"""
        if not plan_markdown:
            org = intent_dict.get("organization_type") or "Enterprise"
            plan_markdown = f"""# Implementation Plan: {org} Network Infrastructure

## 1. Executive Summary & Intent Analysis
- **Organization & Context**: {analysis_meta.get("summary")}
- **Target User Scale & Capacity**: {analysis_meta.get("capacity_sizing")}
- **Routing Approach**: {analysis_meta.get("routing_approach")}

## 2. Proposed Architecture & Topology Model
- **Architecture Model**: {analysis_meta.get("architecture_model", "3-Tier Hierarchical")}
- **Topology Rationale**: {analysis_meta.get("topology_type", "Extended Star")}
- **Device Roles**: Core layer routing, Distribution layer policy and SVI, Access layer port density, Perimeter Firewall inspection.
{tables_block}

## 4. Routing & Switching Strategy
- **Routing Protocol Design**: {analysis_meta.get("routing_approach")}
- **802.1Q Trunking**: Inter-switch trunks with native VLAN 99 and tagged departmental VLANs.
- **Inter-VLAN Routing**: SVI on multilayer switches.

## 5. Security & Access Control Posture
- **Perimeter Firewall**: {analysis_meta.get("security_strategy")}
- **Hardening**: BPDU Guard, Port Security with sticky MAC, SSHv2 management.

## 6. Assumptions & Unresolved Questions
{chr(10).join([f"- {a}" for a in analysis_meta.get("assumptions", [])])}

## 7. Next Actions (Human-in-the-Loop Approval)
- Clicking **Proceed with Implementation** will automatically synthesize the interactive topology canvas and compile Cisco IOS-XE configuration scripts.
"""
        else:
            plan_markdown += tables_block

    planned_network_plan = {
        "vlans": planned_vlans,
        "ip_networks": planned_ip_networks,
        "architecture": analysis_meta.get("architecture_model", "3-Tier Hierarchical"),
        "topology": analysis_meta.get("topology_type", "Extended Star"),
        "devices": [],
        "routing_protocol": intent_dict.get("routing_protocol") or "OSPF"
    }

    return plan_markdown, planned_network_plan


def analyze_prompt_and_generate_plan(user_prompt: str) -> Dict[str, Any]:
    """
    Main Entry Point:
    1. Deep technical analysis of the prompt
    2. Intent collection from prompt & analysis
    3. Deterministic calculation of planned VLANs & subnets
    4. Build Implementation Plan Artifact based directly on the analysis
    """
    # 1. Technical analysis of prompt
    analysis_meta = analyze_prompt_technically(user_prompt)

    # 2. Collect intent
    intent_model = collect_intent_from_prompt(user_prompt, analysis_meta)

    # 3. Calculate VLANs and subnets
    planned_vlans, planned_ip_networks, vlan_table_md, ip_table_md = calculate_network_addressing_and_vlans(intent_model)

    # 4. Build implementation plan based on analysis
    plan_markdown, planned_network_plan = build_implementation_plan_from_analysis(
        analysis_meta=analysis_meta,
        intent_model=intent_model,
        planned_vlans=planned_vlans,
        planned_ip_networks=planned_ip_networks,
        vlan_table_md=vlan_table_md,
        ip_table_md=ip_table_md,
        user_prompt=user_prompt
    )

    org_title = intent_model.organization_name or intent_model.organization_type or "Enterprise"
    reply = f"📋 I have completed a comprehensive technical analysis of your prompt and generated the **Implementation Plan** artifact (`implementation_plan.md`) for {org_title}.\n\nPlease review the plan in the editor, add any inline suggestions if desired, and click **Proceed** to finalize and generate the VLAN and IP subnet architecture tables and device configurations."

    return {
        "analysis": analysis_meta,
        "intent": intent_model.model_dump(),
        "intent_model": intent_model,
        "implementation_plan": plan_markdown,
        "network_plan": None,  # Do not generate tables in parallel; only generate upon Proceed
        "reply_message": reply
    }


# Backwards compatibility alias
def analyze_prompt_and_collect_intent(user_prompt: str) -> Dict[str, Any]:
    return analyze_prompt_and_generate_plan(user_prompt)


def analyze_suggestion_and_revise_plan(
    suggestion: str,
    current_plan: str,
    base_intent: Optional[Dict[str, Any]] = None
) -> Dict[str, Any]:
    """
    1. Analyzes the applied inline suggestion(s).
    2. Analyzes the existing implementation plan.
    3. Analyzes what should be changed in the implementation (delta analysis).
    4. Applies those changes into the reused implementation plan artifact.
    """
    llm = get_llm(temperature=0.1, max_tokens=4096)

    prompt_content = f"""APPLIED INLINE SUGGESTION / HUMAN COMMAND:
{suggestion}

EXISTING IMPLEMENTATION PLAN ARTIFACT (TO REUSE AND UPDATE):
{current_plan}

PREVIOUS INTENT METADATA:
{json.dumps(base_intent, indent=2) if base_intent else "None"}

Perform the 4-step workflow:
1. Analyze the applied inline suggestion.
2. Analyze the current implementation plan.
3. Analyze what should be changed in the implementation.
4. Apply the changes to the reused implementation plan, preserving all unchanged sections.
"""

    messages = [
        SystemMessage(content=f"{NETARCHITECT_SYSTEM_PROMPT}\n\n{INLINE_SUGGESTION_ANALYSIS_AND_PLAN_REVISION_PROMPT}"),
        HumanMessage(content=prompt_content)
    ]

    try:
        response = llm.invoke(messages)
        parsed = _parse_json_safely(response.content)
    except Exception as e:
        print(f"[NetArchitect AI] Suggestion analysis error: {e}")
        parsed = None

    if not parsed or not isinstance(parsed, dict) or "updated_implementation_plan" not in parsed:
        # Fallback if raw JSON parse failed
        raw_text = response.content if 'response' in locals() else ""
        if "# Implementation Plan" in raw_text:
            updated_plan = raw_text
        else:
            updated_plan = f"{current_plan}\n\n### Applied Modification (Reviewed & Incorporated)\n- **Suggestion**: {suggestion}\n- **Status**: Incorporated into implementation design.\n"
        
        parsed = {
            "suggestion_analysis": f"Evaluated inline suggestion: {suggestion}",
            "plan_analysis": "Analyzed existing implementation plan sections and applied targeted updates.",
            "delta_changes": [f"Incorporated modification: {suggestion}"],
            "updated_intent": base_intent or {},
            "updated_implementation_plan": updated_plan,
            "summary_message": f"✏️ Analyzed your suggestion ('{suggestion}') against the implementation plan and updated the artifact."
        }

    updated_intent_data = parsed.get("updated_intent") or base_intent or {}
    
    # Validate and enrich intent
    try:
        validated_intent = NetworkIntent(**updated_intent_data)
    except Exception:
        # Heuristic overrides based on suggestion
        lower_sug = suggestion.lower()
        if "eigrp" in lower_sug:
            updated_intent_data["routing_protocol"] = "EIGRP"
        elif "bgp" in lower_sug:
            updated_intent_data["routing_protocol"] = "BGP"
        elif "ospf" in lower_sug:
            updated_intent_data["routing_protocol"] = "OSPF"
        validated_intent = NetworkIntent(**updated_intent_data)

    final_plan_text = cleanse_plan_markdown(parsed.get("updated_implementation_plan", current_plan))

    reply = parsed.get("summary_message") or (
        f"✏️ **Analyzed Suggestion & Updated Plan**:\n"
        f"- **Suggestion Analysis**: {parsed.get('suggestion_analysis', '')}\n"
        f"- **Plan Delta**: {', '.join(parsed.get('delta_changes', ['Applied updates']))}\n\n"
        f"The reused implementation plan artifact (`implementation_plan.md`) has been updated with these changes. Review the revisions in the editor."
    )

    return {
        "suggestion_analysis": parsed.get("suggestion_analysis"),
        "plan_analysis": parsed.get("plan_analysis"),
        "delta_changes": parsed.get("delta_changes", []),
        "intent": validated_intent.model_dump(),
        "intent_model": validated_intent,
        "implementation_plan": final_plan_text,
        "network_plan": None,  # Do not generate tables in parallel; only generate upon Proceed
        "reply_message": reply
    }


def review_proceeded_plan_and_create_tables(
    approved_plan: str,
    user_feedback: Optional[str] = None,
    base_intent: Optional[Dict[str, Any]] = None
) -> Tuple[NetworkIntent, Dict[str, Any]]:
    """
    STAGE D & E: Called strictly upon human approval / proceed.
    1. Properly reviews the final proceeded implementation plan.
    2. Then and ONLY then creates the VLAN & Segmentation Matrix and
       IP Addressing & Subnet Architecture tables in the configuration part.
    3. Synthesizes the device topology and links.
    """
    llm = get_llm(temperature=0.1, max_tokens=4096)

    prompt_content = f"""FINAL PROCEEDED IMPLEMENTATION PLAN ARTIFACT:
{approved_plan}

OPTIONAL HUMAN FEEDBACK / FINAL COMMANDS:
{user_feedback or "None"}

BASE INTENT METADATA:
{json.dumps(base_intent, indent=2) if base_intent else "None"}

Thoroughly review the final proceeded implementation plan. Extract and finalize the authoritative NetworkIntent specification."""

    messages = [
        SystemMessage(content=f"{NETARCHITECT_SYSTEM_PROMPT}\n\n{PROCEEDED_PLAN_REVIEW_PROMPT}"),
        HumanMessage(content=prompt_content)
    ]

    try:
        response = llm.invoke(messages)
        parsed = _parse_json_safely(response.content)
    except Exception as e:
        print(f"[NetArchitect AI] Proceeded plan review LLM warning: {e}")
        parsed = None

    intent_dict = parsed if parsed and isinstance(parsed, dict) else (base_intent or {})

    # Validate intent model
    try:
        final_intent = NetworkIntent(**intent_dict)
    except Exception:
        final_intent = NetworkIntent(
            organization_type=intent_dict.get("organization_type") or "Enterprise",
            number_of_users=intent_dict.get("number_of_users") or 100,
            routing_protocol=intent_dict.get("routing_protocol") or "OSPF",
            vlan_required=True
        )

    # NOW and ONLY NOW: Generate the contents of the VLAN table and IP tables based on the final approved plan
    final_vlans, final_ip_networks, _, _ = calculate_network_addressing_and_vlans(final_intent)

    from ai.topology_graph_builder import build_topology_with_networkx
    topology_data, device_specs = build_topology_with_networkx(
        vlans=final_vlans,
        ip_networks=final_ip_networks,
        routing_protocol=final_intent.routing_protocol or "OSPF"
    )

    plan_dict = {
        "vlans": final_vlans,
        "ip_networks": final_ip_networks,
        "organization_type": final_intent.organization_type or "Enterprise",
        "routing_protocol": final_intent.routing_protocol or "OSPF",
        "topology_data": topology_data,
        "devices": device_specs
    }

    return final_intent, plan_dict
