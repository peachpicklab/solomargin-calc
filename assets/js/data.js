/* =========================================================
   SoloMargin Calc — 검증 상수 (기준일 2026-12-27)
   출처: TOP 2 기획안 "2-1. JSON 데이터"와 1:1 대응
   환율(USD/KRW) 등 변동값은 고정하지 않고 사용자 입력으로 처리한다.
   ========================================================= */
(function (global) {
  "use strict";

  var SM = (global.SoloMargin = global.SoloMargin || {});

  SM.DATA = {
    asOf: "2026-12-27",
    fxDefault: 1400,
    fxMin: 500,
    fxMax: 3000,
    usdPriceMax: 10000,

    gumroad: {
      directFeePct: 10,
      directFeeFixedUsd: 0.5,
      cardFeePct: 2.9,
      cardFeeFixedUsd: 0.3,
      discoverFeePct: 30,
      minPayoutKrw: 40000
    },

    kdp: {
      minUsd: 2.99,
      maxUsd: 12.99,
      rate70Pct: 70,
      rate35Pct: 35,
      deliveryUsdPerMb: 0.15,
      maxFileMb: 650
    },

    playbooks: {
      globalRatePct: 70,
      asia11RatePct: 52
    },

    notion: {
      feePct: 8,
      feeFixedUsd: 0.4,
      fxFeePct: 1,
      minPayoutKrw: 40000
    },

    naver: {
      totalFeePct: 10.64
    },

    tax: {
      incomePct: 3,
      localPct: 0.3,
      minExemptKrw: 1000,
      exemptKrw: 48000000,
      limitKrw: 104000000,
      vatPct: 10,
      businessTypes: [
        { id: "retail_food", label: "소매·음식업", ratePct: 15 },
        { id: "mfg", label: "제조업", ratePct: 20 },
        { id: "lodging", label: "숙박업", ratePct: 25 },
        { id: "info_comm", label: "정보통신업·기타서비스", ratePct: 30 },
        { id: "pro_rent", label: "전문서비스·부동산임대업", ratePct: 40 }
      ]
    },

    bep: {
      presets: [
        { id: "naver_premium", label: "네이버 프리미엄콘텐츠 (10.64%)", feePct: 10.64 },
        { id: "gumroad_discover", label: "Gumroad Discover (30%)", feePct: 30 },
        { id: "custom", label: "직접 입력", feePct: null }
      ]
    }
  };

  SM.findBusinessType = function (id) {
    var list = SM.DATA.tax.businessTypes;
    for (var i = 0; i < list.length; i++) {
      if (list[i].id === id) return list[i];
    }
    return list[3]; // info_comm 기본
  };

  SM.findBepPreset = function (id) {
    var list = SM.DATA.bep.presets;
    for (var i = 0; i < list.length; i++) {
      if (list[i].id === id) return list[i];
    }
    return list[0]; // naver_premium 기본
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
