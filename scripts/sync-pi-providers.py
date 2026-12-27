#!/usr/bin/env python3
"""Generate blood-vibe/providers_catalog.blood from Pi's upstream provider definitions.

Reads optional ~/.pi/agent/models-store.json for live OpenRouter models and combines
them with Pi's curated upstream OpenAI-compatible provider endpoints (zero secrets).
"""
import json
import os
from pathlib import Path

UPSTREAM_PROVIDERS = [
    {
        "id": "openrouter",
        "name": "OpenRouter",
        "base_url": "https://openrouter.ai/api/v1",
        "env_var": "OPENROUTER_API_KEY",
        "default_model": "deepseek/deepseek-v4.1-flash",
        "models": [
            "deepseek/deepseek-v4.1-flash",
            "mistralai/mistral-5-flash",
            "openai/gpt-5-mini",
            "anthropic/claude-sonnet-4.5",
            "google/gemini-2.5-flash",
        ],
    },
    {
        "id": "openai",
        "name": "OpenAI",
        "base_url": "https://api.openai.com/v1",
        "env_var": "OPENAI_API_KEY",
        "default_model": "gpt-4.1-mini",
        "models": ["gpt-4.1-mini", "gpt-4.1", "o4-mini"],
    },
    {
        "id": "deepseek",
        "name": "DeepSeek",
        "base_url": "https://api.deepseek.com/v1",
        "env_var": "DEEPSEEK_API_KEY",
        "default_model": "deepseek-chat",
        "models": ["deepseek-chat", "deepseek-reasoner"],
    },
    {
        "id": "mistral",
        "name": "Mistral",
        "base_url": "https://api.mistral.ai/v1",
        "env_var": "MISTRAL_API_KEY",
        "default_model": "mistral-small-latest",
        "models": ["mistral-small-latest", "codestral-latest", "mistral-large-latest"],
    },
    {
        "id": "groq",
        "name": "Groq",
        "base_url": "https://api.groq.com/openai/v1",
        "env_var": "GROQ_API_KEY",
        "default_model": "llama-3.3-70b-versatile",
        "models": ["llama-3.3-70b-versatile", "qwen/qwen3-32b"],
    },
    {
        "id": "cerebras",
        "name": "Cerebras",
        "base_url": "https://api.cerebras.ai/v1",
        "env_var": "CEREBRAS_API_KEY",
        "default_model": "llama-3.3-70b",
        "models": ["llama-3.3-70b", "qwen-3-32b"],
    },
    {
        "id": "xai",
        "name": "xAI",
        "base_url": "https://api.x.ai/v1",
        "env_var": "XAI_API_KEY",
        "default_model": "grok-3-mini",
        "models": ["grok-3-mini", "grok-3"],
    },
    {
        "id": "fireworks",
        "name": "Fireworks AI",
        "base_url": "https://api.fireworks.ai/inference/v1",
        "env_var": "FIREWORKS_API_KEY",
        "default_model": "accounts/fireworks/models/deepseek-v3",
        "models": ["accounts/fireworks/models/deepseek-v3"],
    },
    {
        "id": "together",
        "name": "Together AI",
        "base_url": "https://api.together.xyz/v1",
        "env_var": "TOGETHER_API_KEY",
        "default_model": "deepseek-ai/DeepSeek-V3",
        "models": ["deepseek-ai/DeepSeek-V3", "meta-llama/Llama-3.3-70B-Instruct-Turbo"],
    },
    {
        "id": "nvidia",
        "name": "NVIDIA NIM",
        "base_url": "https://integrate.api.nvidia.com/v1",
        "env_var": "NVIDIA_API_KEY",
        "default_model": "meta/llama-3.3-70b-instruct",
        "models": ["meta/llama-3.3-70b-instruct"],
    },
    {
        "id": "huggingface",
        "name": "Hugging Face",
        "base_url": "https://router.huggingface.co/v1",
        "env_var": "HF_TOKEN",
        "default_model": "Qwen/Qwen2.5-Coder-32B-Instruct",
        "models": ["Qwen/Qwen2.5-Coder-32B-Instruct"],
    },
    {
        "id": "vercel-ai-gateway",
        "name": "Vercel AI Gateway",
        "base_url": "https://ai-gateway.vercel.sh/v1",
        "env_var": "AI_GATEWAY_API_KEY",
        "default_model": "openai/gpt-4.1-mini",
        "models": ["openai/gpt-4.1-mini"],
    },
    {
        "id": "ollama",
        "name": "Ollama (Local)",
        "base_url": "http://127.0.0.1:11434/v1",
        "env_var": "",
        "default_model": "qwen2.5-coder:7b",
        "models": ["qwen2.5-coder:7b", "llama3.2", "deepseek-r1:8b"],
    },
    {
        "id": "lmstudio",
        "name": "LM Studio (Local)",
        "base_url": "http://127.0.0.1:1234/v1",
        "env_var": "",
        "default_model": "local-model",
        "models": ["local-model"],
    },
]


