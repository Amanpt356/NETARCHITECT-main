"""
Network Topology Graph Builder & Jinja2 Device Configuration Engine
Uses NetworkX to synthesize hierarchical enterprise network topologies
and Jinja2 templates to compile Cisco IOS-XE device configurations.
"""

import os
import networkx as nx
from typing import Dict, Any, List, Tuple
from jinja2 import Environment, FileSystemLoader

TEMPLATES_DIR = os.path.join(
    os.path.dirname(os.path.dirname(os.path.abspath(__file__))),
    "config_generator",
    "templates"
)

jinja_env = Environment(
    loader=FileSystemLoader(TEMPLATES_DIR),
    autoescape=False,
    trim_blocks=True,
    lstrip_blocks=True
)


def build_topology_with_networkx(
    vlans: List[Dict[str, Any]],
    ip_networks: List[Dict[str, Any]],
    routing_protocol: str = "OSPF"
) -> Tuple[Dict[str, Any], List[Dict[str, Any]]]:
    """
    Construct a clean hierarchical topology graph using NetworkX.
    Returns:
    1. topology_data (nodes, edges with coordinates and visual styling for Vis-Network)
    2. device_specs (metadata used by Jinja2 to render device configurations)
    """
    G = nx.Graph()

    # Determine scale
    vlan_count = max(len(vlans), 2)
    access_switch_count = min(max(2, vlan_count), 4)

    # 1. Device definitions
    devices = [
        {
            "id": "Edge-FW1",
            "hostname": "Edge-FW1",
            "label": "Edge-FW1\n(Firepower 1120)",
            "device_type": "Firewall",
            "role": "Perimeter Next-Gen Firewall",
            "model": "Cisco Firepower 1120",
            "level": 0,
            "interfaces": [
                {"name": "GigabitEthernet1/1", "zone_name": "outside", "security_level": 0, "ip_address": "203.0.113.2", "subnet_mask": "255.255.255.248"},
                {"name": "GigabitEthernet1/2", "zone_name": "inside", "security_level": 100, "ip_address": "10.0.0.1", "subnet_mask": "255.255.255.252"}
            ],
            "default_gateway": "203.0.113.1"
        },
        {
            "id": "Core-R1",
            "hostname": "Core-R1",
            "label": "Core-R1\n(Catalyst 8300)",
            "device_type": "Router",
            "role": "Core Enterprise Router",
            "model": "Cisco Catalyst 8300",
            "level": 1,
            "loopback_ip": "10.255.255.1",
            "interfaces": [
                {"name": "GigabitEthernet0/0/0", "description": "Uplink to Edge-FW1", "ip_address": "10.0.0.2", "subnet_mask": "255.255.255.252"},
                {"name": "GigabitEthernet0/0/1", "description": "Downlink to Dist-SW1", "ip_address": "10.0.1.1", "subnet_mask": "255.255.255.252"},
                {"name": "GigabitEthernet0/0/2", "description": "Downlink to Dist-SW2", "ip_address": "10.0.1.5", "subnet_mask": "255.255.255.252"}
            ],
            "ospf_networks": [
                {"network": "10.0.0.0", "wildcard": "0.0.0.3", "area": 0},
                {"network": "10.0.1.0", "wildcard": "0.0.1.255", "area": 0},
                {"network": "10.255.255.1", "wildcard": "0.0.0.0", "area": 0}
            ],
            "ospf_active_interfaces": ["GigabitEthernet0/0/1", "GigabitEthernet0/0/2"]
        },
        {
            "id": "Dist-SW1",
            "hostname": "Dist-SW1",
            "label": "Dist-SW1\n(Catalyst 9300)",
            "device_type": "Distribution Switch",
            "role": "Multilayer Distribution Gateway",
            "model": "Cisco Catalyst 9300-48U",
            "level": 2,
            "loopback_ip": "10.255.255.11",
            "spanning_tree_priority": 24576,
            "interfaces": [
                {"name": "TenGigabitEthernet1/1/1", "description": "Uplink to Core-R1", "is_routed": True, "ip_address": "10.0.1.2", "subnet_mask": "255.255.255.252"},
                {"name": "TenGigabitEthernet1/1/2", "description": "Peer Link to Dist-SW2", "is_trunk": True, "native_vlan": 99, "allowed_vlans": ",".join([str(v["vlan_id"]) for v in vlans] + ["99"])},
                {"name": "GigabitEthernet1/0/1", "description": "Trunk to Access-SW1", "is_trunk": True, "native_vlan": 99, "allowed_vlans": ",".join([str(v["vlan_id"]) for v in vlans] + ["99"])},
                {"name": "GigabitEthernet1/0/2", "description": "Trunk to Access-SW2", "is_trunk": True, "native_vlan": 99, "allowed_vlans": ",".join([str(v["vlan_id"]) for v in vlans] + ["99"])}
            ]
        },
        {
            "id": "Dist-SW2",
            "hostname": "Dist-SW2",
            "label": "Dist-SW2\n(Catalyst 9300)",
            "device_type": "Distribution Switch",
            "role": "Multilayer Distribution Gateway (Secondary)",
            "model": "Cisco Catalyst 9300-48U",
            "level": 2,
            "loopback_ip": "10.255.255.12",
            "spanning_tree_priority": 28672,
            "interfaces": [
                {"name": "TenGigabitEthernet1/1/1", "description": "Uplink to Core-R1", "is_routed": True, "ip_address": "10.0.1.6", "subnet_mask": "255.255.255.252"},
                {"name": "TenGigabitEthernet1/1/2", "description": "Peer Link to Dist-SW1", "is_trunk": True, "native_vlan": 99, "allowed_vlans": ",".join([str(v["vlan_id"]) for v in vlans] + ["99"])},
                {"name": "GigabitEthernet1/0/1", "description": "Trunk to Access-SW1", "is_trunk": True, "native_vlan": 99, "allowed_vlans": ",".join([str(v["vlan_id"]) for v in vlans] + ["99"])},
                {"name": "GigabitEthernet1/0/2", "description": "Trunk to Access-SW2", "is_trunk": True, "native_vlan": 99, "allowed_vlans": ",".join([str(v["vlan_id"]) for v in vlans] + ["99"])}
            ]
        }
    ]

    # Add access switches
    for idx in range(1, access_switch_count + 1):
        vlan_ref = vlans[(idx - 1) % len(vlans)]["vlan_id"] if vlans else 10
        devices.append({
            "id": f"Access-SW{idx}",
            "hostname": f"Access-SW{idx}",
            "label": f"Access-SW{idx}\n(Catalyst 9200L)",
            "device_type": "Access Switch",
            "role": f"Access Port Density (VLAN {vlan_ref})",
            "model": "Cisco Catalyst 9200L-48P",
            "level": 3,
            "management_vlan": 99,
            "management_ip": f"10.99.0.1{idx}",
            "default_gateway": "10.99.0.1",
            "interfaces": [
                {"name": "GigabitEthernet1/0/49", "description": "Uplink to Dist-SW1", "is_trunk": True, "native_vlan": 99, "allowed_vlans": ",".join([str(v["vlan_id"]) for v in vlans] + ["99"])},
                {"name": "GigabitEthernet1/0/50", "description": "Uplink to Dist-SW2", "is_trunk": True, "native_vlan": 99, "allowed_vlans": ",".join([str(v["vlan_id"]) for v in vlans] + ["99"])},
                {"name": "GigabitEthernet1/0/1", "description": f"User Workstations (VLAN {vlan_ref})", "access_vlan": vlan_ref},
                {"name": "GigabitEthernet1/0/2", "description": f"User Workstations (VLAN {vlan_ref})", "access_vlan": vlan_ref}
            ]
        })

    # Add nodes to NetworkX graph
    for d in devices:
        G.add_node(d["id"], **d)

    # Add edges to NetworkX graph
    G.add_edge("Edge-FW1", "Core-R1", label="10G Point-to-Point", link_type="Routed")
    G.add_edge("Core-R1", "Dist-SW1", label="10G OSPF Routed", link_type="Routed")
    G.add_edge("Core-R1", "Dist-SW2", label="10G OSPF Routed", link_type="Routed")
    G.add_edge("Dist-SW1", "Dist-SW2", label="20G LACP Trunk", link_type="Trunk")

    for idx in range(1, access_switch_count + 1):
        sw_id = f"Access-SW{idx}"
        G.add_edge("Dist-SW1", sw_id, label="1G 802.1Q Trunk", link_type="Trunk")
        G.add_edge("Dist-SW2", sw_id, label="1G 802.1Q Trunk", link_type="Trunk")

    # Compute hierarchical coordinates
    # Level 0 (FW): y=60
    # Level 1 (Core): y=180
    # Level 2 (Dist): y=320
    # Level 3 (Access): y=460
    level_nodes: Dict[int, List[str]] = {}
    for node_id, data in G.nodes(data=True):
        lvl = data.get("level", 2)
        level_nodes.setdefault(lvl, []).append(node_id)

    vis_nodes = []
    centerX = 500

    # Color Palette for Vis-Network
    color_map = {
        "Firewall": {"background": "#2c1517", "border": "#f14c4c", "text": "#f14c4c", "icon": "🛡️"},
        "Router": {"background": "#141d2b", "border": "#007acc", "text": "#4fc1ff", "icon": "🌐"},
        "Distribution Switch": {"background": "#24182b", "border": "#c586c0", "text": "#ce9178", "icon": "🔀"},
        "Access Switch": {"background": "#12251f", "border": "#4ec9b0", "text": "#4ec9b0", "icon": "🔌"}
    }

    for lvl, nids in level_nodes.items():
        y = 70 + (lvl * 135)
        count = len(nids)
        spacing = 240 if count <= 2 else 180
        total_width = (count - 1) * spacing
        start_x = centerX - (total_width / 2)

        for i, nid in enumerate(nids):
            x = start_x + (i * spacing)
            node_data = G.nodes[nid]
            dev_type = node_data.get("device_type", "Router")
            styling = color_map.get(dev_type, color_map["Router"])

            vis_nodes.append({
                "id": nid,
                "label": f"{styling['icon']} {node_data['hostname']}\n[{dev_type}]",
                "title": f"<b>{node_data['hostname']}</b><br/>Role: {node_data['role']}<br/>Model: {node_data['model']}<br/>Right-click to View Config",
                "device_type": dev_type,
                "role": node_data["role"],
                "model": node_data["model"],
                "level": lvl,
                "x": int(x),
                "y": int(y),
                "shape": "box",
                "margin": 10,
                "borderWidth": 1.5,
                "color": {
                    "background": styling["background"],
                    "border": styling["border"],
                    "highlight": {"background": "#1e2a38", "border": "#3794ff"},
                    "hover": {"background": "#1e2a38", "border": "#3794ff"}
                },
                "font": {
                    "color": "#e0e0e0",
                    "face": "monospace",
                    "size": 11,
                    "multi": "html"
                },
                "shadow": {"enabled": True, "color": "rgba(0,0,0,0.4)", "size": 6}
            })

    vis_edges = []
    for u, v, data in G.edges(data=True):
        link_type = data.get("link_type", "Trunk")
        is_routed = link_type == "Routed"

        vis_edges.append({
            "id": f"{u}-{v}",
            "from": u,
            "to": v,
            "label": data.get("label", ""),
            "color": {"color": "#007acc" if is_routed else "#4ec9b0", "highlight": "#ffffff"},
            "width": 2 if is_routed else 1.5,
            "dashes": False,
            "smooth": {"type": "cubicBezier", "roundness": 0.2},
            "font": {"color": "#888888", "size": 9, "align": "middle", "background": "#141414"}
        })

    topology_data = {
        "nodes": vis_nodes,
        "edges": vis_edges
    }

    return topology_data, devices


