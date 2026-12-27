/* =========================================================
   계산기 1 — 디지털 플랫폼 실수령액 비교 계산기
   calculatorId: digital-platform-net
   스펙: TOP 2 기획안 1-1 (Gumroad 직접/Discover · Amazon KDP ·
        Google Play Books · Notion Marketplace · 네이버 프리미엄콘텐츠)
   ========================================================= */
(function (global) {
  "use strict";

  var SM = (global.SoloMargin = global.SoloMargin || {});

  function num(v) {
    return SM.parseNum(v);
  }

  /* ---------------------------------------------------------
     순수 계산 함수 (DOM 없이 실행 가능 → 자동 검증용)
     input: { price, currency, fxRate, fileSizeMb, playBooksRegion, notionFxApplied }
     --------------------------------------------------------- */
  function calculate(input) {
    var D = SM.DATA;
    var errors = [];
    var warnings = [];

    var currency = input.currency === "KRW" ? "KRW" : "USD";
    var region = input.playBooksRegion === "asia_52" ? "asia_52" : "global_70";
    var notionFx =
      !(input.notionFxApplied === false || input.notionFxApplied === "false" || input.notionFxApplied === "0" || input.notionFxApplied === 0);

    var price = num(input.price);
    var fxRate = num(input.fxRate);
    var sizeRaw = input.fileSizeMb;
    var fileSizeMb = sizeRaw === undefined || sizeRaw === null || String(sizeRaw).trim() === "" ? 0 : num(sizeRaw);

    if (!SM.isValidNum(price) || price <= 0) {
      errors.push({ field: "price", message: "0보다 큰 판매가를 입력하세요." });
    }
    if (!SM.isValidNum(fxRate) || fxRate < D.fxMin || fxRate > D.fxMax) {
      errors.push({ field: "fxRate", message: "환율은 500~3,000원 사이로 입력하세요." });
    }
    if (!SM.isValidNum(fileSizeMb) || fileSizeMb < 0 || fileSizeMb > D.kdp.maxFileMb) {
      errors.push({ field: "fileSizeMb", message: "파일 용량은 0~650MB 사이로 입력하세요." });
    }
    if (errors.length) return { ok: false, errors: errors };

    var priceUsd, priceKrw;
    if (currency === "KRW") {
      priceKrw = price;
      priceUsd = price / fxRate;
    } else {
      priceUsd = price;
      priceKrw = price * fxRate;
    }

    if (priceUsd > D.usdPriceMax) {
      return {
        ok: false,
        errors: [{ field: "price", message: "판매가가 $10,000을 초과합니다. $10,000 이하로 입력하세요." }]
      };
    }

    var order = 0;
    var rows = [];

    function rowFromUsd(id, name, sub, netUsd, feeUsd, opts) {
      opts = opts || {};
      var rateRaw = priceUsd > 0 ? (netUsd / priceUsd) * 100 : 0;
      var netKrw = SM.roundKrw(netUsd * fxRate);
      var feeKrw = SM.roundKrw(feeUsd * fxRate);
      return {
        id: id,
        name: name,
        sub: sub,
        netUsd: netUsd,
        netKrw: netKrw,
        feeUsd: feeUsd,
        feeKrw: feeKrw,
        rateRaw: rateRaw,
        ratePct: SM.round1(rateRaw),
        badge: opts.badge || null,
        badgeType: opts.badgeType || null,
        zero: netKrw <= 0,
        order: order++
      };
    }

    /* 1) Gumroad 직접 링크: 10% + $0.50 수수료, 카드 처리비 2.9% + $0.30 별도 */
    var gFee = SM.round2((priceUsd * D.gumroad.directFeePct) / 100 + D.gumroad.directFeeFixedUsd);
    var gCard = SM.round2((priceUsd * D.gumroad.cardFeePct) / 100 + D.gumroad.cardFeeFixedUsd);
    var gNet = SM.round2(Math.max(0, priceUsd - gFee - gCard));
    rows.push(
      rowFromUsd(
        "gumroad_direct",
        "Gumroad 직접 링크",
        "수수료 10% + $0.50 · 카드 처리비 2.9% + $0.30 별도",
        gNet,
        SM.round2(gFee + gCard),
        {}
      )
    );

    /* 2) Gumroad Discover: 30% 일괄(결제비 포함) */
    var dFee = SM.round2((priceUsd * D.gumroad.discoverFeePct) / 100);
    var dNet = SM.round2(Math.max(0, priceUsd - dFee));
    rows.push(rowFromUsd("gumroad_discover", "Gumroad Discover", "검색·추천 유입 · 결제 처리비 포함 30% 일괄", dNet, dFee, {}));

    /* 3) Amazon KDP eBook: $2.99~$12.99 → 70% − 배달비($0.15/MB), 그 외 35% */
    var in70 = priceUsd >= D.kdp.minUsd && priceUsd <= D.kdp.maxUsd;
    var kdpNet, kdpFee, kdpSub, kdpBadge;
    if (in70) {
      var delivery = SM.round2(fileSizeMb * D.kdp.deliveryUsdPerMb);
      kdpNet = SM.round2(Math.max(0, ((priceUsd - delivery) * D.kdp.rate70Pct) / 100));
      kdpFee = SM.round2(priceUsd - kdpNet);
      kdpSub =
        "70% 구간($2.99~$12.99) · 배달비 " +
        SM.fmtUsd(delivery) +
        " (" +
        (Math.round(fileSizeMb * 100) / 100) +
        "MB × $0.15)";
      kdpBadge = "70% 구간";
    } else {
      kdpNet = SM.round2(Math.max(0, (priceUsd * D.kdp.rate35Pct) / 100));
      kdpFee = SM.round2(priceUsd - kdpNet);
      kdpSub = "70% 구간($2.99~$12.99) 밖 → 35% 로열티 적용 (배달비 별도 없음)";
      kdpBadge = "35% 구간";
    }
    rows.push(rowFromUsd("kdp", "Amazon KDP (eBook)", kdpSub, kdpNet, kdpFee, { badge: kdpBadge, badgeType: "note" }));

    /* 4) Google Play Books: 주요국 70% / 한국 등 아시아 11개국 52% */
    var pbRate = region === "asia_52" ? D.playbooks.asia11RatePct : D.playbooks.globalRatePct;
    var pbNet = SM.round2((priceUsd * pbRate) / 100);
    var pbFee = SM.round2(priceUsd - pbNet);
    rows.push(
      rowFromUsd(
        "playbooks",
        "Google Play Books",
        region === "asia_52" ? "한국 등 아시아 11개국 52% 배분" : "주요 60개국 이상 70% 배분",
        pbNet,
        pbFee,
        { badge: pbRate + "%", badgeType: "note" }
      )
    );

    /* 5) Notion Marketplace: 8% + $0.40 (+ 환전 시 1%) */
    var nFxPct = notionFx ? D.notion.fxFeePct : 0;
    var noFee = SM.round2((priceUsd * (D.notion.feePct + nFxPct)) / 100 + D.notion.feeFixedUsd);
    var noNet = SM.round2(Math.max(0, priceUsd - noFee));
    rows.push(
      rowFromUsd(
        "notion",
        "Notion Marketplace",
        notionFx ? "거래 수수료 8% + $0.40 · 환전 수수료 +1% 포함" : "거래 수수료 8% + $0.40 · 환전 수수료 미포함",
        noNet,
        noFee,
        { badge: "공식 약관 재확인 권장", badgeType: "note" }
      )
    );

    /* 6) 네이버 프리미엄콘텐츠: KRW 기준 10.64% */
    var priceKrwWhole = SM.roundKrw(priceKrw);
    var nvFeeKrw = SM.roundKrw((priceKrwWhole * D.naver.totalFeePct) / 100);
    var nvNetKrw = Math.max(0, priceKrwWhole - nvFeeKrw);
    var nvRateRaw = priceKrwWhole > 0 ? (nvNetKrw / priceKrwWhole) * 100 : 0;
    rows.push({
      id: "naver_premium",
      name: "네이버 프리미엄콘텐츠",
      sub: "플랫폼 8% + 네이버페이 2.4% (합산 약 10.64%, 원화 정산)",
      netUsd: nvNetKrw / fxRate,
      netKrw: nvNetKrw,
      feeUsd: nvFeeKrw / fxRate,
      feeKrw: nvFeeKrw,
      rateRaw: nvRateRaw,
      ratePct: SM.round1(nvRateRaw),
      badge: null,
      badgeType: null,
      zero: nvNetKrw <= 0,
      order: order++
    });

    /* 높은 실수령액 순 정렬 (동점이면 원래 순서 유지) */
    rows.sort(function (a, b) {
      if (b.netKrw !== a.netKrw) return b.netKrw - a.netKrw;
      return a.order - b.order;
    });
    rows.forEach(function (r, i) {
      r.rank = i + 1;
    });

    var top = rows[0];
    var bottom = rows[rows.length - 1];
    top.isTop = true;
    bottom.isBottom = true;

    var zeroRows = rows.filter(function (r) {
      return r.zero;
    });
    if (zeroRows.length) {
      warnings.push({
        type: "danger",
        text:
          "고정 수수료·배달비가 판매가를 초과해 실수령액이 0원인 경로가 있습니다: " +
          zeroRows
            .map(function (r) {
              return r.name;
            })
            .join(", ")
      });
    }

    var diffKrw = top.netKrw - bottom.netKrw;
    var diffPctp = SM.round1(top.rateRaw - bottom.rateRaw);
    var summary;
    if (diffKrw <= 0) {
      summary = "입력한 조건에서는 모든 경로의 실수령액이 같습니다.";
    } else {
      summary =
        "가장 많이 남는 경로는 " +
        top.name +
        "로, 최하위 " +
        bottom.name +
        " 대비 건당 " +
        SM.fmtKrw(diffKrw) +
        "(" +
        diffPctp.toFixed(1) +
        "%p) 더 받습니다.";
    }

    return {
      ok: true,
      currency: currency,
      priceUsd: priceUsd,
      priceKrw: SM.roundKrw(priceKrw),
      fxRate: fxRate,
      fileSizeMb: fileSizeMb,
      region: region,
      notionFx: notionFx,
      rows: rows,
      top: top,
      bottom: bottom,
      summary: summary,
      diffKrw: diffKrw,
      diffPctp: diffPctp,
      warnings: warnings
    };
  }

  SM.calculatePlatformNet = calculate;

  /* ---------------------------------------------------------
     화면 렌더링
     --------------------------------------------------------- */
  function render(res) {
    var body = SM.$("result-body");
    var errBox = SM.$("result-error");
    var warnBox = SM.$("result-warnings");
    var inputLine = SM.$("result-input");
    var errEls = {
      price: SM.$("err-price"),
      fxRate: SM.$("err-fxRate"),
      fileSizeMb: SM.$("err-fileSizeMb")
    };
    var fields = {
      price: SM.$("price"),
      fxRate: SM.$("fxRate"),
      fileSizeMb: SM.$("fileSizeMb")
    };

    Object.keys(errEls).forEach(function (k) {
      if (errEls[k]) errEls[k].textContent = "";
      if (fields[k]) fields[k].removeAttribute("aria-invalid");
    });

    if (!res.ok) {
      var byField = {};
      res.errors.forEach(function (e) {
        if (errEls[e.field]) {
          errEls[e.field].textContent = e.message;
          if (fields[e.field]) fields[e.field].setAttribute("aria-invalid", "true");
        }
        byField[e.field] = byField[e.field] ? byField[e.field] + " " + e.message : e.message;
      });
      var allMsg = Object.keys(byField)
        .map(function (k) {
          return byField[k];
        })
        .join(" ");
      if (errBox) {
        errBox.hidden = false;
        errBox.innerHTML = "<strong>입력값을 확인해 주세요.</strong> " + SM.escapeHtml(allMsg);
      }
      if (warnBox) {
        warnBox.hidden = true;
        warnBox.innerHTML = "";
      }
      if (inputLine) inputLine.textContent = "";
      if (body) body.innerHTML = '<p class="result-empty">올바른 값을 입력하면 실수령액 순위가 표시됩니다.</p>';
      return;
    }

    if (errBox) {
      errBox.hidden = true;
      errBox.innerHTML = "";
    }
    if (inputLine) {
      inputLine.textContent =
        "입력: " +
        (res.currency === "KRW" ? SM.fmtKrw(res.priceKrw) + " (" + SM.fmtUsd(res.priceUsd) + ")" : SM.fmtUsd(res.priceUsd) + " (" + SM.fmtKrw(res.priceKrw) + ")") +
        " · 환율 " +
        SM.fmtInt(res.fxRate) +
        "원/USD · KDP 파일 " +
        (Math.round(res.fileSizeMb * 100) / 100) +
        "MB · Play Books " +
        (res.region === "asia_52" ? "아시아 11개국 52%" : "주요국 70%");
    }

    if (warnBox) {
      if (res.warnings.length) {
        warnBox.hidden = false;
        warnBox.innerHTML = res.warnings
          .map(function (w) {
            return '<div class="alert alert-' + (w.type === "danger" ? "danger" : "warn") + '">' + SM.escapeHtml(w.text) + "</div>";
          })
          .join("");
      } else {
        warnBox.hidden = true;
        warnBox.innerHTML = "";
      }
    }

    var html = "";
    html += '<div class="alert alert-info">' + SM.escapeHtml(res.summary) + "</div>";

    html += '<ol class="rank-list">';
    res.rows.forEach(function (r) {
      var cls = ["rank-card"];
      if (r.isTop && !r.zero) cls.push("best");
      if (r.isBottom && !r.isTop && !r.zero) cls.push("last");
      if (r.zero) cls.push("zero");

      var badges = "";
      if (r.isTop && !r.zero) badges += ' <span class="badge badge-best">최고 수령</span>';
      if (r.isBottom && !r.isTop && !r.zero) badges += ' <span class="badge badge-last">최저 수령</span>';
      if (r.zero) badges += ' <span class="badge badge-zero">실수령 0원</span>';
      if (r.badge) badges += ' <span class="badge badge-note">' + SM.escapeHtml(r.badge) + "</span>";

      var width = Math.max(0, Math.min(100, r.ratePct));

      html += '<li class="' + cls.join(" ") + '">';
      html += '<div class="rank-head"><span class="rank-badge" aria-label="' + r.rank + '위">' + r.rank + '</span><span class="rank-name">' + SM.escapeHtml(r.name) + "</span>" + badges + "</div>";
      html +=
        '<div class="rank-net"><span class="krw">' +
        SM.fmtKrw(r.netKrw) +
        '</span><span class="usd">(' +
        SM.fmtUsd(r.netUsd) +
        ')</span><span class="rate">실수령률 ' +
        r.ratePct.toFixed(1) +
        "%</span></div>";
      html += '<div class="rank-bar" aria-hidden="true"><span style="width:' + width + '%"></span></div>';
      html += '<div class="rank-sub">' + SM.escapeHtml(r.sub) + "</div>";
      html +=
        '<div class="rank-meta"><span>총 차감 ' +
        SM.fmtUsd(r.feeUsd) +
        " · " +
        SM.fmtKrw(r.feeKrw) +
        "</span></div>";
      html += "</li>";
    });
    html += "</ol>";

    html +=
      '<details class="formula"><summary>적용한 계산식 보기</summary><ul>' +
      "<li>Gumroad 직접: 실수령 = 판매가 − (10% + $0.50) − (2.9% + $0.30)</li>" +
      "<li>Gumroad Discover: 실수령 = 판매가 − 30%</li>" +
      "<li>Amazon KDP: $2.99~$12.99이면 (판매가 − $0.15 × 파일 MB) × 70%, 그 외 판매가 × 35%</li>" +
      "<li>Google Play Books: 판매가 × 70% (주요국) 또는 × 52% (한국 등 아시아 11개국)</li>" +
      "<li>Notion Marketplace: 실수령 = 판매가 − (8% + 환전 1%) × 판매가 − $0.40</li>" +
      "<li>네이버 프리미엄콘텐츠: 실수령 = 판매가(원) − 판매가 × 10.64% (1원 단위 반올림)</li>" +
      "<li>USD 금액은 소수 둘째 자리, 원화 환산은 1원 단위, 실수령률은 소수 첫째 자리에서 반올림</li>" +
      "</ul></details>";

    html +=
      '<p class="result-disclaimer">기준일: 2026-12-27 · 참고용 추정 계산치이며 실제 환율·결제수단·세금(W-8BEN 등)·약관 변경에 따라 입금액이 달라질 수 있습니다. 세무·법률 자문이 아닙니다. Notion Marketplace 수수료(8% + $0.40, 환전 +1%)는 2차 가이드 출처 기반으로 공식 약관 재확인을 권장합니다.</p>';

    if (body) body.innerHTML = html;
  }

  /* ---------------------------------------------------------
     DOM 연결
     --------------------------------------------------------- */
  function init() {
    var form = SM.$("calc-form");
    if (!form) return;

    var els = {
      price: SM.$("price"),
      currency: SM.$("currency"),
      fxRate: SM.$("fxRate"),
      fileSizeMb: SM.$("fileSizeMb"),
      playBooksRegion: SM.$("playBooksRegion"),
      notionFxApplied: SM.$("notionFxApplied")
    };
    if (!els.price) return;

    // URL 쿼리 복원
    var q = SM.getQuery();
    if (q.price !== undefined) els.price.value = q.price;
    if (q.currency === "KRW" || q.currency === "USD") els.currency.value = q.currency;
    if (q.fx !== undefined) els.fxRate.value = q.fx;
    if (q.size !== undefined) els.fileSizeMb.value = q.size;
    if (q.region === "asia_52" || q.region === "global_70") els.playBooksRegion.value = q.region;
    if (q.notionfx === "0") els.notionFxApplied.checked = false;
    if (q.notionfx === "1") els.notionFxApplied.checked = true;

    function readInput() {
      return {
        price: els.price.value,
        currency: els.currency.value,
        fxRate: els.fxRate.value,
        fileSizeMb: els.fileSizeMb.value,
        playBooksRegion: els.playBooksRegion.value,
        notionFxApplied: els.notionFxApplied.checked
      };
    }

    function update(sync) {
      var input = readInput();
      var res = calculate(input);
      render(res);
      if (sync) {
        SM.syncQuery({
          price: input.price,
          currency: input.currency,
          fx: input.fxRate,
          size: input.fileSizeMb,
          region: input.playBooksRegion,
          notionfx: input.notionFxApplied ? "1" : "0"
        });
      }
    }

    form.addEventListener("submit", function (e) {
      e.preventDefault();
      update(true);
    });
    form.addEventListener("input", function () {
      update(true);
    });
    form.addEventListener("change", function () {
      update(true);
    });

    SM.commonInit();
    update(false);
  }

  if (typeof document !== "undefined") {
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", init);
    } else {
      init();
    }
  }
})(typeof globalThis !== "undefined" ? globalThis : this);