def enrich_from_pi_store(providers: list[dict]) -> None:
    store_path = Path.home() / ".pi" / "agent" / "models-store.json"
    if not store_path.exists():
        return
    try:
        data = json.loads(store_path.read_text(encoding="utf-8"))
    except Exception:
        return
    or_entry = data.get("openrouter", {})
    or_models = [
        m["id"]
        for m in or_entry.get("models", [])
        if isinstance(m, dict)
        and isinstance(m.get("id"), str)
        and not m["id"].startswith("~")
        and m.get("api") in ("openai-completions", "openai-responses", None)
    ]
    if or_models:
        for p in providers:
            if p["id"] == "openrouter":
                merged = list(p["models"])
                for mid in or_models:
                    if mid not in merged and any(
                        k in mid for k in ("deepseek-v4.1-flash", "mistral-5-flash", "qwen", "coder", "flash")
                    ):
                        merged.append(mid)
                    if len(merged) >= 12:
                        break
                p["models"] = merged
                break


def q(s: str) -> str:
    return '"' + s.replace("\\", "\\\\").replace('"', '\\"') + '"'


def render_blood(providers: list[dict]) -> str:
    lines = [
        "/// Upstream provider presets ingested from Pi agent harness.",
        "/// Regenerate with: python3 scripts/sync-pi-providers.py",
        "namespace blood_vibe.providers_catalog;",
        "",
        "@derive(Eq, Show)",
        "pub struct UpstreamProvider {",
        "    pub id: str",
        "    pub name: str",
        "    pub base_url: str",
        "    pub env_var: str",
        "    pub default_model: str",
        "    pub models: Vec<str>",
        "}",
        "",
        "pub fn upstream_providers() -> Vec<UpstreamProvider> {",
        "    let out: Vec<UpstreamProvider> = Vec.new()",
    ]
    for p in providers:
        models_lit = ", ".join(q(m) for m in p["models"])
        lines.append("    out.push(UpstreamProvider {")
        lines.append(f"        id: {q(p['id'])},")
        lines.append(f"        name: {q(p['name'])},")
        lines.append(f"        base_url: {q(p['base_url'])},")
        lines.append(f"        env_var: {q(p['env_var'])},")
        lines.append(f"        default_model: {q(p['default_model'])},")
        lines.append(f"        models: [{models_lit}],")
        lines.append("    })")
    lines += [
        "    out",
        "}",
        "",
        "pub fn find_upstream_provider(id: str) -> Option<UpstreamProvider> {",
        "    for p in upstream_providers() {",
        "        if p.id == id {",
        "            return .Some(p.clone())",
        "        }",
        "    }",
        "    .None",
        "}",
        "",
    ]
    return "\n".join(lines)


def main() -> None:
    providers = [dict(p, models=list(p["models"])) for p in UPSTREAM_PROVIDERS]
    enrich_from_pi_store(providers)
    repo_root = Path(__file__).resolve().parent.parent
    out_path = repo_root / "providers_catalog.blood"
    out_path.write_text(render_blood(providers), encoding="utf-8")
    print(f"Wrote {out_path} ({len(providers)} upstream providers)")


if __name__ == "__main__":
    main()
