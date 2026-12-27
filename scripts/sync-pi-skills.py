#!/usr/bin/env python3
"""Generate blood-vibe/skills_catalog.blood from curated Pareto skills in pi-tools/skills/.

Keeps starter skill bodies concise and low-bloat for small-RAM Win7 laptops while
preserving the core operational discipline of each pi-tools skill.
"""
import re
from pathlib import Path

PI_TOOLS_SKILLS = Path("/home/albert/git/pi-tools/skills")

CURATED_SLUGS = [
    # Pateto / pstack (Lauren Tan's potato pyramid — vendored in pi-tools)
    "create-verification-skill",
    "maintain-verification-skill",
    "correct",
    "unslop",
    "no-comments",
    "architect",
    "benchmark-checklist",
    "principle-prove-it-works",
    "principle-fix-root-causes",
    "principle-encode-lessons-in-structure",
    "principle-minimize-reader-load",
    "principle-experience-first",
    # Core pi-tools authoring, docs, engineering & teaching skills
    "writing-for-agents",
    "workflow-authoring",
    "technical-writing",
    "documentation-review",
    "diagnosing-bugs",
    "code-review",
    "tdd",
    "codebase-design",
    "grilling",
    "handoff",
    "teach",
]

MAX_BODY_CHARS = 1800


def parse_skill_md(path: Path, slug: str) -> dict:
    raw = path.read_text(encoding="utf-8")
    name = slug
    desc = ""
    body = raw
    m = re.match(r"^---\s*\n(.*?)\n---\s*\n(.*)$", raw, re.DOTALL)
    if m:
        fm, body = m.group(1), m.group(2)
        for line in fm.splitlines():
            if line.startswith("name:"):
                name = line.split(":", 1)[1].strip().strip("'\"")
            elif line.startswith("description:"):
                desc = line.split(":", 1)[1].strip().strip("'\"")
    body = body.strip()
    if slug == "workflow-authoring":
        body = (
            "Author custom declarative JSON statechart workflows in `<project>/.agents/workflows/<name>.json` "
            "or `~/.blood-vibe/workflows/<name>.json`.\n\n"
            "Schema:\n"
            "- `id`, `name`, `initial`, `states: [{ name, kind, command, prompt, max_retries, on_success, on_fail, on_approve, on_reject, skills }]`\n"
            "- `kind` is one of `shell`, `agent`, `approval`, `terminal`.\n"
            "- Use `{{input.task}}` and `{{<state>.output}}` template variables to pass context between stages.\n"
            "- Always include an `approval` gate before destructive or high-impact stages.\n"
            "- Keep terminal states explicit (`completed`, `failed`, `cancelled`)."
        )
    elif len(body) > MAX_BODY_CHARS:
        cut = body[:MAX_BODY_CHARS].rsplit("\n", 1)[0].strip()
        body = cut + "\n\n(Condensed from pi-tools/skills/" + slug + "/SKILL.md)"
    if not desc:
        desc = f"Curated starter skill from pi-tools ({slug})."
    return {"id": slug, "name": name, "description": desc, "body": body}


def q(s: str) -> str:
    return (
        '"'
        + s.replace("\\", "\\\\")
        .replace('"', '\\"')
        .replace("$", "$$")
        .replace("\r\n", "\n")
        .replace("\n", "\\n")
        + '"'
    )


def render_blood(items: list[dict]) -> str:
    lines = [
        "/// Curated Pareto starter skills ingested from pi-tools/skills/.",
        "/// Regenerate with: python3 scripts/sync-pi-skills.py",
        "namespace blood_vibe.skills_catalog;",
        "",
        "@derive(Eq, Show)",
        "pub struct StarterSkill {",
        "    pub id: str",
        "    pub name: str",
        "    pub description: str",
        "    pub body: str",
        "}",
        "",
        "pub fn starter_skills() -> Vec<StarterSkill> {",
        "    let out: Vec<StarterSkill> = Vec.new()",
    ]
    for it in items:
        lines.append("    out.push(StarterSkill {")
        lines.append(f"        id: {q(it['id'])},")
        lines.append(f"        name: {q(it['name'])},")
        lines.append(f"        description: {q(it['description'])},")
        lines.append(f"        body: {q(it['body'])},")
        lines.append("    })")
    lines += [
        "    out",
        "}",
        "",
        "pub fn find_starter_skill(id: str) -> Option<StarterSkill> {",
        "    for item in starter_skills() {",
        "        if item.id == id {",
        "            return .Some(item.clone())",
        "        }",
        "    }",
        "    .None",
        "}",
        "",
    ]
    return "\n".join(lines)


def main() -> None:
    items = []
    for slug in CURATED_SLUGS:
        md = PI_TOOLS_SKILLS / slug / "SKILL.md"
        if md.exists():
            items.append(parse_skill_md(md, slug))
    repo_root = Path(__file__).resolve().parent.parent
    out = repo_root / "skills_catalog.blood"
    out.write_text(render_blood(items), encoding="utf-8")
    print(f"Wrote {out} ({len(items)} starter skills)")


if __name__ == "__main__":
    main()
