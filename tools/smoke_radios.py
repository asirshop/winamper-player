#!/usr/bin/env python3
"""v1.9.31 电台清单专项校验：JSON 与内置兜底一致、数量、全 HTTPS、分组、无已失效台。"""
import json, re, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
j = json.loads((ROOT / "radios.json").read_text(encoding="utf-8"))
radios = j["radios"]
src = (ROOT / "src/js/17-radio.js").read_text(encoding="utf-8")
block = src.split("var RADIO_BUILTIN=[", 1)[1].split("];", 1)[0]
builtin = re.findall(r"\{name:'([^']+)',url:'([^']+)',group:'([^']+)'\}", block)
expect = [(x["name"], x["url"], x["group"]) for x in radios]

assert len(radios) == 40, f"电台数量应为 40，实际 {len(radios)}"
assert expect == builtin, "线上清单与内置兜底不一致"
assert all(u.startswith("https://") for _, u, _ in expect), "存在非 HTTPS 电台"
assert all(1 <= len(n) <= 40 for n, _, _ in expect), "电台名超长或为空"
assert len(set(u for _, u, _ in expect)) == len(expect), "存在重复 URL"
assert not any("5022379" in u for _, u, _ in expect), "已 404 的星空电台未清除"
groups = set(g for _, _, g in expect)
assert groups == {"音乐", "综合", "曲艺故事", "特色"}, f"分组异常: {groups}"
doms = set(u.split("/")[2] for _, u, _ in expect)
assert len(doms) >= 15, f"服务商分散不足: {len(doms)}"

html = (ROOT / "www/index.html").read_text(encoding="utf-8")
assert "APP_VER  = '1.9.31'" in html, "单文件版本不对"
assert "891线上音乐台" in html, "新电台未打入单文件"
assert "5022379" not in html, "失效电台仍在单文件中"

print(f"通过：40 个电台 / {len(doms)} 家服务商 / 4 个分组 / 全 HTTPS / 清单与内置一致")
