#!/usr/bin/env python3
"""
ClickUp Team Dashboard — Data Capture Script
Fetches all tasks from the SEOmonitor Maintenance list via ClickUp API.
Works locally (with .env or env vars) and in GitHub Actions.
"""

import json
import os
import re
import sys
from datetime import datetime

import requests

# ── Configuration ──────────────────────────────────────────
API_BASE = "https://api.clickup.com/api/v2"
TEAM_ID = "2179830"
MAINTENANCE_LIST = "SEOmonitor: Maintenance"
OUTPUT_FILE = os.path.join(os.path.dirname(os.path.dirname(__file__)), "clickup_data.json")


def get_api_key():
    """Get ClickUp API key from env var."""
    key = os.environ.get("CLICKUP_API_KEY")
    if not key:
        # Try loading from .env in parent workspace
        env_file = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(__file__))), ".env")
        if os.path.exists(env_file):
            with open(env_file) as f:
                for line in f:
                    if line.strip().startswith("CLICKUP_API_KEY"):
                        key = line.strip().split("=", 1)[1].strip().strip('"').strip("'")
                        break
    if not key:
        raise ValueError("CLICKUP_API_KEY not set. Set it as an env var or in ../.env")
    return key


def parse_task_type(name):
    """Extract [type] from task name, e.g. [bug], [improvement]."""
    match = re.match(r'\[(\w+)\]', name.lower())
    return match.group(1) if match else "other"


def parse_task_module(name):
    """Extract [module] from task name, e.g. [rt], [writer]."""
    matches = re.findall(r'\[(\w[\w\s\-]*)\]', name.lower())
    if len(matches) >= 2:
        return matches[1]
    return "general"


def fetch_all_tasks(api_key):
    """Fetch all tasks from the workspace."""
    headers = {"Authorization": api_key}
    all_tasks = []
    page = 0

    print("📡 Fetching tasks from ClickUp...")

    while True:
        url = f"{API_BASE}/team/{TEAM_ID}/task"
        params = {
            "page": page,
            "subtasks": "true",
            "include_closed": "true",
            "order_by": "updated",
            "reverse": "true",
        }

        resp = requests.get(url, headers=headers, params=params)
        if resp.status_code != 200:
            print(f"❌ API error {resp.status_code}: {resp.text[:200]}", file=sys.stderr)
            break

        data = resp.json()
        tasks = data.get("tasks", [])
        if not tasks:
            break

        all_tasks.extend(tasks)
        print(f"   Page {page}: {len(tasks)} tasks (total: {len(all_tasks)})")

        if data.get("last_page", True):
            break
        page += 1

    return all_tasks


def process_tasks(raw_tasks):
    """Transform raw API tasks into dashboard-friendly records."""
    now = datetime.now()
    records = []

    for t in raw_tasks:
        # Only include tasks from the Maintenance list
        if t.get("list", {}).get("name", "") != MAINTENANCE_LIST:
            continue
        # Parse dates
        created = int(t.get("date_created", "0")) / 1000
        updated = int(t.get("date_updated", "0")) / 1000
        due_ts = t.get("due_date")
        due = int(due_ts) / 1000 if due_ts else None

        created_dt = datetime.fromtimestamp(created) if created else now
        age_days = (now - created_dt).days

        # Overdue?
        is_overdue = False
        if due:
            is_overdue = datetime.fromtimestamp(due) < now and t.get("status", {}).get("status", "").lower() not in ["closed", "done"]

        status = t.get("status", {}).get("status", "unknown").lower()
        assignees = [
            {"id": a.get("id"), "name": a.get("username", "Unknown"), "initials": a.get("initials", "?")}
            for a in t.get("assignees", [])
        ]

        records.append({
            "id": t.get("id"),
            "name": t.get("name", "Untitled"),
            "status": status,
            "type": parse_task_type(t.get("name", "")),
            "module": parse_task_module(t.get("name", "")),
            "assignees": assignees,
            "url": t.get("url", ""),
            "priority": t.get("priority", {}).get("priority", "none") if t.get("priority") else "none",
            "created": created_dt.isoformat(),
            "age_days": age_days,
            "is_overdue": is_overdue,
            "list": t.get("list", {}).get("name", "Unknown"),
        })

    return records


def build_dashboard_data(records):
    """Aggregate records into dashboard-ready stats."""
    now = datetime.now()

    # Status counts
    status_counts = {}
    for r in records:
        s = r["status"]
        status_counts[s] = status_counts.get(s, 0) + 1

    # Open vs closed
    closed_statuses = {"closed", "done", "completed"}
    open_tasks = [r for r in records if r["status"] not in closed_statuses]
    closed_tasks = [r for r in records if r["status"] in closed_statuses]

    # Closed in last 7 days
    seven_days_ago = (now.timestamp() - 7 * 86400)
    closed_recent = [r for r in closed_tasks
                     if datetime.fromisoformat(r["created"]).timestamp() > seven_days_ago - 30 * 86400]

    # Workload per member (open tasks only)
    workload = {}
    for r in open_tasks:
        for a in r["assignees"]:
            name = a["name"]
            workload[name] = workload.get(name, 0) + 1

    # Task types (open only)
    type_counts = {}
    for r in open_tasks:
        t = r["type"]
        type_counts[t] = type_counts.get(t, 0) + 1

    # Module counts (open only)
    module_counts = {}
    for r in open_tasks:
        m = r["module"]
        module_counts[m] = module_counts.get(m, 0) + 1

    # Priority distribution (open only)
    priority_counts = {}
    for r in open_tasks:
        p = r["priority"]
        priority_counts[p] = priority_counts.get(p, 0) + 1

    # In progress count
    in_progress = len([r for r in open_tasks if r["status"] == "in progress"])
    todo_reported = len([r for r in open_tasks if r["status"] in ("to do", "reported")])
    overdue = len([r for r in open_tasks if r["is_overdue"]])

    return {
        "captured_at": now.isoformat(),
        "summary": {
            "total_open": len(open_tasks),
            "in_progress": in_progress,
            "todo_reported": todo_reported,
            "closed_recent": len(closed_recent),
            "overdue": overdue,
            "total_all": len(records),
        },
        "status_counts": status_counts,
        "workload": workload,
        "type_counts": type_counts,
        "module_counts": module_counts,
        "priority_counts": priority_counts,
        "tasks": open_tasks,  # Full open task list for the table
    }


def main():
    api_key = get_api_key()
    raw_tasks = fetch_all_tasks(api_key)
    print(f"\n📦 Fetched {len(raw_tasks)} total tasks")

    records = process_tasks(raw_tasks)
    data = build_dashboard_data(records)

    with open(OUTPUT_FILE, "w") as f:
        json.dump(data, f, indent=2)

    s = data["summary"]
    print(f"\n✅ Dashboard data saved to {OUTPUT_FILE}")
    print(f"   Open: {s['total_open']} | In Progress: {s['in_progress']} | To Do/Reported: {s['todo_reported']} | Overdue: {s['overdue']}")


if __name__ == "__main__":
    try:
        main()
    except Exception as e:
        print(f"❌ Error: {e}", file=sys.stderr)
        sys.exit(1)
