#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
솔로마진 계산기 3종 자동 검증 스크립트
- 실제 배포용 JS 파일(data.js / common.js / 각 계산기 JS)을 QuickJS로 실행해 수식을 검증한다.
- 기획안(TOP 2) 단위 테스트 + 경계값/예외 케이스 + HTML↔JS id 연결 검사 + JSON-LD 파싱 검사.

실행:  python3 tests/run_tests.py
"""
import json
import os
import re
import sys

try:
    import quickjs
except ImportError:  # pragma: no cover
    print("quickjs 패키지가 필요합니다: pip install quickjs")
    sys.exit(2)

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
JS_FILES = [
    os.path.join(ROOT, "assets", "js", "data.js"),
    os.path.join(ROOT, "assets", "js", "common.js"),
    os.path.join(ROOT, "assets", "js", "digital-platform-net.js"),
    os.path.join(ROOT, "assets", "js", "korea-tax-threshold.js"),
    os.path.join(ROOT, "assets", "js", "break-even-ad-calc.js"),
]

passed = 0
failed = []


def check(name, cond, detail=""):
    global passed
    if cond:
        passed += 1
    else:
        failed.append((name, detail))
        print("  [FAIL] %s %s" % (name, detail))


def make_ctx():
    ctx = quickjs.Context()
    for f in JS_FILES:
        with open(f, encoding="utf-8") as fh:
            ctx.eval(fh.read())
    return ctx


CTX = make_ctx()


def call(fn, payload):
    js = "JSON.stringify(SoloMargin.%s(%s))" % (fn, json.dumps(payload, ensure_ascii=False))
    out = CTX.eval(js)
    if out is None:
        raise RuntimeError("JS returned undefined for %s(%r)" % (fn, payload))
    return json.loads(out)


def row(res, rid):
    for r in res["rows"]:
        if r["id"] == rid:
            return r
    raise KeyError(rid)


# =====================================================================
# 공통 유틸
# =====================================================================
print("== 공통 유틸 ==")
check("round2(1.025) == 1.03", CTX.eval("SoloMargin.round2(1.025)") == 1.03)
check("round2(0.735) == 0.74", CTX.eval("SoloMargin.round2(0.735)") == 0.74)
check("fmtUsd(20.97)", CTX.eval("SoloMargin.fmtUsd(20.97)") == "$20.97")
check("fmtUsd(1234.5)", CTX.eval("SoloMargin.fmtUsd(1234.5)") == "$1,234.50")
check("fmtKrw(31276)", CTX.eval("SoloMargin.fmtKrw(31276)") == "31,276원")
check("fmtManwon(13000000)", CTX.eval("SoloMargin.fmtManwon(13000000)") == "1,300만 원")
check("fmtManwon(48000000)", CTX.eval("SoloMargin.fmtManwon(48000000)") == "4,800만 원")
check("parseNum('1,234') == 1234", CTX.eval("SoloMargin.parseNum('1,234')") == 1234)
check("parseNum('abc') is NaN", CTX.eval("Number.isNaN(SoloMargin.parseNum('abc'))") is True)

# =====================================================================
# 계산기 1 : digital-platform-net
# =====================================================================
print("== 계산기 1: 디지털 플랫폼 실수령액 비교 ==")

# 단위 테스트 ① (기획안)
r1 = call(
    "calculatePlatformNet",
    {
        "price": 25,
        "currency": "USD",
        "fxRate": 1400,
        "fileSizeMb": 2,
        "playBooksRegion": "global_70",
        "notionFxApplied": True,
    },
)
check("T1 ok", r1.get("ok") is True, r1)
g = row(r1, "gumroad_direct")
check("T1 Gumroad 직접 $20.97 / 29,358원 / 83.9%", (g["netUsd"], g["netKrw"], g["ratePct"]) == (20.97, 29358, 83.9), g)
g = row(r1, "gumroad_discover")
check("T1 Gumroad Discover $17.50 / 24,500원 / 70.0%", (g["netUsd"], g["netKrw"], g["ratePct"]) == (17.5, 24500, 70.0), g)
g = row(r1, "kdp")
check("T1 KDP $8.75 / 12,250원 / 35.0%", (g["netUsd"], g["netKrw"], g["ratePct"]) == (8.75, 12250, 35.0), g)
g = row(r1, "playbooks")
check("T1 Play Books $17.50 / 24,500원 / 70.0%", (g["netUsd"], g["netKrw"], g["ratePct"]) == (17.5, 24500, 70.0), g)
g = row(r1, "notion")
check("T1 Notion $22.35 / 31,290원 / 89.4%", (g["netUsd"], g["netKrw"], g["ratePct"]) == (22.35, 31290, 89.4), g)
g = row(r1, "naver_premium")
check("T1 네이버 프리미엄 31,276원 / 89.4%", (g["netKrw"], g["ratePct"]) == (31276, 89.4), g)
check(
    "T1 순위 [notion, naver, gumroad_direct, gumroad_discover, playbooks, kdp]",
    [x["id"] for x in r1["rows"]]
    == ["notion", "naver_premium", "gumroad_direct", "gumroad_discover", "playbooks", "kdp"],
    [x["id"] for x in r1["rows"]],
)
check("T1 1위 notion", r1["top"]["id"] == "notion" and r1["top"]["rank"] == 1)
check("T1 최하위 kdp", r1["bottom"]["id"] == "kdp" and r1["bottom"]["rank"] == 6)
check("T1 최고/최하위 차이 19,040원", r1["diffKrw"] == 19040, r1["diffKrw"])
check("T1 최고/최하위 차이 54.4%p", r1["diffPctp"] == 54.4, r1["diffPctp"])
check("T1 해석 문장", "Notion Marketplace" in r1["summary"] and "19,040원" in r1["summary"], r1["summary"])
check("T1 Notion 재확인 배지", row(r1, "notion")["badge"] == "공식 약관 재확인 권장", row(r1, "notion")["badge"])

# 단위 테스트 ②
r2 = call(
    "calculatePlatformNet",
    {
        "price": 10,
        "currency": "USD",
        "fxRate": 1400,
        "fileSizeMb": 10,
        "playBooksRegion": "global_70",
        "notionFxApplied": True,
    },
)
check("T2 ok", r2.get("ok") is True)
g = row(r2, "gumroad_direct")
check("T2 Gumroad 직접 $7.91 / 11,074원 / 79.1%", (g["netUsd"], g["netKrw"], g["ratePct"]) == (7.91, 11074, 79.1), g)
g = row(r2, "kdp")
check("T2 KDP $5.95 / 8,330원 / 59.5%", (g["netUsd"], g["netKrw"], g["ratePct"]) == (5.95, 8330, 59.5), g)
g = row(r2, "playbooks")
check("T2 Play Books $7.00 / 9,800원 / 70.0%", (g["netUsd"], g["netKrw"], g["ratePct"]) == (7.0, 9800, 70.0), g)
check("T2 KDP 70% 구간 배지", row(r2, "kdp")["badge"] == "70% 구간", row(r2, "kdp")["badge"])

# KRW 통화 입력 = 같은 결과
r3 = call(
    "calculatePlatformNet",
    {"price": 35000, "currency": "KRW", "fxRate": 1400, "fileSizeMb": 2, "playBooksRegion": "global_70", "notionFxApplied": True},
)
check("KRW 입력 priceUsd == 25", abs(r3["priceUsd"] - 25) < 1e-9, r3["priceUsd"])
check("KRW 입력 Gumroad 직접 29,358원", row(r3, "gumroad_direct")["netKrw"] == 29358)
check("KRW 입력 KDP 12,250원", row(r3, "kdp")["netKrw"] == 12250)
check("KRW 입력 네이버 31,276원", row(r3, "naver_premium")["netKrw"] == 31276)
check("KRW 입력 Notion 31,290원", row(r3, "notion")["netKrw"] == 31290)

# KDP 70% 구간 경계
r4 = call("calculatePlatformNet", {"price": 9.99, "currency": "USD", "fxRate": 1400, "fileSizeMb": 2, "playBooksRegion": "global_70", "notionFxApplied": True})
g = row(r4, "kdp")
check("KDP $9.99·2MB: (9.99-0.30)*70% = $6.78 (67.9%)", (g["netUsd"], g["ratePct"]) == (6.78, 67.9), g)

r5 = call("calculatePlatformNet", {"price": 2.99, "currency": "USD", "fxRate": 1400, "fileSizeMb": 0, "playBooksRegion": "global_70", "notionFxApplied": True})
g = row(r5, "kdp")
check("KDP $2.99 하한 70%: $2.09 (69.9%)", (g["netUsd"], g["ratePct"]) == (2.09, 69.9), g)

r6 = call("calculatePlatformNet", {"price": 12.99, "currency": "USD", "fxRate": 1400, "fileSizeMb": 2, "playBooksRegion": "global_70", "notionFxApplied": True})
g = row(r6, "kdp")
check("KDP $12.99 상한 70%: (12.99-0.30)*70% = $8.88 (68.4%)", (g["netUsd"], g["ratePct"]) == (8.88, 68.4), g)

r7 = call("calculatePlatformNet", {"price": 13.0, "currency": "USD", "fxRate": 1400, "fileSizeMb": 2, "playBooksRegion": "global_70", "notionFxApplied": True})
check("KDP $13.00: 35% = $4.55", row(r7, "kdp")["netUsd"] == 4.55, row(r7, "kdp"))

# Play Books 아시아 52%
r8 = call("calculatePlatformNet", {"price": 10, "currency": "USD", "fxRate": 1400, "fileSizeMb": 2, "playBooksRegion": "asia_52", "notionFxApplied": True})
g = row(r8, "playbooks")
check("Play Books 아시아 52%: $5.20 (52.0%)", (g["netUsd"], g["ratePct"]) == (5.2, 52.0), g)

# Notion 환전 수수료 토글 off
r9 = call("calculatePlatformNet", {"price": 25, "currency": "USD", "fxRate": 1400, "fileSizeMb": 2, "playBooksRegion": "global_70", "notionFxApplied": False})
g = row(r9, "notion")
check("Notion 환전 미포함: $22.60 (90.4%)", (g["netUsd"], g["ratePct"]) == (22.6, 90.4), g)

# 실수령 0원 경고
r10 = call("calculatePlatformNet", {"price": 0.3, "currency": "USD", "fxRate": 1400, "fileSizeMb": 2, "playBooksRegion": "global_70", "notionFxApplied": True})
check("저가 상품 Gumroad 실수령 0원", row(r10, "gumroad_direct")["netUsd"] == 0 and row(r10, "gumroad_direct")["zero"] is True, row(r10, "gumroad_direct"))
check("실수령 0원 경고 문구", any("0원" in w["text"] for w in r10["warnings"]), r10["warnings"])

# KDP 배달비 > 판매가 → 0원
r11 = call("calculatePlatformNet", {"price": 3.0, "currency": "USD", "fxRate": 1400, "fileSizeMb": 100, "playBooksRegion": "global_70", "notionFxApplied": True})
check("KDP 배달비 초과 시 0원", row(r11, "kdp")["netUsd"] == 0 and row(r11, "kdp")["zero"] is True, row(r11, "kdp"))

# 예외 처리
e1 = call("calculatePlatformNet", {"price": 0, "currency": "USD", "fxRate": 1400, "fileSizeMb": 2, "playBooksRegion": "global_70", "notionFxApplied": True})
check("price 0 → 오류", e1["ok"] is False and e1["errors"][0]["message"] == "0보다 큰 판매가를 입력하세요.", e1)
e2 = call("calculatePlatformNet", {"price": "abc", "currency": "USD", "fxRate": 1400, "fileSizeMb": 2, "playBooksRegion": "global_70", "notionFxApplied": True})
check("price 문자 → 오류", e2["ok"] is False, e2)
e3 = call("calculatePlatformNet", {"price": 20000, "currency": "USD", "fxRate": 1400, "fileSizeMb": 2, "playBooksRegion": "global_70", "notionFxApplied": True})
check("price > $10,000 → 오류", e3["ok"] is False and "10,000" in e3["errors"][0]["message"], e3)
e4 = call("calculatePlatformNet", {"price": 25, "currency": "USD", "fxRate": 400, "fileSizeMb": 2, "playBooksRegion": "global_70", "notionFxApplied": True})
check("fxRate 400 → 오류", e4["ok"] is False and e4["errors"][0]["field"] == "fxRate", e4)
e5 = call("calculatePlatformNet", {"price": 25, "currency": "USD", "fxRate": 1400, "fileSizeMb": 700, "playBooksRegion": "global_70", "notionFxApplied": True})
check("fileSizeMb 700 → 오류", e5["ok"] is False and e5["errors"][0]["field"] == "fileSizeMb", e5)
e6 = call("calculatePlatformNet", {"price": -5, "currency": "USD", "fxRate": 1400, "fileSizeMb": 2, "playBooksRegion": "global_70", "notionFxApplied": True})
check("price 음수 → 오류", e6["ok"] is False, e6)

# =====================================================================
# 계산기 2 : korea-tax-threshold
# =====================================================================
print("== 계산기 2: 3.3% 원천징수 · 간이과세 구간 ==")

t1 = call("calculateTaxThreshold", {"mode": "pre_tax", "amount": 3000000, "annualRevenue": 35000000, "businessType": "info_comm"})
check("T1 ok", t1.get("ok") is True, t1)
check("T1 소득세 90,000 / 지방세 9,000 / 합계 99,000 / 실수령 2,901,000", (t1["incomeTax"], t1["localTax"], t1["totalTax"], t1["netAmount"]) == (90000, 9000, 99000, 2901000), t1)
check("T1 구간 exempt(납부면제)", t1["segment"] == "exempt" and t1["vatEstimate"] == 0, t1["segment"])
check("T1 4,800만까지 1,300만 원", t1["remainingTo48"] == 13000000 and "1,300만 원" in t1["message"], t1["message"])
check("T1 해석 문장", "1,300만 원" in t1["message"] and "신고" in t1["message"], t1["message"])

t2 = call("calculateTaxThreshold", {"mode": "pre_tax", "amount": 30000, "annualRevenue": 60000000, "businessType": "info_comm"})
check("T2 소액부징수 적용(원 소득세 900)", t2["rawIncomeTax"] == 900 and t2["exempt"] is True and t2["incomeTax"] == 0 and t2["localTax"] == 0, t2)
check("T2 실수령 30,000원", t2["netAmount"] == 30000, t2["netAmount"])
check("T2 구간 simplified", t2["segment"] == "simplified", t2["segment"])
check("T2 공제 전 부가세 1,800,000원", t2["vatEstimate"] == 1800000, t2["vatEstimate"])
check("T2 1억 400만까지 4,400만 원", t2["remainingTo104"] == 44000000, t2["remainingTo104"])

t3 = call("calculateTaxThreshold", {"mode": "post_tax", "amount": 1000000, "annualRevenue": 0, "businessType": "info_comm"})
check("T3 세전 역산 1,034,126원", t3["preTax"] == 1034126, t3["preTax"])
check("T3 역산 기준 공제 31,020 + 3,100", (t3["incomeTax"], t3["localTax"]) == (31020, 3100), t3)
check("T3 역산 실수령 1,000,006원", t3["netAmount"] == 1000006, t3["netAmount"])
check("T3 절사 차이 안내", t3["postTaxNote"] is not None and "6원" in t3["postTaxNote"], t3["postTaxNote"])

t4 = call("calculateTaxThreshold", {"mode": "pre_tax", "amount": 33333, "annualRevenue": 0, "businessType": "info_comm"})
check("T4 33,333원 → 990원 소액부징수", t4["rawIncomeTax"] == 990 and t4["exempt"] is True and t4["netAmount"] == 33333, t4)

# 세후→세전 역산이 소액부징수 구간에 들어가는 경우: 세금 0이므로 세전 = 세후
t3b = call("calculateTaxThreshold", {"mode": "post_tax", "amount": 30000, "annualRevenue": 0, "businessType": "info_comm"})
check("T3b 세후 30,000원 → 세전 30,000원 (소액부징수)", t3b["preTax"] == 30000 and t3b["exempt"] is True and t3b["netAmount"] == 30000 and t3b["postTaxNote"] is None, t3b)
t3c = call("calculateTaxThreshold", {"mode": "post_tax", "amount": 32000, "annualRevenue": 0, "businessType": "info_comm"})
check("T3c 세후 32,000원 → 세전 32,000원 (소액부징수)", t3c["preTax"] == 32000 and t3c["exempt"] is True and t3c["netAmount"] == 32000, t3c)
t5 = call("calculateTaxThreshold", {"mode": "pre_tax", "amount": 33334, "annualRevenue": 0, "businessType": "info_comm"})
check("T5 33,334원 → 1,000원 + 지방세 100원", (t5["rawIncomeTax"], t5["exempt"], t5["incomeTax"], t5["localTax"], t5["netAmount"]) == (1000, False, 1000, 100, 32234), t5)

t6 = call("calculateTaxThreshold", {"mode": "pre_tax", "amount": 1234567, "annualRevenue": 0, "businessType": "info_comm"})
check("T6 1,234,567원 → 37,030 + 3,700 / 실수령 1,193,837", (t6["incomeTax"], t6["localTax"], t6["netAmount"]) == (37030, 3700, 1193837), t6)

t7 = call("calculateTaxThreshold", {"mode": "pre_tax", "amount": 100, "annualRevenue": 0, "businessType": "info_comm"})
check("T7 100원 → 소득세 0(소액부징수)", t7["exempt"] is True and t7["netAmount"] == 100, t7)

# 간이과세 경계
b1 = call("calculateTaxThreshold", {"mode": "pre_tax", "amount": 1000000, "annualRevenue": 47999999, "businessType": "info_comm"})
check("경계 47,999,999 → exempt", b1["segment"] == "exempt", b1["segment"])
b2 = call("calculateTaxThreshold", {"mode": "pre_tax", "amount": 1000000, "annualRevenue": 48000000, "businessType": "info_comm"})
check("경계 48,000,000 → simplified, 부가세 1,440,000", b2["segment"] == "simplified" and b2["vatEstimate"] == 1440000, (b2["segment"], b2["vatEstimate"]))
b3 = call("calculateTaxThreshold", {"mode": "pre_tax", "amount": 1000000, "annualRevenue": 103999999, "businessType": "info_comm"})
check("경계 103,999,999 → simplified", b3["segment"] == "simplified", b3["segment"])
b4 = call("calculateTaxThreshold", {"mode": "pre_tax", "amount": 1000000, "annualRevenue": 104000000, "businessType": "info_comm"})
check("경계 104,000,000 → general", b4["segment"] == "general", b4["segment"])

# 업종별 부가가치율
for bt, rate, vat in [("retail_food", 15, 900000), ("mfg", 20, 1200000), ("lodging", 25, 1500000), ("info_comm", 30, 1800000), ("pro_rent", 40, 2400000)]:
    rr = call("calculateTaxThreshold", {"mode": "pre_tax", "amount": 1000000, "annualRevenue": 60000000, "businessType": bt})
    check("업종 %s 부가가치율 %d%% → 부가세 %s" % (bt, rate, format(vat, ",")), rr["ratePct"] == rate and rr["vatEstimate"] == vat, (rr["ratePct"], rr["vatEstimate"]))

# 부동산임대 경고
pr = call("calculateTaxThreshold", {"mode": "pre_tax", "amount": 1000000, "annualRevenue": 60000000, "businessType": "pro_rent"})
check("부동산임대 4,800만 기준 경고", any("4,800만 원" in w["text"] and "부동산임대업" in w["text"] for w in pr["warnings"]), pr["warnings"])
pr2 = call("calculateTaxThreshold", {"mode": "pre_tax", "amount": 1000000, "annualRevenue": 10000000, "businessType": "pro_rent"})
check("부동산임대 4,800만 미만 경고", any("부동산임대업" in w["text"] for w in pr2["warnings"]), pr2["warnings"])

# 예외
te1 = call("calculateTaxThreshold", {"mode": "pre_tax", "amount": 0, "annualRevenue": 0, "businessType": "info_comm"})
check("amount 0 → 오류", te1["ok"] is False and te1["errors"][0]["message"] == "0보다 큰 금액을 입력하세요.", te1)
te2 = call("calculateTaxThreshold", {"mode": "pre_tax", "amount": 1000000, "annualRevenue": -1, "businessType": "info_comm"})
check("annualRevenue 음수 → 오류", te2["ok"] is False and te2["errors"][0]["field"] == "annualRevenue", te2)
te3 = call("calculateTaxThreshold", {"mode": "pre_tax", "amount": 2000000000, "annualRevenue": 0, "businessType": "info_comm"})
check("amount > 10억 → 오류", te3["ok"] is False, te3)
te4 = call("calculateTaxThreshold", {"mode": "pre_tax", "amount": "abc", "annualRevenue": 0, "businessType": "info_comm"})
check("amount 문자 → 오류", te4["ok"] is False, te4)
te5 = call("calculateTaxThreshold", {"mode": "pre_tax", "amount": 1000000, "annualRevenue": "", "businessType": "info_comm"})
check("annualRevenue 빈값 → 0으로 처리", te5["ok"] is True and te5["annualRevenue"] == 0, te5)

# =====================================================================
# 계산기 3 : break-even-ad-calc
# =====================================================================
print("== 계산기 3: 광고비 손익분기점(BEP) ==")

k1 = call(
    "calculateBep",
    {"price": 20000, "platformPreset": "custom", "feePct": 10.64, "feeFixed": 0, "refundPct": 0, "adBudget": 300000, "cvrPct": 2.0},
)
check("T1 ok", k1.get("ok") is True and k1.get("blocked") is False, k1)
check("T1 unitNet 17,872", k1["unitNet"] == 17872, k1["unitNet"])
check("T1 BEP 17건", k1["bepUnits"] == 17, k1["bepUnits"])
check("T1 필요 클릭 850", k1["neededClicks"] == 850, k1["neededClicks"])
check("T1 허용 CPC 357", k1["maxCpc"] == 357, k1["maxCpc"])
check("T1 최소 ROAS 111.9%", k1["bepRoasPct"] == 111.9, k1["bepRoasPct"])

sc = {s["cvrPct"]: s for s in k1["scenarios"]}
check("T1 시나리오 1%: 클릭100 / BEP 1,700 / CPC 178 / 예산 1,685", (sc[1]["clicksPerSale"], sc[1]["bepClicks"], sc[1]["maxCpc"], sc[1]["budgetClicks"]) == (100, 1700, 178, 1685), sc[1])
check("T1 시나리오 2%: 클릭50 / BEP 850 / CPC 357 / 예산 840", (sc[2]["clicksPerSale"], sc[2]["bepClicks"], sc[2]["maxCpc"], sc[2]["budgetClicks"]) == (50, 850, 357, 840), sc[2])
check("T1 시나리오 3%: 클릭34 / BEP 567 / CPC 536 / 예산 559", (sc[3]["clicksPerSale"], sc[3]["bepClicks"], sc[3]["maxCpc"], sc[3]["budgetClicks"]) == (34, 567, 536, 559), sc[3])
check("T1 시나리오 5%: 클릭20 / BEP 340 / CPC 893 / 예산 335", (sc[5]["clicksPerSale"], sc[5]["bepClicks"], sc[5]["maxCpc"], sc[5]["budgetClicks"]) == (20, 340, 893, 335), sc[5])
check("T1 현재 전환율 표시", sc[2]["isCurrent"] is True and sc[1]["isCurrent"] is False)

k2 = call(
    "calculateBep",
    {"price": 20000, "platformPreset": "custom", "feePct": 30, "feeFixed": 0, "refundPct": 5, "adBudget": 300000, "cvrPct": 1.0},
)
check("T2 unitNet 13,300", k2["unitNet"] == 13300, k2["unitNet"])
check("T2 BEP 23건", k2["bepUnits"] == 23, k2["bepUnits"])
check("T2 필요 클릭 2,300", k2["neededClicks"] == 2300, k2["neededClicks"])
check("T2 허용 CPC 133", k2["maxCpc"] == 133, k2["maxCpc"])
check("T2 최소 ROAS 150.4%", k2["bepRoasPct"] == 150.4, k2["bepRoasPct"])

# 프리셋 (입력 feePct는 무시)
k3 = call(
    "calculateBep",
    {"price": 20000, "platformPreset": "naver_premium", "feePct": 50, "feeFixed": 0, "refundPct": 0, "adBudget": 300000, "cvrPct": 2.0},
)
check("프리셋 naver_premium → 10.64% 적용", k3["feePct"] == 10.64 and k3["unitNet"] == 17872, (k3["feePct"], k3["unitNet"]))
k4 = call(
    "calculateBep",
    {"price": 20000, "platformPreset": "gumroad_discover", "feePct": 1, "feeFixed": 0, "refundPct": 0, "adBudget": 300000, "cvrPct": 2.0},
)
check("프리셋 gumroad_discover → 30% 적용, unitNet 14,000", k4["feePct"] == 30 and k4["unitNet"] == 14000, (k4["feePct"], k4["unitNet"]))
check("Discover: BEP 22건 / 클릭 1,100 / CPC 280 / ROAS 142.9%", (k4["bepUnits"], k4["neededClicks"], k4["maxCpc"], k4["bepRoasPct"]) == (22, 1100, 280, 142.9), k4)

# 고정 수수료
k5 = call(
    "calculateBep",
    {"price": 20000, "platformPreset": "custom", "feePct": 12.9, "feeFixed": 1120, "refundPct": 0, "adBudget": 300000, "cvrPct": 2.0},
)
check("고정 수수료 반영: 20000*0.871-1120 = 16,300", k5["unitNet"] == 16300, k5["unitNet"])
check("고정 수수료 반영: BEP 19건 / ROAS 122.7%", (k5["bepUnits"], k5["bepRoasPct"]) == (19, 122.7), (k5["bepUnits"], k5["bepRoasPct"]))

# 정확히 나누어떨어지는 경우(올림 오차 없음)
k6 = call(
    "calculateBep",
    {"price": 15000, "platformPreset": "custom", "feePct": 0, "feeFixed": 0, "refundPct": 0, "adBudget": 150000, "cvrPct": 2.0},
)
check("정확히 10건 / 500클릭 / CPC 300 / ROAS 100.0%", (k6["bepUnits"], k6["neededClicks"], k6["maxCpc"], k6["bepRoasPct"]) == (10, 500, 300, 100.0), k6)

# 최소 전환율 0.1%
k7 = call(
    "calculateBep",
    {"price": 20000, "platformPreset": "naver_premium", "feePct": 0, "feeFixed": 0, "refundPct": 0, "adBudget": 300000, "cvrPct": 0.1},
)
check("CVR 0.1%: 필요 클릭 17,000 / CPC 17", (k7["neededClicks"], k7["maxCpc"]) == (17000, 17), (k7["neededClicks"], k7["maxCpc"]))

# unitNet <= 0 → 차단
k8 = call(
    "calculateBep",
    {"price": 100, "platformPreset": "custom", "feePct": 0, "feeFixed": 500, "refundPct": 0, "adBudget": 300000, "cvrPct": 2.0},
)
check("unitNet <= 0 → blocked 경고", k8["ok"] is True and k8["blocked"] is True and "0원 이하" in k8["message"], k8)

k9 = call(
    "calculateBep",
    {"price": 1000, "platformPreset": "custom", "feePct": 80, "feeFixed": 0, "refundPct": 50, "adBudget": 300000, "cvrPct": 2.0},
)
check("수수료 80% + 환불 50% → unitNet 100원(양수)", k9["blocked"] is False and k9["unitNet"] == 100, k9)

# 예외
ke1 = call("calculateBep", {"price": 50, "platformPreset": "naver_premium", "feePct": 10.64, "feeFixed": 0, "refundPct": 0, "adBudget": 300000, "cvrPct": 2.0})
check("price 50 → 오류", ke1["ok"] is False and ke1["errors"][0]["field"] == "price", ke1)
ke2 = call("calculateBep", {"price": 20000, "platformPreset": "naver_premium", "feePct": 10.64, "feeFixed": 0, "refundPct": 0, "adBudget": 300000, "cvrPct": 0})
check("cvr 0 → 오류", ke2["ok"] is False and ke2["errors"][0]["field"] == "cvrPct", ke2)
ke3 = call("calculateBep", {"price": 20000, "platformPreset": "naver_premium", "feePct": 10.64, "feeFixed": 0, "refundPct": 0, "adBudget": 500, "cvrPct": 2.0})
check("adBudget 500 → 오류", ke3["ok"] is False and ke3["errors"][0]["field"] == "adBudget", ke3)
ke4 = call("calculateBep", {"price": 20000, "platformPreset": "custom", "feePct": 90, "feeFixed": 0, "refundPct": 0, "adBudget": 300000, "cvrPct": 2.0})
check("feePct 90 → 오류", ke4["ok"] is False and ke4["errors"][0]["field"] == "feePct", ke4)
ke5 = call("calculateBep", {"price": 20000, "platformPreset": "custom", "feePct": 10, "feeFixed": 60000, "refundPct": 0, "adBudget": 300000, "cvrPct": 2.0})
check("feeFixed 60,000 → 오류", ke5["ok"] is False and ke5["errors"][0]["field"] == "feeFixed", ke5)
ke6 = call("calculateBep", {"price": 20000, "platformPreset": "custom", "feePct": 10, "feeFixed": 0, "refundPct": 60, "adBudget": 300000, "cvrPct": 2.0})
check("refundPct 60 → 오류", ke6["ok"] is False and ke6["errors"][0]["field"] == "refundPct", ke6)
ke7 = call("calculateBep", {"price": "abc", "platformPreset": "naver_premium", "feePct": 10.64, "feeFixed": 0, "refundPct": 0, "adBudget": 300000, "cvrPct": 2.0})
check("price 문자 → 오류", ke7["ok"] is False, ke7)

# =====================================================================
# HTML ↔ JS 연결 검사 (모든 SM.$("id")가 해당 HTML에 존재하는지)
# =====================================================================
print("== HTML ↔ JS 연결 검사 ==")
pages = {
    "index.html": None,
    "digital-platform-net.html": "digital-platform-net.js",
    "korea-tax-threshold.html": "korea-tax-threshold.js",
    "break-even-ad-calc.html": "break-even-ad-calc.js",
}
with open(os.path.join(ROOT, "assets", "js", "common.js"), encoding="utf-8") as fh:
    common_ids = set(re.findall(r'SM\.\$\("([^"]+)"\)', fh.read()))

for page, js_name in pages.items():
    html_path = os.path.join(ROOT, page)
    with open(html_path, encoding="utf-8") as fh:
        html = fh.read()
    ids = set(re.findall(r'\bid="([^"]+)"', html))
    check("%s 존재" % page, os.path.isfile(html_path))
    if js_name:
        with open(os.path.join(ROOT, "assets", "js", js_name), encoding="utf-8") as fh:
            used = set(re.findall(r'SM\.\$\("([^"]+)"\)', fh.read()))
        # 이 페이지에 없어도 되는 id(다른 계산기 렌더링에서만 참조)는 제외하지 않고 전부 확인
        missing = sorted(used - ids)
        check("%s: JS가 참조하는 모든 id 존재" % page, not missing, "missing=%s" % missing)
    # 공통 스크립트/스타일 링크 존재 확인
    for ref in re.findall(r'(?:src|href)="(assets/[^"]+)"', html):
        check("%s: %s 파일 존재" % (page, ref), os.path.isfile(os.path.join(ROOT, ref)))

    # JSON-LD 파싱 확인
    for i, block in enumerate(re.findall(r'<script type="application/ld\+json">(.*?)</script>', html, re.S)):
        try:
            json.loads(block.replace("{{SITE_URL}}", "https://example.com"))
            check("%s: JSON-LD #%d 유효" % (page, i + 1), True)
        except Exception as ex:
            check("%s: JSON-LD #%d 유효" % (page, i + 1), False, str(ex))

# =====================================================================
# 결과
# =====================================================================
print("\n통과 %d건, 실패 %d건" % (passed, len(failed)))
if failed:
    print("\n실패 목록:")
    for name, detail in failed:
        print(" -", name, detail)
    sys.exit(1)
print("전체 검증 통과 ✅")
