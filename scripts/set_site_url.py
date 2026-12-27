#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
배포 직전 한 번 실행: 계산기 사이트의 플레이스홀더를 실제 주소로 치환한다.

사용 예)
  python3 scripts/set_site_url.py https://solomargin-calc.pages.dev
  python3 scripts/set_site_url.py https://solomargin-calc.pages.dev \
      --blog-base https://solomargin.blogspot.com \
      --post 1=https://solomargin.blogspot.com/2026/12/gumroad.html \
      --post 3=https://solomargin.blogspot.com/2026/12/bep.html

치환 대상:
  {{SITE_URL}}    → 모든 html + sitemap.xml + robots.txt (canonical, og:url, JSON-LD, sitemap)
  {{BLOG_BASE}}   → html (허브 하단 '솔로수익노트 블로그' 링크) — --blog-base 줄 때만
  {{POST_URL:N}}  → html (계산기 페이지 하단 '솔로수익노트 관련 글' 링크) — --post 줄 때만
                  치환하지 않은 {{POST_URL:N}} 링크는 화면에서 JS가 자동으로 숨긴다.
"""
import argparse
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TARGETS = ["index.html", "digital-platform-net.html", "korea-tax-threshold.html", "break-even-ad-calc.html", "sitemap.xml", "robots.txt"]


def main():
    ap = argparse.ArgumentParser(description="솔로마진 계산기 도메인/링크 플레이스홀더 치환")
    ap.add_argument("site_url", help="계산기 사이트 주소 (예: https://solomargin-calc.pages.dev)")
    ap.add_argument("--blog-base", help="솔로수익노트 블로그 주소 (예: https://solomargin.blogspot.com)")
    ap.add_argument("--post", action="append", default=[], metavar="N=URL", help="블로그 글 N번의 전체 URL (여러 번 사용 가능)")
    ap.add_argument("--dry-run", action="store_true", help="파일을 쓰지 않고 결과만 출력")
    args = ap.parse_args()

    site_url = args.site_url.rstrip("/")
    if not re.match(r"^https?://", site_url):
        print("site_url은 https://로 시작해야 합니다.")
        sys.exit(2)

    posts = {}
    for item in args.post:
        if "=" not in item:
            print("--post 형식은 N=URL 입니다:", item)
            sys.exit(2)
        n, url = item.split("=", 1)
        posts[n.strip()] = url.strip()

    for name in TARGETS:
        path = os.path.join(ROOT, name)
        if not os.path.isfile(path):
            continue
        with open(path, encoding="utf-8") as fh:
            text = fh.read()
        original = text
        text = text.replace("{{SITE_URL}}", site_url)
        if name.endswith(".html"):
            if args.blog_base:
                text = text.replace("{{BLOG_BASE}}", args.blog_base.rstrip("/"))
            for n, url in posts.items():
                text = text.replace("{{POST_URL:%s}}" % n, url)
        if text != original:
            if args.dry_run:
                print("[dry-run] 변경 예정:", name)
            else:
                with open(path, "w", encoding="utf-8") as fh:
                    fh.write(text)
                print("변경:", name)
        if name.endswith(".html"):
            left = sorted(set(re.findall(r"\{\{[A-Z_]+(?::\w+)?\}\}", text)))
            if left:
                print("  남은 플레이스홀더 %s: %s" % (name, ", ".join(left)))
    print("완료:", site_url)


if __name__ == "__main__":
    main()
