/* =========================================================
   계산기 3 — 디지털 상품 광고비 손익분기점(BEP) 계산기
   calculatorId: break-even-ad-calc
   스펙: TOP 2 기획안 1-3
   - netAfterFee = 판매가 × (1 − 수수료율) − 고정 수수료
   - unitNet = round(netAfterFee × (1 − 환불률))
   - bepUnits = ceil(광고비 ÷ unitNet), neededClicks = ceil(bepUnits ÷ 전환율)
   - maxCpc = floor(unitNet × 전환율), bepRoasPct = round1(판매가 ÷ unitNet × 100)
   ========================================================= */
(function (global) {
  "use strict";

  var SM = (global.SoloMargin = global.SoloMargin || {});

  function num(v) {
    return SM.parseNum(v);
  }

  /* ---------------------------------------------------------
     순수 계산 함수
     input: { price, platformPreset, feePct, feeFixed, refundPct, adBudget, cvrPct }
     --------------------------------------------------------- */
  function calculate(input) {
    var errors = [];
    var preset = SM.findBepPreset(input.platformPreset);
    var isCustom = preset.id === "custom";

    var price = num(input.price);
    var feePct = isCustom ? num(input.feePct) : preset.feePct;
    var feeFixedRaw = input.feeFixed;
    var feeFixed = isCustom
      ? (feeFixedRaw === undefined || feeFixedRaw === null || String(feeFixedRaw).trim() === "" ? 0 : num(feeFixedRaw))
      : 0;
    var refundRaw = input.refundPct;
    var refundPct = refundRaw === undefined || refundRaw === null || String(refundRaw).trim() === "" ? 0 : num(refundRaw);
    var adBudget = num(input.adBudget);
    var cvrPct = num(input.cvrPct);

    if (!SM.isValidNum(price) || price < 100 || price > 10000000) {
      errors.push({ field: "price", message: "판매가는 100원 이상 10,000,000원 이하로 입력하세요." });
    }
    if (!SM.isValidNum(feePct) || feePct < 0 || feePct > 80) {
      errors.push({ field: "feePct", message: "수수료율은 0~80% 사이로 입력하세요." });
    }
    if (!SM.isValidNum(feeFixed) || feeFixed < 0 || feeFixed > 50000) {
      errors.push({ field: "feeFixed", message: "고정 수수료는 0~50,000원 사이로 입력하세요." });
    }
    if (!SM.isValidNum(refundPct) || refundPct < 0 || refundPct > 50) {
      errors.push({ field: "refundPct", message: "환불률은 0~50% 사이로 입력하세요." });
    }
    if (!SM.isValidNum(adBudget) || adBudget < 1000 || adBudget > 100000000) {
      errors.push({ field: "adBudget", message: "광고비는 1,000원 이상 100,000,000원 이하로 입력하세요." });
    }
    if (!SM.isValidNum(cvrPct) || cvrPct < 0.1 || cvrPct > 50) {
      errors.push({ field: "cvrPct", message: "전환율은 0.1~50% 사이로 입력하세요." });
    }
    if (errors.length) return { ok: false, errors: errors };

    var feeAmount = price * (feePct / 100) + feeFixed;
    var netAfterFee = price - feeAmount;
    var unitNetRaw = netAfterFee * (1 - refundPct / 100);
    var unitNet = SM.roundKrw(unitNetRaw);
    var refundLoss = SM.roundKrw(netAfterFee - unitNetRaw);

    if (unitNet <= 0) {
      return {
        ok: true,
        blocked: true,
        preset: preset,
        price: price,
        feePct: feePct,
        feeFixed: feeFixed,
        refundPct: refundPct,
        adBudget: adBudget,
        cvrPct: cvrPct,
        unitNet: unitNet,
        message: "수수료·환불률 차감 후 건당 실수령액이 0원 이하입니다. 판매가·수수료율을 다시 확인하세요."
      };
    }

    var bepUnits = SM.ceilSafe(adBudget / unitNet);
    var neededClicks = SM.ceilSafe(bepUnits / (cvrPct / 100));
    var maxCpc = SM.floorKrw((unitNet * cvrPct) / 100);
    var bepRoasPct = SM.round1((price / unitNet) * 100);
    var budgetClicksAtMaxCpc = maxCpc > 0 ? SM.floorKrw(adBudget / maxCpc) : null;

    var scenarioRates = [1, 2, 3, 5];
    var scenarios = scenarioRates.map(function (c) {
      var cMaxCpc = SM.floorKrw((unitNet * c) / 100);
      return {
        cvrPct: c,
        clicksPerSale: SM.ceilSafe(100 / c),
        bepClicks: SM.ceilSafe(bepUnits / (c / 100)),
        maxCpc: cMaxCpc,
        budgetClicks: cMaxCpc > 0 ? SM.floorKrw(adBudget / cMaxCpc) : null,
        roasPct: bepRoasPct,
        isCurrent: Math.abs(c - cvrPct) < 0.05
      };
    });

    return {
      ok: true,
      blocked: false,
      preset: preset,
      price: price,
      feePct: feePct,
      feeFixed: feeFixed,
      refundPct: refundPct,
      adBudget: adBudget,
      cvrPct: cvrPct,
      feeAmount: SM.roundKrw(feeAmount),
      refundLoss: refundLoss,
      netAfterFee: SM.roundKrw(netAfterFee),
      unitNet: unitNet,
      unitRatePct: SM.round1((unitNet / price) * 100),
      bepUnits: bepUnits,
      neededClicks: neededClicks,
      maxCpc: maxCpc,
      bepRoasPct: bepRoasPct,
      budgetClicksAtMaxCpc: budgetClicksAtMaxCpc,
      bepRevenue: bepUnits * price,
      scenarios: scenarios,
      warnings: []
    };
  }

  SM.calculateBep = calculate;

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
      feePct: SM.$("err-feePct"),
      feeFixed: SM.$("err-feeFixed"),
      refundPct: SM.$("err-refundPct"),
      adBudget: SM.$("err-adBudget"),
      cvrPct: SM.$("err-cvrPct")
    };
    var fields = {
      price: SM.$("price"),
      feePct: SM.$("feePct"),
      feeFixed: SM.$("feeFixed"),
      refundPct: SM.$("refundPct"),
      adBudget: SM.$("adBudget"),
      cvrPct: SM.$("cvrPct")
    };

    Object.keys(errEls).forEach(function (k) {
      if (errEls[k]) errEls[k].textContent = "";
      if (fields[k]) fields[k].removeAttribute("aria-invalid");
    });

    if (!res.ok) {
      res.errors.forEach(function (e) {
        if (errEls[e.field]) {
          errEls[e.field].textContent = e.message;
          if (fields[e.field]) fields[e.field].setAttribute("aria-invalid", "true");
        }
      });
      if (errBox) {
        errBox.hidden = false;
        errBox.innerHTML =
          "<strong>입력값을 확인해 주세요.</strong> " +
          SM.escapeHtml(
            res.errors
              .map(function (e) {
                return e.message;
              })
              .join(" ")
          );
      }
      if (warnBox) {
        warnBox.hidden = true;
        warnBox.innerHTML = "";
      }
      if (inputLine) inputLine.textContent = "";
      if (body) body.innerHTML = '<p class="result-empty">올바른 값을 입력하면 손익분기 결과가 표시됩니다.</p>';
      return;
    }

    if (errBox) {
      errBox.hidden = true;
      errBox.innerHTML = "";
    }

    if (inputLine) {
      inputLine.textContent =
        "입력: 판매가 " +
        SM.fmtKrw(res.price) +
        " · 수수료 " +
        res.feePct +
        "%" +
        (res.feeFixed > 0 ? " + " + SM.fmtKrw(res.feeFixed) : "") +
        " · 환불률 " +
        res.refundPct +
        "% · 광고비 " +
        SM.fmtKrw(res.adBudget) +
        " · 전환율 " +
        res.cvrPct +
        "%";
    }

    if (res.blocked) {
      if (warnBox) {
        warnBox.hidden = false;
        warnBox.innerHTML = '<div class="alert alert-danger">' + SM.escapeHtml(res.message) + "</div>";
      }
      if (body) body.innerHTML = '<p class="result-empty">건당 실수령액이 0원 이하이면 손익분기점을 계산할 수 없습니다.</p>';
      return;
    }

    if (warnBox) {
      warnBox.hidden = true;
      warnBox.innerHTML = "";
    }

    var html = "";

    /* 히어로: 건당 실수령액 */
    html +=
      '<div class="result-hero"><div class="hero-row"><div><span class="label">건당 실수령액 (수수료·환불 반영)</span><span class="value">' +
      SM.fmtKrw(res.unitNet) +
      '</span><span class="sub">판매가 ' +
      SM.fmtKrw(res.price) +
      " − 수수료 " +
      SM.fmtKrw(res.feeAmount) +
      " − 환불 차감 " +
      SM.fmtKrw(res.refundLoss) +
      '</span></div><span class="hero-chip">실수령률 ' +
      res.unitRatePct.toFixed(1) +
      "%</span></div></div>";

    /* 핵심 카드 3개 */
    html += '<div class="stat-grid three">';
    html +=
      '<div class="stat"><span class="label">손익분기 판매 건수</span><span class="value">' +
      SM.fmtInt(res.bepUnits) +
      "<small>건</small></span><span class=\"sub\">광고비 " +
      SM.fmtKrw(res.adBudget) +
      " ÷ 건당 " +
      SM.fmtKrw(res.unitNet) +
      " (올림)</span></div>";
    html +=
      '<div class="stat"><span class="label">최소 목표 ROAS</span><span class="value">' +
      res.bepRoasPct.toFixed(1) +
      "<small>%</small></span><span class=\"sub\">판매가 ÷ 건당 실수령액 × 100</span></div>";
    html +=
      '<div class="stat accent"><span class="label">허용 최대 CPC</span><span class="value">' +
      SM.fmtKrw(res.maxCpc) +
      '</span><span class="sub">필요 클릭수 ' +
      SM.fmtInt(res.neededClicks) +
      "클릭 (전환율 " +
      res.cvrPct +
      "% 기준)</span></div>";
    html += "</div>";

    /* 상세 */
    html += '<ul class="kv-list">';
    html += "<li><span class=\"k\">플랫폼 수수료 (" + res.feePct + "%" + (res.feeFixed > 0 ? " + " + SM.fmtKrw(res.feeFixed) : "") + ")</span><span class=\"v\">" + SM.fmtKrw(res.feeAmount) + "</span></li>";
    html += "<li><span class=\"k\">수수료 차감 후 금액</span><span class=\"v\">" + SM.fmtKrw(res.netAfterFee) + "</span></li>";
    html += "<li><span class=\"k\">예상 환불 차감 (" + res.refundPct + "%)</span><span class=\"v\">" + SM.fmtKrw(res.refundLoss) + "</span></li>";
    html += "<li><span class=\"k\">손익분기 매출 (BEP 건수 × 판매가)</span><span class=\"v\">" + SM.fmtKrw(res.bepRevenue) + "</span></li>";
    html +=
      "<li><span class=\"k\">광고비 회수까지 필요한 클릭수</span><span class=\"v\">" +
      SM.fmtInt(res.neededClicks) +
      "클릭</span></li>";
    if (res.budgetClicksAtMaxCpc !== null) {
      html +=
        "<li><span class=\"k\">허용 CPC로 광고비를 모두 쓸 때 클릭수</span><span class=\"v\">" +
        SM.fmtInt(res.budgetClicksAtMaxCpc) +
        "클릭</span></li>";
    }
    html += "</ul>";

    /* 전환율 시나리오 표 */
    html += "<h3>전환율 시나리오 비교 (1% · 2% · 3% · 5%)</h3>";
    html += '<div class="table-wrap"><table class="tbl">';
    html += "<thead><tr><th>예상 전환율</th><th>1건 판매 필요 클릭</th><th>손익분기 필요 클릭</th><th>허용 최대 CPC</th><th>현재 광고비 기준 클릭</th><th>최소 목표 ROAS</th></tr></thead><tbody>";
    res.scenarios.forEach(function (s) {
      html += '<tr class="' + (s.isCurrent ? "is-current" : "") + '">';
      html += "<td>" + s.cvrPct.toFixed(1) + "%" + (s.isCurrent ? " (입력값)" : "") + "</td>";
      html += "<td>" + SM.fmtInt(s.clicksPerSale) + "클릭</td>";
      html += "<td>" + SM.fmtInt(s.bepClicks) + "클릭</td>";
      html += '<td class="pos">' + SM.fmtKrw(s.maxCpc) + "</td>";
      html += "<td>" + (s.budgetClicks !== null ? SM.fmtInt(s.budgetClicks) + "클릭" : "-") + "</td>";
      html += "<td>" + s.roasPct.toFixed(1) + "%</td>";
      html += "</tr>";
    });
    html += "</tbody></table></div>";
    html +=
      '<p class="table-caption">손익분기 필요 클릭 = 손익분기 판매 건수 ÷ 전환율(올림). 허용 최대 CPC = 건당 실수령액 × 전환율(내림, 보수적 기준). 현재 광고비 기준 클릭 = 광고비 ÷ 허용 최대 CPC(내림).</p>';

    html +=
      '<details class="formula"><summary>적용한 계산식 보기</summary><ul>' +
      "<li>수수료 후 금액 = 판매가 × (1 − 수수료율) − 고정 수수료</li>" +
      "<li>건당 실수령액 = round(수수료 후 금액 × (1 − 환불률))</li>" +
      "<li>손익분기 판매 건수 = ceil(광고비 ÷ 건당 실수령액)</li>" +
      "<li>필요 클릭수 = ceil(손익분기 판매 건수 ÷ 전환율)</li>" +
      "<li>허용 최대 CPC = floor(건당 실수령액 × 전환율)</li>" +
      "<li>최소 목표 ROAS(%) = round1(판매가 ÷ 건당 실수령액 × 100)</li>" +
      "</ul></details>";

    html +=
      '<p class="result-disclaimer">기준일: 2026-12-27 · 가정치(전환율·환불률) 기반의 참고용 시뮬레이션이며 실제 광고 성과나 수익을 보장하지 않습니다. 세무·법률 자문이 아닙니다.</p>';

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
      platformPreset: SM.$("platformPreset"),
      feePct: SM.$("feePct"),
      feeFixed: SM.$("feeFixed"),
      refundPct: SM.$("refundPct"),
      adBudget: SM.$("adBudget"),
      cvrPct: SM.$("cvrPct")
    };
    if (!els.price) return;

    function applyPreset() {
      var preset = SM.findBepPreset(els.platformPreset.value);
      var isCustom = preset.id === "custom";
      els.feePct.disabled = !isCustom;
      els.feeFixed.disabled = !isCustom;
      if (!isCustom) {
        els.feePct.value = preset.feePct;
        els.feeFixed.value = 0;
      }
    }

    // URL 쿼리 복원
    var q = SM.getQuery();
    if (q.price !== undefined) els.price.value = q.price;
    if (q.preset !== undefined) els.platformPreset.value = SM.findBepPreset(q.preset).id;
    if (q.fee !== undefined && els.platformPreset.value === "custom") els.feePct.value = q.fee;
    if (q.fixed !== undefined && els.platformPreset.value === "custom") els.feeFixed.value = q.fixed;
    if (q.refund !== undefined) els.refundPct.value = q.refund;
    if (q.budget !== undefined) els.adBudget.value = q.budget;
    if (q.cvr !== undefined) els.cvrPct.value = q.cvr;
    applyPreset();

    function readInput() {
      return {
        price: els.price.value,
        platformPreset: els.platformPreset.value,
        feePct: els.feePct.value,
        feeFixed: els.feeFixed.value,
        refundPct: els.refundPct.value,
        adBudget: els.adBudget.value,
        cvrPct: els.cvrPct.value
      };
    }

    function update(sync) {
      var input = readInput();
      var res = calculate(input);
      render(res);
      if (sync) {
        var isCustom = SM.findBepPreset(input.platformPreset).id === "custom";
        SM.syncQuery({
          price: input.price,
          preset: input.platformPreset,
          fee: isCustom ? input.feePct : "",
          fixed: isCustom ? input.feeFixed : "",
          refund: input.refundPct,
          budget: input.adBudget,
          cvr: input.cvrPct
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
    form.addEventListener("change", function (e) {
      if (e.target === els.platformPreset) applyPreset();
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
