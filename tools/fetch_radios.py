#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""从蜻蜓 FM 公开目录接口生成 radios.json（分类、按热度、多线路备用）。
用法：python3 tools/fetch_radios.py [每类数量，默认30] [生成内置数量，默认10]
生成两份：radios.json（全量清单，托管 Gitee）与 src/js/17-radio.js 里的 RADIO_BUILTIN 片段。
原有非蜻蜓的精选电台保留在清单尾部（组不变）。
"""
import json, re, sys, time, urllib.request, urllib.parse
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PER_CAT = int(sys.argv[1]) if len(sys.argv) > 1 else 30
BUILTIN_N = int(sys.argv[2]) if len(sys.argv) > 2 else 10
GROUPS = {
    '音乐台': '音乐', '资讯台': '资讯', '交通台': '交通', '经济台': '经济',
    '文艺台': '文艺', '都市台': '都市', '体育台': '体育', '双语台': '双语',
    '综合台': '综合', '生活台': '生活', '旅游台': '旅游', '曲艺台': '曲艺故事', '方言台': '方言',
}
UA = {'User-Agent': 'Mozilla/5.0 (Linux; Android 12) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36'}

def get_json(url, timeout=15):
    req = urllib.request.Request(url, headers=UA)
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return json.loads(r.read().decode('utf-8', 'replace'))

def streams(qid):
    return [
        f'https://lhttp.qtfm.cn/live/{qid}/64k.mp3',
        f'https://lhttp.qingting.fm/live/{qid}/64k.mp3',
        f'https://lhttp-hw.qtfm.cn/live/{qid}/64k.mp3',
        f'https://lhttp.qtfm.cn/live/{qid}/24k.mp3',
    ]

def fetch_network(out, seen_id, seen_name, cap=80):
    """蜻蜓「网络台」（region.title=网络台，互联网电台，如两广之声/AsiaFM/清晨音乐台）。
    这类台不在 categories 接口里，只能从 /channels 全量目录中按 region 过滤。"""
    n = 0
    for page in range(1, 20):
        try:
            arr = get_json(f'https://rapi.qingting.fm/channels?page={page}&pagesize=100').get('Data') or []
        except Exception as e:
            print('warn network page', page, e); break
        if not arr: break
        for it in arr:
            if ((it.get('region') or {}).get('title') or '') != '网络台': continue
            qid = it.get('content_id')
            name = (it.get('title') or '').strip()
            if not qid or not name or qid in seen_id: continue
            norm = re.sub(r'[\s·\-_（）()【】\[\]]', '', name).lower()
            if norm in seen_name: continue
            seen_id.add(qid); seen_name.add(norm)
            s = streams(qid)
            out.append({'name': name[:40], 'url': s[0], 'alt': s[1:], 'group': '网络台', 'qid': qid})
            n += 1
            if n >= cap: break
        if n >= cap: break
        time.sleep(0.05)
    print(f"网络台 -> 网络台: {n}")

def main():
    cats = get_json('https://rapi.qingting.fm/categories')['Data']['channel_categories']
    out, seen_id, seen_name = [], set(), set()
    # 先收「网络台」，避免被后面的分类接口重复吞并到音乐/资讯等组
    fetch_network(out, seen_id, seen_name)
    for c in cats:
        g = GROUPS.get(c['title'], c['title'].replace('台', ''))
        url = f"https://rapi.qingting.fm/categories/{c['id']}/channels?page=1&pagesize={min(100, PER_CAT * 3)}"
        try:
            arr = get_json(url).get('Data') or []
        except Exception as e:
            print('warn', c['title'], e); continue
        n = 0
        for it in arr:
            qid = it.get('content_id')
            name = (it.get('title') or '').strip()
            if not qid or not name or qid in seen_id: continue
            norm = re.sub(r'[\s·\-_（）()【】\[\]]', '', name).lower()
            if norm in seen_name: continue
            seen_id.add(qid); seen_name.add(norm)
            s = streams(qid)
            out.append({'name': name[:40], 'url': s[0], 'alt': s[1:], 'group': g, 'qid': qid})
            n += 1
            if n >= PER_CAT: break
        print(f"{c['title']} -> {g}: {n}")
        time.sleep(0.05)

    # 保留原先的非蜻蜓精选（离线组里的特色台）
    old = json.loads((ROOT / 'radios.json').read_text(encoding='utf-8'))
    for x in old.get('radios', []):
        u = x.get('url', '')
        if 'qtfm.cn' in u or 'qingting.fm' in u: continue
        if x.get('name') in seen_name: continue
        out.append({'name': x['name'], 'url': u, 'group': x.get('group', '特色')})
        seen_name.add(x['name'])

    doc = {
        'desc': 'WINAMPER 金玉版 · 网络电台清单（蜻蜓 FM 全分类热门台 + 多线路 HTTPS MP3 备用流；播放器自动切换线路）',
        'updatedAt': time.strftime('%Y-%m-%d'),
        'radios': out,
    }
    (ROOT / 'radios.json').write_text(json.dumps(doc, ensure_ascii=False, indent=2), encoding='utf-8')
    print('total', len(out))

    # 生成内置兜底：每类前 BUILTIN_N 个 + 非蜻蜓精选
    picked, cnt = [], {}
    for x in out:
        if x.get('qid'):
            cnt[x['group']] = cnt.get(x['group'], 0) + 1
            lim = 60 if x['group'] == '网络台' else BUILTIN_N
            if cnt[x['group']] > lim: continue
        picked.append(x)
    lines = []
    for x in picked:
        item = {'name': x['name'], 'url': x['url'], 'group': x['group']}
        if x.get('alt'): item['alt'] = x['alt']
        lines.append('  ' + json.dumps(item, ensure_ascii=False))
    js = (ROOT / 'src/js/17-radio.js')
    s = js.read_text(encoding='utf-8')
    block = 'var RADIO_BUILTIN=[\n' + ',\n'.join(lines) + '\n];'
    s2, nsub = re.subn(r'var RADIO_BUILTIN=\[.*?\n\];', block, s, count=1, flags=re.S)
    if nsub != 1:
        raise SystemExit('RADIO_BUILTIN 块未找到')
    js.write_text(s2, encoding='utf-8')
    print('builtin', len(picked))

if __name__ == '__main__':
    main()