def render_all_device_configurations(
    devices: List[Dict[str, Any]],
    vlans: List[Dict[str, Any]],
    ip_networks: List[Dict[str, Any]],
    routing_protocol: str = "OSPF"
) -> Dict[str, str]:
    """
    Render Cisco configuration scripts using Jinja2 templates for each device.
    """
    configurations = {}

    for dev in devices:
        dev_type = dev.get("device_type")
        context = {
            **dev,
            "vlans": vlans,
            "ip_networks": ip_networks,
            "routing_protocol": routing_protocol,
            "domain_name": "corp.netarchitect.io"
        }

        try:
            if dev_type == "Firewall":
                template = jinja_env.get_template("firewall.j2")
            elif dev_type == "Router":
                template = jinja_env.get_template("router.j2")
            elif dev_type == "Distribution Switch":
                template = jinja_env.get_template("multilayer_switch.j2")
            else:
                template = jinja_env.get_template("access_switch.j2")

            config_text = template.render(**context)
            configurations[dev["hostname"]] = config_text
        except Exception as e:
            print(f"[NetArchitect Config Engine] Jinja2 template error for {dev['hostname']}: {e}")
            # Robust fallback config
            configurations[dev["hostname"]] = f"! Configuration for {dev['hostname']}\nhostname {dev['hostname']}\n!\nend\n"

    return configurations
