/* =========================================================
   SoloMargin Calc — 공통 유틸리티
   - 반올림 규칙: USD 소수 둘째 자리(round2), KRW 1원 단위(roundKrw),
     실수령률 소수 첫째 자리(round1), 10원 미만 절사(floor10)
   - 입력 파싱, 숫자 포맷, URL 쿼리 동기화/복원, 플레이스홀더 링크 정리
   ========================================================= */
(function (global) {
  "use strict";

  var SM = (global.SoloMargin = global.SoloMargin || {});
  var EPS = 1e-9;

  /* ---------- 반올림 ---------- */
  // 0.735처럼 이진수로 정확히 표현되지 않는 값도 사사오입되도록 아주 작은 보정값을 더한다.
  SM.round2 = function (x) {
    return Math.round((x + EPS) * 100) / 100;
  };
  SM.round1 = function (x) {
    return Math.round((x + EPS) * 10) / 10;
  };
  SM.roundKrw = function (x) {
    return Math.round(x + EPS);
  };
  SM.floorKrw = function (x) {
    return Math.floor(x + EPS);
  };
  // 10원 미만 절사 (원 단위 금액을 10원 단위로 내림)
  SM.floor10 = function (x) {
    return Math.floor((x + EPS) / 10) * 10;
  };
  SM.ceilSafe = function (x) {
    return Math.ceil(x - EPS);
  };

  /* ---------- 숫자 포맷 ---------- */
  function commafy(intStr) {
    return intStr.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  }

  // 1234567 -> "1,234,567"
  SM.fmtInt = function (n) {
    var v = Math.round(n + EPS);
    var sign = v < 0 ? "-" : "";
    return sign + commafy(String(Math.abs(v)));
  };

  // 12345 -> "12,345원"
  SM.fmtKrw = function (n) {
    var v = Math.round(n + EPS);
    return (v < 0 ? "-" : "") + commafy(String(Math.abs(v))) + "원";
  };

  // 20.97 -> "$20.97"
  SM.fmtUsd = function (n) {
    var v = SM.round2(n);
    var neg = v < 0;
    var abs = Math.abs(v).toFixed(2);
    var parts = abs.split(".");
    return (neg ? "-$" : "$") + commafy(parts[0]) + "." + parts[1];
  };

  // 83.9 -> "83.9%"
  SM.fmtPct = function (n) {
    return (Math.round((n + EPS) * 10) / 10).toFixed(1) + "%";
  };

  // 13,000,000 -> "1,300만 원" (금액이 1만 원 미만이면 "5,000원")
  SM.fmtManwon = function (n) {
    var v = Math.max(0, Math.round(n + EPS));
    if (v < 10000) return SM.fmtKrw(v);
    var man = v / 10000;
    if (Math.abs(man - Math.round(man)) < 0.05) return commafy(String(Math.round(man))) + "만 원";
    return man.toFixed(1).replace(/\B(?=(\d{3})+(?!\d))/g, ",") + "만 원";
  };

  /* ---------- 입력 파싱 ---------- */
  // 빈값·문자 → NaN. 쉼표는 제거해 허용. (음수는 호출부에서 검증)
  SM.parseNum = function (raw) {
    if (raw === null || raw === undefined) return NaN;
    var s = String(raw).replace(/,/g, "").trim();
    if (s === "") return NaN;
    if (!/^[+-]?\d+(\.\d+)?$/.test(s)) return NaN;
    var n = Number(s);
    return isFinite(n) ? n : NaN;
  };

  SM.isValidNum = function (n) {
    return typeof n === "number" && isFinite(n);
  };

  /* ---------- URL 쿼리 ---------- */
  SM.getQuery = function () {
    if (typeof location === "undefined" || !location.search) return {};
    var out = {};
    var usp = new URLSearchParams(location.search);
    usp.forEach(function (v, k) {
      out[k] = v;
    });
    return out;
  };

  // 입력값을 ?key=value 형태로 주소창에 반영 (히스토리에는 쌓지 않음 → 새로고침·뒤로가기 시 복원됨)
  SM.syncQuery = function (params) {
    if (typeof location === "undefined" || typeof history === "undefined" || !history.replaceState) return;
    var usp = new URLSearchParams();
    Object.keys(params).forEach(function (k) {
      var v = params[k];
      if (v === null || v === undefined || v === "") return;
      usp.set(k, String(v));
    });
    var qs = usp.toString();
    var url = location.pathname + (qs ? "?" + qs : "") + (location.hash || "");
    try {
      history.replaceState(null, "", url);
    } catch (e) {
      /* 파일 미리보기 등 replaceState가 막힌 환경은 무시 */
    }
  };

  /* ---------- DOM 도우미 ---------- */
  SM.$ = function (id) {
    return typeof document !== "undefined" ? document.getElementById(id) : null;
  };

  SM.escapeHtml = function (s) {
    return String(s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  };

  // 아직 치환되지 않은 {{...}} 플레이스홀더 링크는 배포 화면에서 숨긴다.
  SM.hideUnresolvedPlaceholderLinks = function () {
    if (typeof document === "undefined") return;
    var links = document.querySelectorAll('a[href*="{{"]');
    Array.prototype.forEach.call(links, function (a) {
      var holder = a.closest ? a.closest("[data-hide-if-unresolved]") : null;
      if (holder) {
        holder.hidden = true;
        return;
      }
      var li = a.closest ? a.closest("li") : null;
      if (li) {
        li.hidden = true;
      } else {
        a.hidden = true;
      }
    });
    var lists = document.querySelectorAll("[data-related-blog-list]");
    Array.prototype.forEach.call(lists, function (ul) {
      var visible = ul.querySelectorAll("li:not([hidden])");
      if (visible.length === 0) {
        var box = ul.closest ? ul.closest("[data-related-blog-block]") : null;
        if (box) box.hidden = true;
      }
    });
  };

  // 모든 계산기 페이지 공통 초기화
  SM.commonInit = function () {
    SM.hideUnresolvedPlaceholderLinks();
  };

  SM.EPS = EPS;
})(typeof globalThis !== "undefined" ? globalThis : this);
