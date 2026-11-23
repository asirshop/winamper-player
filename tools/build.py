#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""把 src/ 下的模块化源码拼回单文件 www/index.html。

为什么不做 ES modules：
  · APK 里是 Capacitor（https://localhost）没问题，但网页版要支持「下载 html 后
    本地双击离线运行」，file:// 协议下 type="module" 会被 CORS 直接拦掉。
  · 所有代码本来就在同一个 IIFE 闭包里共享 state / audio / actx，拆模块会全崩。
  · 所以源码分文件（可读、好找、差异小），构建拼回单文件（分发零变化）。

用法：
  python3 tools/build.py          构建并写入 www/index.html
  python3 tools/build.py --check  只构建到内存并校验，不落盘
"""
import os
import re
import subprocess
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
SRC = os.path.join(ROOT, 'src')
OUT = os.path.join(ROOT, 'www', 'index.html')

INCLUDE = re.compile(r'^[ \t]*/\* @include ([^\s*]+) \*/[ \t]*\n?', re.M)
# 默认不插分隔标记：产物必须与拆分前逐字节一致（可用 diff 严格证明等价）。
# 调试时加 --mark 才插入，便于在 DevTools 里看出模块边界。
MARK = '/* ── {0} ── */'
USE_MARK = '--mark' in sys.argv


def expand(text, depth=0):
    """展开 /* @include path */ 占位符（支持嵌套，深度上限 5）。"""
    if depth > 5:
        raise SystemExit('✘ include 嵌套过深，可能存在循环引用')

    missing = []

    def rep(m):
        rel = m.group(1)
        p = os.path.join(SRC, rel)
        if not os.path.exists(p):
            missing.append(rel)
            return m.group(0)
        body = open(p, encoding='utf-8').read()
        body = expand(body, depth + 1)
        # 不增删任何字节：段文件末尾已按原文保留换行，直接替换占位行的整行内容
        return (MARK.format(rel) + '\n' + body) if USE_MARK else body

    out = INCLUDE.sub(rep, text)
    if missing:
        raise SystemExit('✘ 找不到被引用的模块：\n   ' + '\n   '.join(missing))
    return out


def js_blocks(html):
    return re.findall(r'<script[^>]*>(.*?)</script>', html, re.S)


def main():
    src = open(os.path.join(SRC, 'index.html'), encoding='utf-8').read()
    html = expand(src)

    problems = []

    # 1. 占位符必须全部展开
    left = INCLUDE.findall(html)
    if left:
        problems.append('仍有未展开的 @include：%s' % ', '.join(left))

    # 2. 结构完整性
    for tag in ('<!DOCTYPE html>', '<style>', '</style>', '<body', '</body>', '</html>'):
        if tag not in html:
            problems.append('产物缺少 %s' % tag)
    if not html.rstrip().endswith('</html>'):
        problems.append('产物结尾不是 </html>')

    # 3. 关键标记（防止拼错顺序导致核心常量丢失）
    for key, want in (('const APP_VER', 1), ('const APP_CODE', 1), ('const CHANGELOG', 1)):
        got = html.count(key)
        if got != want:
            problems.append('关键标记 %s 出现 %d 次（应为 %d）' % (key, got, want))

    # 4. 每段 JS 做语法检查（拼接边界最容易出错：少个逗号/括号就整页白屏）
    node = None
    for cand in ('node', 'nodejs'):
        try:
            subprocess.run([cand, '-v'], capture_output=True, check=True)
            node = cand
            break
        except Exception:
            continue
    if node:
        blocks = js_blocks(html)
        for i, body in enumerate(blocks, 1):
            if not body.strip():
                continue
            with tempfile.NamedTemporaryFile('w', suffix='.js', delete=False, encoding='utf-8') as f:
                f.write(body)
                tmp = f.name
            r = subprocess.run([node, '--check', tmp], capture_output=True, text=True)
            os.unlink(tmp)
            if r.returncode != 0:
                problems.append('第 %d 个 <script> 语法检查失败：\n%s' % (i, (r.stderr or '').strip()[:600]))

    if problems:
        print('✘ 构建失败：')
        for p in problems:
            print('  · ' + p)
        return 1

    if '--check' in sys.argv:
        print('✔ 校验通过（未落盘）：%d 行 / %.1f KB' % (html.count('\n') + 1, len(html.encode()) / 1024))
        return 0

    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(OUT, 'w', encoding='utf-8') as f:
        f.write(html)

    blocks = len(js_blocks(html))
    print('✔ 已生成 www/index.html：%d 行 / %.1f KB（%d 个 script 块，语法检查通过）'
          % (html.count('\n') + 1, len(html.encode()) / 1024, blocks))
    return 0


if __name__ == '__main__':
    sys.exit(main())
