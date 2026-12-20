"""Compare a run's metrics with thresholds.yaml and with the saved baseline."""
from __future__ import annotations

import os

import yaml

THRESHOLDS = os.path.join("evals", "thresholds.yaml")


def load_thresholds(path: str = THRESHOLDS) -> dict:
    with open(path, encoding="utf-8") as f:
        return yaml.safe_load(f)


def evaluate(layers: dict, baseline: dict | None, thresholds: dict) -> list[dict]:
    max_drop = thresholds.get("regression", {}).get("max_drop", 0.05)
    out = []
    for layer, rules in thresholds.items():
        if layer == "regression":
            continue
        for metric, rule in rules.items():
            value = (layers.get(layer) or {}).get(metric)
            gate = {"layer": layer, "metric": metric, "value": value,
                    "hard": bool(rule.get("hard")), "baseline": None}
            if "min" in rule:
                gate["threshold"], gate["direction"] = rule["min"], "min"
            else:
                gate["threshold"], gate["direction"] = rule["max"], "max"
            if value is None:
                gate["status"], gate["reason"] = "not_run", "layer not run in this mode"
                out.append(gate)
                continue
            ok = value >= gate["threshold"] if gate["direction"] == "min" else value <= gate["threshold"]
            gate["status"] = "pass" if ok else "fail"
            gate["reason"] = "" if ok else ("below floor" if gate["direction"] == "min" else "above ceiling")
            base = ((baseline or {}).get("layers", {}).get(layer) or {}).get(metric)
            if base is not None and not gate["hard"]:
                gate["baseline"] = base
                worse = (base - value) if gate["direction"] == "min" else (value - base)
                if worse > max_drop + 1e-9:
                    gate["status"] = "fail"
                    gate["reason"] = f"regressed {worse:.3f} vs baseline (max {max_drop})"
            out.append(gate)
    return out


def summarize(gates: list[dict]) -> dict:
    count = lambda s: sum(g["status"] == s for g in gates)
    return {"passed": count("pass"), "failed": count("fail"), "not_run": count("not_run"),
            "ok": count("fail") == 0}
