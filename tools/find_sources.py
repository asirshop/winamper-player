#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""批量实测公开音乐 API 候选源：搜索 + 播放链接 + 音频头。"""
import json, urllib.request, urllib.parse, concurrent.futures

UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120 Safari/537.36'
TIMEOUT = 12

# (base, kind) —— kind: gd = api.php?types=... ; meting = ?server=...&type=...
CANDS = [
    ('https://music-api.gdstudio.xyz/api.php', 'gd'),      # 原内置（已知可能挂）
    ('https://api.metowolf.com/api.php', 'gd'),
    ('https://music.averean.com/api.php', 'gd'),
    ('https://api.qqsuu.cn/api/dm-music', 'gd'),
    ('https://metingapi.vercel.app/api.php', 'gd'),
    ('https://music-api.jerryyang.cn/api.php', 'gd'),
    ('https://api.dukech.cn/api.php', 'gd'),
    ('https://music-api.itian.cc/api.php', 'gd'),
    ('https://api.wuuhan.cn/api.php', 'gd'),
    ('https://api.injahow.cn/meting/', 'meting'),
    ('https://api.meting.ltd/api.php', 'meting'),
    ('https://meting-api.vercel.app/api', 'meting'),
    ('https://api.oioweb.cn/api/meting', 'meting'),
    ('https://api.pearktrue.cn/api/music/', 'meting'),
    ('https://api.tangdou.top/api/music', 'meting'),
]


def get(url):
    req = urllib.request.Request(url, headers={'User-Agent': UA, 'Accept': '*/*'})
    with urllib.request.urlopen(req, timeout=TIMEOUT) as r:
        return r.read().decode('utf-8', 'ignore')


def test(cand):
    base, kind = cand
    name = base.replace('https://', '').split('/')[0]
    out = {'base': base, 'kind': kind, 'name': name}
    try:
        if kind == 'gd':
            url = base + '?types=search&source=netease&name=' + urllib.parse.quote('晴天') + '&count=3'
        else:
            url = base + '?server=netease&type=search&name=' + urllib.parse.quote('晴天')
        raw = get(url)
        d = json.loads(raw)
        # 归一化为列表
        if isinstance(d, dict):
            for k in ('data', 'result', 'songs', 'list'):
                if isinstance(d.get(k), list):
                    d = d[k]; break
        songs = d if isinstance(d, list) else []
        out['search'] = len(songs)
        if songs:
            first = songs[0] if isinstance(songs[0], dict) else {}
            sid = str(first.get('id') or first.get('url_id') or '')
            out['sample'] = (first.get('name') or first.get('title') or '')[:30]
            out['sid'] = sid
            # 播放链接
            try:
                if kind == 'gd':
                    purl = base + '?types=url&source=netease&id=' + sid + '&br=320'
                else:
                    purl = base + '?server=netease&type=url&id=' + sid
                pj = json.loads(get(purl))
                if isinstance(pj, dict):
                    purl2 = pj.get('url')
                elif isinstance(pj, list) and pj:
                    purl2 = pj[0].get('url')
                else:
                    purl2 = None
                out['play'] = bool(purl2)
                if purl2:
                    try:
                        req = urllib.request.Request(purl2, headers={'User-Agent': UA, 'Range': 'bytes=0-4095'})
                        with urllib.request.urlopen(req, timeout=8) as r:
                            head = r.read(4096)
                            ct = (r.headers.get('Content-Type') or '').lower()
                        out['audio'] = bool(head) and ('audio' in ct or 'mpeg' in ct or 'octet' in ct or head[:3] == b'ID3' or head[4:8] == b'ftyp')
                    except Exception as e:
                        out['audio'] = False
                        out['audio_err'] = str(e)[:60]
            except Exception as e:
                out['play'] = False
                out['play_err'] = str(e)[:60]
        else:
            out['note'] = raw[:120].replace('\n', ' ')
    except Exception as e:
        out['search'] = 0
        out['note'] = str(e)[:80]
    return out


with concurrent.futures.ThreadPoolExecutor(max_workers=8) as ex:
    results = list(ex.map(test, CANDS))

for r in results:
    flags = ''.join([
        'S' if r.get('search') else '-',
        'P' if r.get('play') else '-',
        'A' if r.get('audio') else '-',
    ])
    print('[%s] %-38s %-7s n=%-3s %s' % (
        flags, r['name'], r['kind'], r.get('search', 0),
        r.get('sample') or r.get('note', '')))
    if r.get('play_err'):
        print('      play_err:', r['play_err'])
    if r.get('audio_err'):
        print('      audio_err:', r['audio_err'])
print('\nS=search ok  P=play url ok  A=audio bytes ok')
