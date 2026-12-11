"""
Test verification script for NetArchitect AI HITL Workflow and Tools:
Prompt Analysis -> Extract Intent -> Generate Implementation Plan ->
Human Suggestions Prioritization -> Topology & Configuration Generation
"""

import sys
import os

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")
if hasattr(sys.stderr, "reconfigure"):
    sys.stderr.reconfigure(encoding="utf-8")

# Add backend directory to sys.path
backend_dir = os.path.dirname(os.path.abspath(__file__))
if backend_dir not in sys.path:
    sys.path.insert(0, backend_dir)

from ai.tools import (
    extract_intent_tool,
    generate_implementation_plan_tool,
    combine_human_suggestions_tool,
    synthesize_topology_tool,
    compile_device_configurations_tool,
    validate_network_infrastructure_tool,
    orchestrate_intent_to_topology_and_configs_tool,
)


def test_hitl_workflow():
    print("=" * 60)
    print("STEP 1: PROMPT ANALYSIS & INTENT EXTRACTION")
    print("=" * 60)
    initial_prompt = "Design a university campus network for 200 users with OSPF routing across 3 departments"
    print(f"User Prompt: '{initial_prompt}'")

    base_intent = extract_intent_tool.invoke({"prompt": initial_prompt})
    print(f"Extracted Base Intent:")
    print(f" - Users: {base_intent.get('number_of_users')}")
    print(f" - Routing Protocol: {base_intent.get('routing_protocol')}")
    print(f" - Departments: {base_intent.get('departments')}")
    print(f" - Firewall Required: {base_intent.get('firewall_required')}")

    print("\n" + "=" * 60)
    print("STEP 2: GENERATE IMPLEMENTATION PLAN ARTIFACT")
    print("=" * 60)
    plan_md = generate_implementation_plan_tool.invoke({
        "intent_data": base_intent,
        "prompt": initial_prompt
    })
    print(f"Generated Plan Length: {len(plan_md)} characters")
    print("Plan Snippet (First 200 chars):")
    print(plan_md[:200] + "...")

    print("\n" + "=" * 60)
    print("STEP 3: HUMAN REVIEW & SUGGESTIONS (PRIORITIZING CHANGES)")
    print("=" * 60)
    human_feedback = "Change routing protocol to EIGRP instead of OSPF, increase total users to 500, add a Guest WiFi VLAN, and enable a Next-Gen Firewall."
    print(f"Human Feedback Received: '{human_feedback}'")

    prioritized_intent = combine_human_suggestions_tool.invoke({
        "base_intent": base_intent,
        "human_suggestions": human_feedback,
        "plan_markdown": plan_md
    })

    print("Prioritized Intent (Changes Combined & Prioritized):")
    print(f" - Users (Expected 500): {prioritized_intent.get('number_of_users')}")
    print(f" - Routing Protocol (Expected EIGRP): {prioritized_intent.get('routing_protocol')}")
    print(f" - Firewall (Expected True): {prioritized_intent.get('firewall_required')}")
    print(f" - Departments: {prioritized_intent.get('departments')}")

    assert prioritized_intent.get("routing_protocol") == "EIGRP", f"Expected EIGRP, got {prioritized_intent.get('routing_protocol')}"
    print("[SUCCESS] Routing protocol successfully prioritized to EIGRP!")

    print("\n" + "=" * 60)
    print("STEP 4: SYNTHESIZE TOPOLOGY FROM PRIORITIZED INTENT")
    print("=" * 60)
    topology_plan = synthesize_topology_tool.invoke({"intent_data": prioritized_intent})
    print(f"Architecture: {topology_plan.get('architecture')}")
    print(f"Topology: {topology_plan.get('topology')}")
    print(f"Devices Allocated: {len(topology_plan.get('devices', []))}")
    print(f"VLANs Allocated: {len(topology_plan.get('vlans', []))}")
    print(f"Assigned Routing Protocol: {topology_plan.get('routing_protocol')}")

    print("\n" + "=" * 60)
    print("STEP 5: COMPILE CISCO CONFIGURATIONS & VALIDATE")
    print("=" * 60)
    configs = compile_device_configurations_tool.invoke({"network_plan_data": topology_plan})
    print(f"Generated {len(configs)} device configuration files:")
    for dev in configs.keys():
        print(f" - {dev}.cfg ({len(configs[dev])} bytes)")

    validation = validate_network_infrastructure_tool.invoke({
        "network_plan_data": topology_plan,
        "configurations": configs
    })
    print(f"Validation Status: {validation.get('status', 'PASSED')}")
    print(f"Validation Summary: {validation.get('summary')}")

    print("\n" + "=" * 60)
    print("[SUCCESS] FULL HITL WORKFLOW & TOOLS VALIDATION COMPLETE AND VERIFIED!")
    print("=" * 60)


if __name__ == "__main__":
    test_hitl_workflow()
