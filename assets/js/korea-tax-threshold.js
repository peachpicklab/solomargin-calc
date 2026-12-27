/* =========================================================
   계산기 2 — 비사업자 3.3% 원천징수 & 간이과세 구간 체크 계산기
   calculatorId: korea-tax-threshold
   스펙: TOP 2 기획안 1-2
   - 3.3% (소득세 3% + 지방소득세 0.3%), 10원 미만 절사, 소득세 1,000원 미만 소액부징수
   - 세후→세전 역산: round(금액 ÷ 0.967)
   - 간이과세: 4,800만 원 미만 납부면제 / 1억 400만 원 미만 간이과세 / 이상 일반과세 전환 대상
   ========================================================= */
(function (global) {
  "use strict";

  var SM = (global.SoloMargin = global.SoloMargin || {});

  function num(v) {
    return SM.parseNum(v);
  }

  // 원천징수 계산: amount(세전, 원) → { incomeTax, localTax, totalTax, netAmount, exempt, rawIncomeTax }
  function withholding(amount) {
    var D = SM.DATA;
    var rawIncome = SM.floor10((amount * D.tax.incomePct) / 100);
    var exempt = rawIncome < D.tax.minExemptKrw;
    var incomeTax = exempt ? 0 : rawIncome;
    var localTax = exempt ? 0 : SM.floor10((incomeTax * 10) / 100); // 소득세의 10%, 10원 미만 절사
    var totalTax = incomeTax + localTax;
    return {
      rawIncomeTax: rawIncome,
      exempt: exempt,
      incomeTax: incomeTax,
      localTax: localTax,
      totalTax: totalTax,
      netAmount: amount - totalTax
    };
  }

  /* ---------------------------------------------------------
     순수 계산 함수
     input: { mode: 'pre_tax'|'post_tax', amount, annualRevenue, businessType }
     --------------------------------------------------------- */
  function calculate(input) {
    var D = SM.DATA;
    var errors = [];
    var warnings = [];

    var mode = input.mode === "post_tax" ? "post_tax" : "pre_tax";
    var amount = num(input.amount);
    var annualRaw = input.annualRevenue;
    var annualRevenue =
      annualRaw === undefined || annualRaw === null || String(annualRaw).trim() === "" ? 0 : num(annualRaw);
    var bt = SM.findBusinessType(input.businessType);

    if (!SM.isValidNum(amount) || amount <= 0) {
      errors.push({ field: "amount", message: "0보다 큰 금액을 입력하세요." });
    } else if (amount > 1000000000) {
      errors.push({ field: "amount", message: "금액은 10억 원 이하로 입력하세요." });
    }
    if (!SM.isValidNum(annualRevenue) || annualRevenue < 0) {
      errors.push({ field: "annualRevenue", message: "연 매출은 0원 이상의 숫자로 입력하세요." });
    } else if (annualRevenue > 1000000000) {
      errors.push({ field: "annualRevenue", message: "연 매출은 10억 원 이하로 입력하세요." });
    }
    if (errors.length) return { ok: false, errors: errors };

    /* ---------- A/B. 3.3% 원천징수 ---------- */
    var preTax, targetNet, taxInfo, postTaxNote = null;
    if (mode === "pre_tax") {
      preTax = amount;
      taxInfo = withholding(preTax);
      targetNet = null;
      postTaxNote = null;
    } else {
      targetNet = amount;
      preTax = Math.round(amount / 0.967); // 세후→세전 역산 근사
      taxInfo = withholding(preTax);
      // 역산 결과가 소액부징수 구간(소득세 1,000원 미만)이면 세금을 떼지 않으므로 세전 = 세후
      if (taxInfo.exempt) {
        preTax = amount;
        taxInfo = withholding(preTax);
      }
      var diff = taxInfo.netAmount - targetNet;
      if (diff !== 0) {
        postTaxNote =
          "10원 미만 절사와 원 단위 반올림 때문에 세전 " +
          SM.fmtKrw(preTax) +
          " 기준 실수령액은 " +
          SM.fmtKrw(taxInfo.netAmount) +
          "으로 입력한 실수령액보다 " +
          SM.fmtKrw(Math.abs(diff)) +
          (diff > 0 ? " 많습니다." : " 적습니다.") +
          " 차이가 나면 세전 금액을 10원 단위로 조정해 보세요.";
      }
    }

    if (taxInfo.exempt) {
      warnings.push({
        type: "info",
        text:
          "소액부징수 적용: 산출 소득세가 " +
          SM.fmtKrw(taxInfo.rawIncomeTax) +
          "(1,000원 미만)이라 원천징수를 하지 않습니다." +
          (mode === "pre_tax" ? " 실수령액은 " + SM.fmtKrw(preTax) + " 전액입니다." : " 세전 금액과 실수령액이 같습니다.")
      });
    }

    /* ---------- C. 간이과세 구간 ---------- */
    var segment, segmentLabel, segmentBadgeType, vatEstimate, message;
    var ratePct = bt.ratePct;
    if (annualRevenue < D.tax.exemptKrw) {
      segment = "exempt";
      segmentLabel = "4,800만 원 미만 — 간이과세자 부가세 납부면제";
      segmentBadgeType = "best";
      vatEstimate = 0;
      message =
        "4,800만 원 납부면제 구간까지 " +
        SM.fmtManwon(D.tax.exemptKrw - annualRevenue) +
        " 남았습니다. 납부는 면제돼도 1월 25일 부가가치세 신고는 필수입니다.";
    } else if (annualRevenue < D.tax.limitKrw) {
      segment = "simplified";
      segmentLabel = "4,800만 원 이상 ~ 1억 400만 원 미만 — 간이과세자 (업종별 부가가치율 × 10%)";
      segmentBadgeType = "note";
      vatEstimate = SM.roundKrw(annualRevenue * (ratePct / 100) * (D.tax.vatPct / 100));
      message =
        "일반과세 전환 기준(1억 400만 원)까지 " +
        SM.fmtManwon(D.tax.limitKrw - annualRevenue) +
        " 남았습니다. 직전 연도 매출이 4,800만 원 이상이면 원칙적으로 세금계산서 발급 체계가 적용됩니다.";
    } else {
      segment = "general";
      segmentLabel = "1억 400만 원 이상 — 다음 해 7월 1일 일반과세 전환 대상";
      segmentBadgeType = "zero";
      vatEstimate = SM.roundKrw(annualRevenue * (ratePct / 100) * (D.tax.vatPct / 100));
      message = "연 매출이 1억 400만 원 이상입니다. 다음 해 7월 1일부터 일반과세자로 전환됩니다.";
    }

    if (bt.id === "pro_rent") {
      var extra =
        annualRevenue >= D.tax.exemptKrw
          ? " 현재 매출(4,800만 원 이상)은 다음 해 7월 1일 일반과세 전환 대상에 해당할 수 있으니 세무서·세무사에게 확인하세요."
          : "";
      warnings.push({
        type: "warn",
        text: "부동산임대업은 일반과세 전환 기준이 4,800만 원입니다. (일반 업종의 간이과세 상한 1억 400만 원과 다름)" + extra
      });
    }

    return {
      ok: true,
      mode: mode,
      amount: amount,
      preTax: preTax,
      targetNet: targetNet,
      rawIncomeTax: taxInfo.rawIncomeTax,
      exempt: taxInfo.exempt,
      incomeTax: taxInfo.incomeTax,
      localTax: taxInfo.localTax,
      totalTax: taxInfo.totalTax,
      netAmount: taxInfo.netAmount,
      postTaxNote: postTaxNote,
      annualRevenue: annualRevenue,
      businessType: bt,
      ratePct: ratePct,
      segment: segment,
      segmentLabel: segmentLabel,
      segmentBadgeType: segmentBadgeType,
      vatEstimate: vatEstimate,
      remainingTo48: Math.max(0, D.tax.exemptKrw - annualRevenue),
      remainingTo104: Math.max(0, D.tax.limitKrw - annualRevenue),
      message: message,
      warnings: warnings
    };
  }

  SM.calculateTaxThreshold = calculate;
  SM.taxWithholding = withholding;

  /* ---------------------------------------------------------
     화면 렌더링
     --------------------------------------------------------- */
  function render(res) {
    var body = SM.$("result-body");
    var errBox = SM.$("result-error");
    var warnBox = SM.$("result-warnings");
    var inputLine = SM.$("result-input");
    var errAmount = SM.$("err-amount");
    var errAnnual = SM.$("err-annualRevenue");
    var amountEl = SM.$("amount");
    var annualEl = SM.$("annualRevenue");

    if (errAmount) errAmount.textContent = "";
    if (errAnnual) errAnnual.textContent = "";
    if (amountEl) amountEl.removeAttribute("aria-invalid");
    if (annualEl) annualEl.removeAttribute("aria-invalid");

    if (!res.ok) {
      res.errors.forEach(function (e) {
        if (e.field === "amount") {
          if (errAmount) errAmount.textContent = e.message;
          if (amountEl) amountEl.setAttribute("aria-invalid", "true");
        }
        if (e.field === "annualRevenue") {
          if (errAnnual) errAnnual.textContent = e.message;
          if (annualEl) annualEl.setAttribute("aria-invalid", "true");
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
      if (body) body.innerHTML = '<p class="result-empty">올바른 금액을 입력하면 계산 결과가 표시됩니다.</p>';
      return;
    }

    if (errBox) {
      errBox.hidden = true;
      errBox.innerHTML = "";
    }

    if (inputLine) {
      inputLine.textContent =
        "입력: " +
        (res.mode === "pre_tax" ? "세전 " + SM.fmtKrw(res.preTax) : "세후 " + SM.fmtKrw(res.targetNet)) +
        " · 연 매출 " +
        SM.fmtKrw(res.annualRevenue) +
        " · " +
        res.businessType.label +
        " (부가가치율 " +
        res.ratePct +
        "%)";
    }

    if (warnBox) {
      if (res.warnings.length) {
        warnBox.hidden = false;
        warnBox.innerHTML = res.warnings
          .map(function (w) {
            var cls = w.type === "danger" ? "danger" : w.type === "info" ? "info" : "warn";
            return '<div class="alert alert-' + cls + '">' + SM.escapeHtml(w.text) + "</div>";
          })
          .join("");
      } else {
        warnBox.hidden = true;
        warnBox.innerHTML = "";
      }
    }

    var html = "";

    /* ---------- 카드 1: 3.3% 결과 ---------- */
    if (res.mode === "pre_tax") {
      html +=
        '<div class="result-hero"><div class="hero-row"><div><span class="label">실수령액</span><span class="value">' +
        SM.fmtKrw(res.netAmount) +
        '</span><span class="sub">세전 ' +
        SM.fmtKrw(res.preTax) +
        " − 원천징수 " +
        SM.fmtKrw(res.totalTax) +
        "</span></div>" +
        (res.exempt ? '<span class="hero-chip">소액부징수 적용</span>' : "") +
        "</div></div>";

      html += '<div class="stat-grid four">';
      html += '<div class="stat"><span class="label">세전 금액</span><span class="value">' + SM.fmtKrw(res.preTax) + "</span></div>";
      var incomeSub = res.exempt
        ? '<span class="sub">산출 ' + SM.fmtKrw(res.rawIncomeTax) + " → 1,000원 미만 면제</span>"
        : '<span class="sub">10원 미만 절사</span>';
      html +=
        '<div class="stat"><span class="label">소득세 (3%)</span><span class="value">' +
        SM.fmtKrw(res.incomeTax) +
        "</span>" +
        incomeSub +
        "</div>";
      html += '<div class="stat"><span class="label">지방소득세 (0.3%)</span><span class="value">' + SM.fmtKrw(res.localTax) + "</span></div>";
      html += '<div class="stat accent"><span class="label">공제 합계</span><span class="value">' + SM.fmtKrw(res.totalTax) + "</span></div>";
      html += "</div>";
    } else {
      html +=
        '<div class="result-hero"><div class="hero-row"><div><span class="label">세전 금액 (추정)</span><span class="value">' +
        SM.fmtKrw(res.preTax) +
        '</span><span class="sub">세후 ' +
        SM.fmtKrw(res.targetNet) +
        " ÷ 0.967 반올림" +
        "</span></div>" +
        (res.exempt ? '<span class="hero-chip">소액부징수 적용</span>' : "") +
        "</div></div>";

      html += '<div class="stat-grid four">';
      html += '<div class="stat"><span class="label">소득세 (3%)</span><span class="value">' + SM.fmtKrw(res.incomeTax) + "</span></div>";
      html += '<div class="stat"><span class="label">지방소득세 (0.3%)</span><span class="value">' + SM.fmtKrw(res.localTax) + "</span></div>";
      html += '<div class="stat"><span class="label">공제 합계</span><span class="value">' + SM.fmtKrw(res.totalTax) + "</span></div>";
      html += '<div class="stat accent"><span class="label">실수령액 (입력값)</span><span class="value">' + SM.fmtKrw(res.targetNet) + "</span></div>";
      html += "</div>";

      if (res.postTaxNote) {
        html += '<div class="alert alert-info">' + SM.escapeHtml(res.postTaxNote) + "</div>";
      }
    }

    /* ---------- 카드 2: 간이과세 구간 ---------- */
    var badgeCls = "badge-" + res.segmentBadgeType;
    var badgeText =
      res.segment === "exempt" ? "납부면제 구간" : res.segment === "simplified" ? "간이과세 과세 구간" : "일반과세 전환 대상";

    html += '<h3 style="margin-top:18px">간이과세 구간 체크 <span class="badge ' + badgeCls + '">' + badgeText + "</span></h3>";
    html += '<p class="result-input" style="margin:0 0 8px">' + SM.escapeHtml(res.segmentLabel) + "</p>";

    html += '<ul class="kv-list">';
    html += '<li><span class="k">연 누적 매출 (공급대가)</span><span class="v">' + SM.fmtKrw(res.annualRevenue) + "</span></li>";
    if (res.segment === "exempt") {
      html += '<li><span class="k">4,800만 원 납부면제 기준까지</span><span class="v">' + SM.fmtManwon(res.remainingTo48) + " 남음</span></li>";
      html += '<li><span class="k">공제 전 추정 부가세</span><span class="v">0원 (납부면제)</span></li>';
    } else if (res.segment === "simplified") {
      html += '<li><span class="k">1억 400만 원 일반과세 전환 기준까지</span><span class="v">' + SM.fmtManwon(res.remainingTo104) + " 남음</span></li>";
      html +=
        '<li><span class="k">공제 전 추정 부가세 (' +
        res.businessType.label +
        " " +
        res.ratePct +
        '%)</span><span class="v">' +
        SM.fmtKrw(res.vatEstimate) +
        "</span></li>";
    } else {
      html += '<li><span class="k">과세 유형</span><span class="v">다음 해 7월 1일 일반과세 전환</span></li>';
      html +=
        '<li><span class="k">참고: 간이과세 가정 시 추정 부가세 (' +
        res.businessType.label +
        " " +
        res.ratePct +
        '%)</span><span class="v">' +
        SM.fmtKrw(res.vatEstimate) +
        "</span></li>";
    }
    html += "</ul>";

    html += '<div class="alert alert-info">' + SM.escapeHtml(res.message) + "</div>";

    html +=
      '<details class="formula"><summary>적용한 계산식 보기</summary><ul>' +
      "<li>소득세 = 지급액 × 3% → 10원 미만 절사. 1,000원 미만이면 소액부징수로 0원</li>" +
      "<li>지방소득세 = 소득세 × 10% → 10원 미만 절사</li>" +
      "<li>실수령액 = 지급액 − (소득세 + 지방소득세)</li>" +
      "<li>세후→세전 역산 = 실수령 희망액 ÷ 0.967 (원 단위 반올림, 절사로 수 원 차이 가능)</li>" +
      "<li>간이과세 공제 전 추정 부가세 = 연 공급대가 × 업종별 부가가치율 × 10% (4,800만 원 미만은 0원·면제)</li>" +
      "</ul></details>";

    html +=
      '<p class="result-disclaimer">기준일: 2026-12-27 · 일반 정보 제공 목적의 참고용 계산기이며 개별 세무·법률 자문이 아닙니다. 업종·배제 요건·과세기간에 따라 실제 세액이 다를 수 있으니 신고 전 국세청 홈택스를 확인하거나 세무사와 상담하세요.</p>';

    if (body) body.innerHTML = html;
  }

  /* ---------------------------------------------------------
     DOM 연결
     --------------------------------------------------------- */
  function init() {
    var form = SM.$("calc-form");
    if (!form) return;

    var els = {
      amount: SM.$("amount"),
      annualRevenue: SM.$("annualRevenue"),
      businessType: SM.$("businessType"),
      modePre: SM.$("mode-pre_tax"),
      modePost: SM.$("mode-post_tax")
    };
    if (!els.amount) return;

    var q = SM.getQuery();
    if (q.mode === "post_tax" && els.modePost) {
      els.modePost.checked = true;
    } else if (q.mode === "pre_tax" && els.modePre) {
      els.modePre.checked = true;
    }
    if (q.amount !== undefined) els.amount.value = q.amount;
    if (q.annual !== undefined) els.annualRevenue.value = q.annual;
    if (q.type !== undefined) {
      var bt = SM.findBusinessType(q.type);
      if (bt) els.businessType.value = bt.id;
    }

    function readInput() {
      var mode = els.modePost && els.modePost.checked ? "post_tax" : "pre_tax";
      return {
        mode: mode,
        amount: els.amount.value,
        annualRevenue: els.annualRevenue.value,
        businessType: els.businessType.value
      };
    }

    function update(sync) {
      var input = readInput();
      var res = calculate(input);
      render(res);
      if (sync) {
        SM.syncQuery({
          mode: input.mode,
          amount: input.amount,
          annual: input.annualRevenue,
          type: input.businessType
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
