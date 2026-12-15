/* UTM 링크 빌더 — 100% 브라우저 로컬 처리.
   서버 전송·외부 라이브러리·분석 도구 없음. 입력한 URL과 UTM 값은 이 기기 밖으로 나가지 않습니다. */
'use strict';

/* ============================================================
   1) 순수 계산 로직 (DOM 없이 단위 테스트 가능)
   ============================================================ */
var UtmCore = (function () {
  var UTM_KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content'];

  var UTM_LABELS = {
    utm_source: '소스 (utm_source)',
    utm_medium: '매체 (utm_medium)',
    utm_campaign: '캠페인 (utm_campaign)',
    utm_term: '키워드 (utm_term)',
    utm_content: '콘텐츠 (utm_content)'
  };

  var UTM_SHORT = {
    utm_source: '소스',
    utm_medium: '매체',
    utm_campaign: '캠페인',
    utm_term: '키워드',
    utm_content: '콘텐츠'
  };

  /* 한국 실무에서 자주 쓰는 채널 프리셋. source·medium 값은 소문자·영문·언더바 기준. */
  var PRESETS = [
    { key: 'instagram', label: '인스타그램', mark: 'IG', source: 'instagram', medium: 'social' },
    { key: 'naver_blog', label: '네이버 블로그', mark: 'NB', source: 'naver_blog', medium: 'blog' },
    { key: 'kakaotalk', label: '카카오톡', mark: 'KK', source: 'kakaotalk', medium: 'social' },
    { key: 'youtube', label: '유튜브', mark: 'YT', source: 'youtube', medium: 'video' },
    { key: 'newsletter', label: '뉴스레터', mark: 'NL', source: 'newsletter', medium: 'email' },
    { key: 'qrcode', label: 'QR 코드', mark: 'QR', source: 'qr', medium: 'offline' },
    { key: 'facebook', label: '페이스북', mark: 'FB', source: 'facebook', medium: 'social' },
    { key: 'sms', label: '문자 (SMS)', mark: 'SMS', source: 'sms', medium: 'sms' }
  ];

  /* GA4 기본 채널 분류에 자주 쓰는 medium 값 안내 */
  var MEDIUM_TIPS = [
    { value: 'social', text: '소셜·메신저 공유' },
    { value: 'email', text: '뉴스레터·메일' },
    { value: 'cpc', text: '유료 검색·디스플레이 광고' },
    { value: 'referral', text: '제휴·외부 사이트 링크' },
    { value: 'organic', text: '검색·자연 유입 (보통 자동 수집)' },
    { value: 'offline', text: 'QR·인쇄물·오프라인' }
  ];

  var URL_RE = /^([A-Za-z][A-Za-z0-9+.\-]*):\/\/([^\/?#]*)([^?#]*)(\?[^#]*)?(#[\s\S]*)?$/;

  function text(v) {
    return v === null || v === undefined ? '' : String(v);
  }

  function trim(v) {
    return text(v).replace(/^[\s\uFEFF\u00A0]+|[\s\uFEFF\u00A0]+$/g, '');
  }

  function decodeSafe(v) {
    try {
      return decodeURIComponent(String(v).replace(/\+/g, ' '));
    } catch (e) {
      return String(v);
    }
  }

  function encodeValue(v) {
    /* 공백은 %20, 한글은 UTF-8 퍼센트 인코딩. &·#·=도 값 안에서는 인코딩된다. */
    return encodeURIComponent(trim(v));
  }

  function isUtmKey(key) {
    return UTM_KEYS.indexOf(String(key).toLowerCase()) >= 0;
  }

  function indexOfUtm(key) {
    return UTM_KEYS.indexOf(String(key).toLowerCase());
  }

  function hasHangul(v) {
    return /[\u1100-\u11FF\u3130-\u318F\uAC00-\uD7A3]/.test(text(v));
  }

  function hasUpper(v) {
    return /[A-Z]/.test(text(v));
  }

  /* 쿼리 문자열 → [{key, value, rawKey, rawValue, raw}] */
  function parseQuery(query) {
    var out = [];
    var q = text(query).replace(/^\?/, '');
    if (!q) return out;
    var parts = q.split('&');
    for (var i = 0; i < parts.length; i++) {
      var p = parts[i];
      if (!p) continue;
      var eq = p.indexOf('=');
      var rawKey = eq < 0 ? p : p.slice(0, eq);
      var rawVal = eq < 0 ? '' : p.slice(eq + 1);
      out.push({
        key: decodeSafe(rawKey),
        value: decodeSafe(rawVal),
        rawKey: rawKey,
        rawValue: rawVal,
        raw: p,
        hasEq: eq >= 0
      });
    }
    return out;
  }

  function paramsToRaw(list) {
    var parts = [];
    for (var i = 0; i < list.length; i++) parts.push(list[i].raw);
    return parts.join('&');
  }

  /* URL 분해: scheme·authority·path·query·fragment 를 그대로 보존한다. */
  function parseUrl(input) {
    var s = trim(input);
    if (!s) return { ok: false, error: '기본 URL을 입력해 주세요.' };

    var m = URL_RE.exec(s);
    if (!m) {
      if (/^[A-Za-z][A-Za-z0-9+.\-]*:/.test(s)) {
        return { ok: false, error: 'URL 형식이 올바르지 않습니다. 예: https://example.com/page' };
      }
      return { ok: false, error: 'http:// 또는 https:// 로 시작하는 주소를 입력해 주세요. 예: https://example.com' };
    }

    var scheme = m[1].toLowerCase();
    if (scheme !== 'http' && scheme !== 'https') {
      return { ok: false, error: 'http:// 또는 https:// 주소만 지원합니다. (입력: ' + m[1] + '://)' };
    }

    var authority = m[2];
    var path = m[3] || '';
    var query = (m[4] || '').replace(/^\?/, '');
    var fragment = (m[5] || '').replace(/^#/, '');

    if (/\s/.test(s.split('#')[0])) {
      return { ok: false, error: '주소에 공백이 있습니다. 공백은 %20으로 바꾸거나 없애 주세요.' };
    }
    if (!authority) {
      return { ok: false, error: '도메인이 빠졌습니다. 예: https://example.com' };
    }

    var hostPart = authority.indexOf('@') >= 0 ? authority.slice(authority.lastIndexOf('@') + 1) : authority;
    var hm = /^([^:\s\[\]]+|\[[0-9a-fA-F:]+\])(:(\d{1,5}))?$/.exec(hostPart);
    if (!hm) {
      return { ok: false, error: '도메인 형식이 올바르지 않습니다. 예: https://example.com' };
    }
    var host = hm[1];
    if (hm[3] !== undefined) {
      var port = parseInt(hm[3], 10);
      if (!(port > 0 && port <= 65535)) {
        return { ok: false, error: '포트 번호가 올바르지 않습니다. (1~65535)' };
      }
    }
    var isIp = /^\d{1,3}(\.\d{1,3}){3}$/.test(host) || /^\[/.test(host);
    if (!isIp && !/^localhost$/i.test(host) && host.indexOf('.') < 0) {
      return { ok: false, error: '도메인에 점(.)이 없습니다. 예: https://example.com' };
    }

    var params = parseQuery(query);
    return {
      ok: true,
      normalized: s,
      scheme: scheme,
      authority: authority,
      host: host,
      path: path,
      query: query,
      fragment: fragment,
      params: params,
      baseUrl: scheme + '://' + authority + path
    };
  }

  /* 기본 URL + UTM 값 → 최종 링크.
     기존 쿼리 파라미터와 #fragment 는 그대로 두고, UTM 값이 있는 키만 새 값으로 바꾼다. */
  function buildUrl(baseRaw, utmInput) {
    var p = parseUrl(baseRaw);
    if (!p.ok) return { ok: false, error: p.error };

    var utm = utmInput || {};
    var newParts = [];
    var filled = [];
    var warnings = [];
    var replaced = [];
    var blankBaseKeys = [];

    for (var i = 0; i < UTM_KEYS.length; i++) {
      var key = UTM_KEYS[i];
      var val = trim(utm[key]);
      if (!val) continue;
      if (/[\r\n\t]/.test(val)) {
        return { ok: false, error: UTM_SHORT[key] + ' 값에 줄바꿈이나 탭이 있습니다. 한 줄로 입력해 주세요.' };
      }
      if (val.length > 200) {
        warnings.push(UTM_SHORT[key] + ' 값이 200자를 넘습니다. 보고서에서 읽기 어려우니 더 짧게 줄이세요.');
      }
      if (val !== val.replace(/\s+/g, ' ')) {
        warnings.push(UTM_SHORT[key] + ' 값에 연속 공백이 있습니다. 공백은 하이픈(-)이나 언더바(_)로 바꾸는 편이 안전합니다.');
      }
      newParts.push(key + '=' + encodeValue(val));
      filled.push(key);
    }

    if (!newParts.length) {
      return { ok: false, error: 'UTM 값을 하나 이상 입력해 주세요. 보통 utm_source·utm_medium·utm_campaign을 함께 넣습니다.' };
    }

    /* 기존 쿼리 보존 — 새 UTM 값이 있는 키만 교체 */
    var kept = [];
    for (var j = 0; j < p.params.length; j++) {
      var pr = p.params[j];
      if (isUtmKey(pr.key)) {
        var idx = indexOfUtm(pr.key);
        var target = UTM_KEYS[idx];
        if (filled.indexOf(target) >= 0) {
          replaced.push(pr.key);
          continue;
        }
        if (!trim(utm[target])) blankBaseKeys.push(pr.key);
      }
      kept.push(pr);
    }

    var query = kept.length ? paramsToRaw(kept) : '';
    if (newParts.length) query = query ? query + '&' + newParts.join('&') : newParts.join('&');

    var url = p.scheme + '://' + p.authority + p.path +
      (query ? '?' + query : '') +
      (p.fragment ? '#' + p.fragment : '');

    /* 안내 문구 */
    if (p.fragment) {
      warnings.push('#fragment(해시)는 서버로 전달되지 않습니다. UTM 값은 반드시 ?query 앞부분에만 들어갑니다.');
    }
    for (var w = 0; w < filled.length; w++) {
      var k2 = filled[w];
      var v2 = trim(utm[k2]);
      if (hasUpper(v2)) {
        warnings.push(UTM_SHORT[k2] + ' 값에 대문자가 있습니다. UTM은 대소문자를 구분해 ' + v2 +
          ' 와 ' + v2.toLowerCase() + ' 가 GA4에서 서로 다른 값으로 잡힙니다. 소문자로 통일하세요.');
      }
      if (hasHangul(v2)) {
        warnings.push(UTM_SHORT[k2] + ' 값에 한글이 있습니다. 주소에는 %EA%B0%80 같은 UTF-8 퍼센트 인코딩으로 들어갑니다. ' +
          '일부 도구가 한글을 다른 문자로 바꾸므로 영문 소문자·숫자·언더바를 권장합니다.');
      }
    }
    if (filled.indexOf('utm_source') < 0) {
      warnings.push('utm_source(소스)가 비어 있습니다. 어느 채널에서 온 방문인지 GA4에서 구분하려면 utm_source를 넣으세요.');
    }
    if (filled.indexOf('utm_medium') < 0) {
      warnings.push('utm_medium(매체)이 비어 있습니다. 기본 채널 그룹이 (other)로 묶이지 않도록 utm_medium을 넣으세요.');
    }
    if (filled.indexOf('utm_campaign') < 0) {
      warnings.push('utm_campaign(캠페인)이 비어 있습니다. 같은 채널의 여러 캠페인을 나눠 보려면 utm_campaign을 넣으세요.');
    }
    if (replaced.length) {
      warnings.push('기본 URL에 있던 ' + replaced.join(', ') + ' 값을 새로 입력한 값으로 바꿨습니다.');
    }
    if (blankBaseKeys.length) {
      warnings.push('기본 URL에 ' + blankBaseKeys.join(', ') + ' 값이 남아 있습니다. 지우려면 분석(파서) 탭에서 기본 URL을 정리한 뒤 다시 만드세요.');
    }
    if (url.length > 2000) {
      warnings.push('완성된 링크가 ' + url.length + '자입니다. 2,000자가 넘으면 일부 메신저·광고 도구에서 잘릴 수 있습니다.');
    }

    return {
      ok: true,
      url: url,
      baseUrl: p.baseUrl,
      query: query,
      fragment: p.fragment,
      filled: filled,
      utmCount: filled.length,
      keptCount: kept.length,
      replaced: replaced,
      length: url.length,
      warnings: warnings
    };
  }

  /* 이미 만들어진 UTM 링크 분해 */
  function analyze(input) {
    var p = parseUrl(input);
    if (!p.ok) return { ok: false, error: p.error };

    var utm = [];
    var extraUtm = [];
    var other = [];
    var seen = {};
    var warnings = [];

    for (var i = 0; i < p.params.length; i++) {
      var pr = p.params[i];
      if (isUtmKey(pr.key)) {
        var key = UTM_KEYS[indexOfUtm(pr.key)];
        if (seen[key]) {
          warnings.push(key + ' 값이 ' + (seen[key] + 1) + '번 나옵니다. 뒤에 있는 값이 우선할 수 있으니 하나만 남기세요.');
        }
        seen[key] = (seen[key] || 0) + 1;
        utm.push({ key: key, label: UTM_SHORT[key], value: pr.value, rawValue: pr.rawValue, raw: pr.raw });
      } else if (/^utm_/i.test(pr.key)) {
        extraUtm.push({ key: pr.key, value: pr.value, rawValue: pr.rawValue, raw: pr.raw });
      } else {
        other.push({ key: pr.key, value: pr.value, raw: pr.raw });
      }
    }

    if (!utm.length && !extraUtm.length) {
      warnings.push('이 주소에는 utm_ 파라미터가 없습니다. 그냥 일반 링크이거나 UTM 값이 빠진 주소입니다.');
    }
    var keys = utm.map(function (u) { return u.key; });
    if (utm.length) {
      if (keys.indexOf('utm_source') < 0) warnings.push('utm_source(소스)가 없습니다.');
      if (keys.indexOf('utm_medium') < 0) warnings.push('utm_medium(매체)가 없습니다. GA4 기본 채널 그룹이 (other)로 잡힐 수 있습니다.');
      if (keys.indexOf('utm_campaign') < 0) warnings.push('utm_campaign(캠페인)이 없습니다.');
      for (var u2 = 0; u2 < utm.length; u2++) {
        if (hasHangul(utm[u2].value)) {
          warnings.push(utm[u2].key + ' 값에 한글이 있습니다(' + utm[u2].key + '=' + utm[u2].value + '). 인코딩된 원문: ' + utm[u2].rawValue);
        }
        if (hasUpper(utm[u2].value)) {
          warnings.push(utm[u2].key + ' 값에 대문자가 있습니다. UTM은 대소문자를 구분합니다.');
        }
      }
    }
    for (var o = 0; o < other.length; o++) {
      if (/^(gclid|fbclid|igshid|mc_cid|mc_eid)$/i.test(other[o].key)) {
        warnings.push(other[o].key + ' 같은 자동 추적 파라미터가 함께 있습니다. UTM과 겹치면 유입이 중복으로 잡힐 수 있습니다.');
      }
    }
    if (p.fragment) {
      warnings.push('#fragment(해시)가 있습니다. 해시 뒤 값은 서버로 전달되지 않으니 UTM이 해시 뒤에 있으면 집계되지 않습니다.');
    }

    var editQuery = paramsToRaw(other);
    var editBase = p.baseUrl + (editQuery ? '?' + editQuery : '');

    return {
      ok: true,
      baseUrl: p.baseUrl,
      editBase: editBase,
      path: p.path,
      fragment: p.fragment,
      utm: utm,
      extraUtm: extraUtm,
      other: other,
      utmMap: (function () {
        var map = {};
        for (var i2 = 0; i2 < utm.length; i2++) if (!map[utm[i2].key]) map[utm[i2].key] = utm[i2].value;
        return map;
      })(),
      warnings: warnings,
      length: p.normalized.length
    };
  }

  function utmSnapshot(utm) {
    var o = utm || {};
    var out = {};
    for (var i = 0; i < UTM_KEYS.length; i++) out[UTM_KEYS[i]] = trim(o[UTM_KEYS[i]]);
    return out;
  }

  function summaryOf(utm) {
    var s = utmSnapshot(utm);
    var parts = [];
    if (s.utm_source) parts.push('source=' + s.utm_source);
    if (s.utm_medium) parts.push('medium=' + s.utm_medium);
    if (s.utm_campaign) parts.push('campaign=' + s.utm_campaign);
    return parts.join(' · ');
  }

  function stampOf(d) {
    function p2(v) { return v < 10 ? '0' + v : String(v); }
    return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()) +
      ' ' + p2(d.getHours()) + ':' + p2(d.getMinutes());
  }

  function fileStampOf(d) {
    function p2(v) { return v < 10 ? '0' + v : String(v); }
    return '' + d.getFullYear() + p2(d.getMonth() + 1) + p2(d.getDate()) + '-' + p2(d.getHours()) + p2(d.getMinutes());
  }

  function txtOf(list, stamp) {
    var items = list || [];
    var lines = [];
    lines.push('UTM 캠페인 링크 목록 (' + items.length + '개)');
    if (stamp) lines.push('생성: ' + stamp);
    lines.push('');
    for (var i = 0; i < items.length; i++) {
      lines.push((i + 1) + '. ' + items[i].url);
      var s = summaryOf(items[i].utm);
      if (s) lines.push('   ' + s);
    }
    lines.push('');
    lines.push('※ 디지털 꿀팁 연구소 UTM 링크 빌더에서 만든 목록입니다. 값은 브라우저 밖으로 전송되지 않았습니다.');
    return lines.join('\n');
  }

  function csvCell(v) {
    var s = text(v);
    if (/[",\r\n]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
    return s;
  }

  function csvOf(list) {
    var items = list || [];
    var head = ['번호', 'utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'URL'];
    var lines = [head.join(',')];
    for (var i = 0; i < items.length; i++) {
      var u = utmSnapshot(items[i].utm);
      var row = [String(i + 1), u.utm_source, u.utm_medium, u.utm_campaign, u.utm_term, u.utm_content, items[i].url];
      lines.push(row.map(csvCell).join(','));
    }
    /* 엑셀에서 한글·긴 URL이 깨지지 않도록 UTF-8 BOM + CRLF */
    return '\uFEFF' + lines.join('\r\n') + '\r\n';
  }

  return {
    UTM_KEYS: UTM_KEYS,
    UTM_LABELS: UTM_LABELS,
    UTM_SHORT: UTM_SHORT,
    PRESETS: PRESETS,
    MEDIUM_TIPS: MEDIUM_TIPS,
    text: text,
    trim: trim,
    decodeSafe: decodeSafe,
    encodeValue: encodeValue,
    isUtmKey: isUtmKey,
    parseQuery: parseQuery,
    parseUrl: parseUrl,
    buildUrl: buildUrl,
    analyze: analyze,
    utmSnapshot: utmSnapshot,
    summaryOf: summaryOf,
    stampOf: stampOf,
    fileStampOf: fileStampOf,
    txtOf: txtOf,
    csvOf: csvOf
  };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = UtmCore;

/* ============================================================
   2) 화면 (DOM) — 로컬에서만 동작
   ============================================================ */
(function () {
  if (typeof document === 'undefined') return;

  var C = UtmCore;
  var UTM = C.UTM_KEYS;

  var state = {
    tab: 'build',
    utm: {},
    list: [],
    lastUrl: '',
    parsed: null,
    parsedAt: null,
    generatedAt: null
  };

  var el = {};
  var toastTimer = null;

  function $(id) { return document.getElementById(id); }

  function showToast(message, isError) {
    if (!el.toast) return;
    el.toast.textContent = message;
    el.toast.hidden = false;
    el.toast.className = 'toast' + (isError ? ' err' : '');
    if (toastTimer && typeof window !== 'undefined') window.clearTimeout(toastTimer);
    if (typeof window !== 'undefined' && window.setTimeout) {
      toastTimer = window.setTimeout(function () { el.toast.hidden = true; }, 3200);
    }
  }

  function setText(node, v) {
    if (node) node.textContent = v === null || v === undefined ? '' : String(v);
  }

  function setHidden(node, hidden) {
    if (node) node.hidden = !!hidden;
  }

  function setValue(node, v) {
    if (!node) return;
    node.value = v === null || v === undefined ? '' : String(v);
  }

  /* ---------- 탭 ---------- */
  function switchTab(tab) {
    state.tab = tab === 'parse' ? 'parse' : 'build';
    if (el.buildPane) setHidden(el.buildPane, state.tab !== 'build');
    if (el.parsePane) setHidden(el.parsePane, state.tab !== 'parse');
    var tabs = document.querySelectorAll('[data-tab]');
    for (var i = 0; i < tabs.length; i++) {
      var on = tabs[i].getAttribute('data-tab') === state.tab;
      if (on) tabs[i].classList.add('is-active');
      else tabs[i].classList.remove('is-active');
      tabs[i].setAttribute('aria-selected', on ? 'true' : 'false');
    }
  }

  /* ---------- 만들기 ---------- */
  function readForm() {
    var utm = {};
    for (var i = 0; i < UTM.length; i++) {
      var k = UTM[i];
      utm[k] = el[k] ? el[k].value : '';
    }
    return { base: el.baseUrl ? el.baseUrl.value : '', utm: utm };
  }

  function renderWarnings(node, list) {
    if (!node) return;
    node.textContent = '';
    var items = list || [];
    for (var i = 0; i < items.length; i++) {
      var li = document.createElement('li');
      li.textContent = items[i];
      node.appendChild(li);
    }
    setHidden(node, items.length === 0);
  }

  function renderPresets() {
    var buttons = document.querySelectorAll('[data-preset]');
    for (var i = 0; i < buttons.length; i++) {
      var preset = presetOf(buttons[i].getAttribute('data-preset'));
      if (!preset) continue;
      buttons[i].setAttribute('title', 'source=' + preset.source + ' · medium=' + preset.medium);
      var active = el.utm_source && C.trim(el.utm_source.value).toLowerCase() === preset.source &&
        el.utm_medium && C.trim(el.utm_medium.value).toLowerCase() === preset.medium;
      if (active) buttons[i].classList.add('is-active');
      else buttons[i].classList.remove('is-active');
    }
  }

  function presetOf(key) {
    for (var i = 0; i < C.PRESETS.length; i++) {
      if (C.PRESETS[i].key === key) return C.PRESETS[i];
    }
    return null;
  }

  function applyPreset(key) {
    var preset = presetOf(key);
    if (!preset) return;
    setValue(el.utm_source, preset.source);
    setValue(el.utm_medium, preset.medium);
    renderPresets();
    var res = updatePreview();
    if (res.ok) {
      showToast(preset.label + ' 프리셋: source=' + preset.source + ', medium=' + preset.medium);
    } else {
      showToast(preset.label + ' 프리셋을 채웠습니다. 기본 URL을 입력해 주세요.', true);
    }
  }

  function updatePreview() {
    var form = readForm();
    state.utm = form.utm;
    renderPresets();

    if (!C.trim(form.base)) {
      setHidden(el.resultCard, true);
      setHidden(el.urlError, true);
      renderWarnings(el.warnList, []);
      state.lastUrl = '';
      return { ok: false, error: '' };
    }

    var res = C.buildUrl(form.base, form.utm);
    if (!res.ok) {
      state.lastUrl = '';
      setHidden(el.resultCard, true);
      setText(el.urlError, res.error);
      setHidden(el.urlError, false);
      renderWarnings(el.warnList, []);
      return res;
    }

    state.lastUrl = res.url;
    state.generatedAt = new Date();
    setHidden(el.urlError, true);
    setText(el.urlError, '');
    setValue(el.resultUrl, res.url);
    setText(el.resultMeta, 'UTM ' + res.utmCount + '개 · 기존 쿼리 ' + res.keptCount + '개 유지 · ' + res.length + '자');
    setHidden(el.resultCard, false);
    renderWarnings(el.warnList, res.warnings);
    if (el.openUrlLink) el.openUrlLink.setAttribute('href', res.url);
    return res;
  }

  function resetBuild() {
    setValue(el.baseUrl, '');
    for (var i = 0; i < UTM.length; i++) setValue(el[UTM[i]], '');
    setHidden(el.resultCard, true);
    setHidden(el.urlError, true);
    renderWarnings(el.warnList, []);
    state.lastUrl = '';
    state.utm = {};
    renderPresets();
    showToast('입력한 내용을 지웠습니다.');
    if (el.baseUrl && el.baseUrl.focus) el.baseUrl.focus();
  }

  /* ---------- 복사·저장 ---------- */
  function copyText(value, successMessage) {
    if (!value) {
      showToast('복사할 내용이 없습니다.', true);
      return;
    }
    var ok = false;
    try {
      if (typeof navigator !== 'undefined' && navigator && navigator.clipboard &&
          typeof navigator.clipboard.writeText === 'function' &&
          (typeof window === 'undefined' || window.isSecureContext !== false)) {
        var p = navigator.clipboard.writeText(value);
        if (p && typeof p.then === 'function') {
          p.then(null, function () { showToast('복사하지 못했습니다. 링크를 직접 선택해 복사해 주세요.', true); });
        }
        ok = true;
      }
    } catch (e) { ok = false; }

    if (!ok) {
      try {
        var ta = document.createElement('textarea');
        ta.value = value;
        ta.setAttribute('readonly', 'readonly');
        ta.className = 'visually-hidden';
        document.body.appendChild(ta);
        ta.select();
        ok = document.execCommand ? document.execCommand('copy') : false;
        document.body.removeChild(ta);
      } catch (e2) { ok = false; }
    }
    showToast(ok ? successMessage : '복사하지 못했습니다. 링크를 직접 선택해 복사해 주세요.', !ok);
  }

  function downloadFile(name, content, mime) {
    try {
      var blob = new Blob([content], { type: mime });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = name;
      a.className = 'visually-hidden';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      if (window && window.setTimeout) window.setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
      return true;
    } catch (e) {
      return false;
    }
  }

  /* ---------- 캠페인 목록 ---------- */
  function addToList() {
    var res = updatePreview();
    if (!res || !res.ok) {
      showToast('먼저 올바른 UTM 링크를 만들어 주세요.', true);
      return;
    }
    for (var i = 0; i < state.list.length; i++) {
      if (state.list[i].url === res.url) {
        showToast('이미 목록에 있는 링크입니다.', true);
        return;
      }
    }
    state.list.push({ url: res.url, utm: C.utmSnapshot(state.utm), at: new Date() });
    renderList();
    showToast('목록에 추가했습니다. (' + state.list.length + '개)');
  }

  function renderList() {
    if (!el.listBody) return;
    el.listBody.textContent = '';
    for (var i = 0; i < state.list.length; i++) {
      el.listBody.appendChild(listRow(state.list[i], i));
    }
    setText(el.listCount, String(state.list.length));
    setHidden(el.listEmpty, state.list.length > 0);
    setHidden(el.listTable, state.list.length === 0);
    var empty = state.list.length === 0;
    if (el.copyAllListBtn) el.copyAllListBtn.disabled = empty;
    if (el.saveTxtBtn) el.saveTxtBtn.disabled = empty;
    if (el.saveCsvBtn) el.saveCsvBtn.disabled = empty;
    if (el.clearListBtn) el.clearListBtn.disabled = empty;
  }

  function listRow(item, index) {
    var tr = document.createElement('tr');

    var no = document.createElement('td');
    no.className = 'num-cell';
    no.textContent = String(index + 1);

    var camp = document.createElement('td');
    camp.className = 'camp-cell';
    var title = document.createElement('b');
    title.textContent = item.utm.utm_campaign || '(캠페인 없음)';
    var sub = document.createElement('span');
    sub.className = 'camp-sub';
    sub.textContent = (item.utm.utm_source || '(소스 없음)') + ' / ' + (item.utm.utm_medium || '(매체 없음)');
    camp.appendChild(title);
    camp.appendChild(sub);

    var link = document.createElement('td');
    link.className = 'url-cell';
    var code = document.createElement('code');
    code.textContent = item.url;
    link.appendChild(code);

    var actions = document.createElement('td');
    actions.className = 'actions-cell';

    var copy = document.createElement('button');
    copy.type = 'button';
    copy.className = 'mini-btn';
    copy.textContent = '복사';
    copy.setAttribute('aria-label', (index + 1) + '번 링크 복사');
    copy.addEventListener('click', function () {
      copyText(item.url, (index + 1) + '번 링크를 복사했습니다.');
    });

    var del = document.createElement('button');
    del.type = 'button';
    del.className = 'mini-btn danger';
    del.textContent = '삭제';
    del.setAttribute('aria-label', (index + 1) + '번 링크 삭제');
    del.addEventListener('click', function () {
      state.list.splice(index, 1);
      renderList();
      showToast('목록에서 지웠습니다. (' + state.list.length + '개)');
    });

    actions.appendChild(copy);
    actions.appendChild(del);

    tr.appendChild(no);
    tr.appendChild(camp);
    tr.appendChild(link);
    tr.appendChild(actions);
    return tr;
  }

  function saveTxt() {
    if (!state.list.length) {
      showToast('저장할 링크가 없습니다. 먼저 목록에 추가해 주세요.', true);
      return;
    }
    var ok = downloadFile('utm-links-' + C.fileStampOf(new Date()) + '.txt',
      C.txtOf(state.list, C.stampOf(new Date())), 'text/plain;charset=utf-8');
    showToast(ok ? 'TXT 파일로 저장했습니다.' : '파일로 저장하지 못했습니다. 전체 복사로 붙여넣어 주세요.', !ok);
  }

  function saveCsv() {
    if (!state.list.length) {
      showToast('저장할 링크가 없습니다. 먼저 목록에 추가해 주세요.', true);
      return;
    }
    var ok = downloadFile('utm-links-' + C.fileStampOf(new Date()) + '.csv',
      C.csvOf(state.list), 'text/csv;charset=utf-8');
    showToast(ok ? 'CSV 파일로 저장했습니다. (엑셀에서 바로 열림)' : '파일로 저장하지 못했습니다. 전체 복사로 붙여넣어 주세요.', !ok);
  }

  /* ---------- 분석(파서) ---------- */
  function utmInputValue(key) {
    return state.parsed && state.parsed.utmMap && state.parsed.utmMap[key] ? state.parsed.utmMap[key] : '';
  }

  function runParse() {
    var raw = el.parseInput ? el.parseInput.value : '';
    if (!C.trim(raw)) {
      setHidden(el.parseResult, true);
      setText(el.parseError, 'UTM 링크를 붙여넣어 주세요.');
      setHidden(el.parseError, false);
      state.parsed = null;
      return;
    }
    var res = C.analyze(raw);
    if (!res.ok) {
      setHidden(el.parseResult, true);
      setText(el.parseError, res.error);
      setHidden(el.parseError, false);
      state.parsed = null;
      return;
    }
    state.parsed = res;
    state.parsedAt = new Date();
    setHidden(el.parseError, true);
    setText(el.parseError, '');

    setText(el.parseBase, res.baseUrl);
    setText(el.parseMeta, 'UTM ' + res.utm.length + '개 · 기타 쿼리 ' + res.other.length + '개' +
      (res.extraUtm.length ? ' · 추가 utm_ ' + res.extraUtm.length + '개' : '') +
      (res.fragment ? ' · #fragment 있음' : '') + ' · ' + res.length + '자');
    if (res.fragment) {
      setText(el.parseFragment, '#' + res.fragment);
      setHidden(el.parseFragmentRow, false);
    } else {
      setHidden(el.parseFragmentRow, true);
    }

    el.utmTableBody.textContent = '';
    for (var i = 0; i < res.utm.length; i++) {
      el.utmTableBody.appendChild(utmRow(res.utm[i]));
    }
    if (!res.utm.length) {
      var emptyRow = document.createElement('tr');
      var td = document.createElement('td');
      td.setAttribute('colspan', '3');
      td.className = 'empty-cell';
      td.textContent = 'UTM 파라미터가 없습니다.';
      emptyRow.appendChild(td);
      el.utmTableBody.appendChild(emptyRow);
    }

    if (el.extraUtmBody) {
      el.extraUtmBody.textContent = '';
      for (var j = 0; j < res.extraUtm.length; j++) {
        el.extraUtmBody.appendChild(utmRow(res.extraUtm[j], true));
      }
      setHidden(el.extraUtmBlock, res.extraUtm.length === 0);
    }

    if (el.otherTableBody) {
      el.otherTableBody.textContent = '';
      for (var k = 0; k < res.other.length; k++) {
        el.otherTableBody.appendChild(otherRow(res.other[k]));
      }
      setHidden(el.otherEmpty, res.other.length > 0);
    }

    renderWarnings(el.parseWarnList, res.warnings);
    setHidden(el.parseResult, false);
  }

  function utmRow(item, isExtra) {
    var tr = document.createElement('tr');
    var k = document.createElement('td');
    k.className = 'key-cell';
    var code = document.createElement('code');
    code.textContent = item.key;
    k.appendChild(code);

    var v = document.createElement('td');
    v.className = 'value-cell';
    v.textContent = item.value === '' ? '(빈 값)' : item.value;

    var r = document.createElement('td');
    r.className = 'raw-cell';
    var rc = document.createElement('code');
    rc.textContent = item.raw;
    r.appendChild(rc);

    tr.appendChild(k);
    tr.appendChild(v);
    tr.appendChild(r);
    if (isExtra) tr.className = 'is-extra';
    return tr;
  }

  function otherRow(item) {
    var tr = document.createElement('tr');
    var k = document.createElement('td');
    k.className = 'key-cell';
    var code = document.createElement('code');
    code.textContent = item.key;
    k.appendChild(code);
    var v = document.createElement('td');
    v.className = 'value-cell';
    v.textContent = item.value;
    tr.appendChild(k);
    tr.appendChild(v);
    return tr;
  }

  function applyParsed() {
    if (!state.parsed) {
      showToast('먼저 UTM 링크를 분해해 주세요.', true);
      return;
    }
    var res = state.parsed;
    setValue(el.baseUrl, res.editBase);
    for (var i = 0; i < UTM.length; i++) {
      setValue(el[UTM[i]], utmInputValue(UTM[i]));
    }
    switchTab('build');
    updatePreview();
    showToast('분해한 값을 만들기 화면으로 가져왔습니다. 고친 뒤 다시 생성하세요.');
  }

  /* ---------- 프리셋·매체 안내 렌더 ---------- */
  function renderPresetButtons() {
    if (!el.presetRow) return;
    el.presetRow.textContent = '';
    for (var i = 0; i < C.PRESETS.length; i++) {
      var p = C.PRESETS[i];
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'preset-btn';
      btn.setAttribute('data-preset', p.key);
      btn.setAttribute('aria-label', p.label + ' 프리셋: source ' + p.source + ', medium ' + p.medium);
      var mark = document.createElement('span');
      mark.className = 'preset-mark';
      mark.setAttribute('aria-hidden', 'true');
      mark.textContent = p.mark;
      var label = document.createElement('span');
      label.textContent = p.label;
      btn.appendChild(mark);
      btn.appendChild(label);
      btn.addEventListener('click', (function (key) {
        return function () { applyPreset(key); };
      })(p.key));
      el.presetRow.appendChild(btn);
    }
  }

  function renderMediumTips() {
    if (!el.mediumTips) return;
    el.mediumTips.textContent = '';
    for (var i = 0; i < C.MEDIUM_TIPS.length; i++) {
      var t = C.MEDIUM_TIPS[i];
      var li = document.createElement('li');
      var code = document.createElement('code');
      code.textContent = t.value;
      li.appendChild(code);
      li.appendChild(document.createTextNode(' ' + t.text));
      el.mediumTips.appendChild(li);
    }
  }

  /* ---------- 시작 ---------- */
  function init() {
    el = {
      themeToggle: $('themeToggle'),
      baseUrl: $('baseUrl'),
      utm_source: $('utm_source'),
      utm_medium: $('utm_medium'),
      utm_campaign: $('utm_campaign'),
      utm_term: $('utm_term'),
      utm_content: $('utm_content'),
      buildBtn: $('buildBtn'),
      resetBtn: $('resetBtn'),
      urlError: $('urlError'),
      warnList: $('warnList'),
      resultCard: $('resultCard'),
      resultUrl: $('resultUrl'),
      resultMeta: $('resultMeta'),
      copyUrlBtn: $('copyUrlBtn'),
      addListBtn: $('addListBtn'),
      openUrlLink: $('openUrlLink'),
      presetRow: $('presetRow'),
      mediumTips: $('mediumTips'),
      buildPane: $('buildPane'),
      parsePane: $('parsePane'),
      parseInput: $('parseInput'),
      parseBtn: $('parseBtn'),
      parseClearBtn: $('parseClearBtn'),
      parseError: $('parseError'),
      parseResult: $('parseResult'),
      parseBase: $('parseBase'),
      parseMeta: $('parseMeta'),
      parseFragmentRow: $('parseFragmentRow'),
      parseFragment: $('parseFragment'),
      utmTableBody: $('utmTableBody'),
      extraUtmBlock: $('extraUtmBlock'),
      extraUtmBody: $('extraUtmBody'),
      otherTableBody: $('otherTableBody'),
      otherEmpty: $('otherEmpty'),
      parseWarnList: $('parseWarnList'),
      parseApplyBtn: $('parseApplyBtn'),
      parseCopyBtn: $('parseCopyBtn'),
      listBody: $('listBody'),
      listTable: $('listTable'),
      listEmpty: $('listEmpty'),
      listCount: $('listCount'),
      copyAllListBtn: $('copyAllListBtn'),
      saveTxtBtn: $('saveTxtBtn'),
      saveCsvBtn: $('saveCsvBtn'),
      clearListBtn: $('clearListBtn'),
      toast: $('toast'),
      year: $('year')
    };

    if (el.year) el.year.textContent = String(new Date().getFullYear());

    renderPresetButtons();
    renderMediumTips();

    var tabs = document.querySelectorAll('[data-tab]');
    for (var i = 0; i < tabs.length; i++) {
      tabs[i].addEventListener('click', (function (node) {
        return function () { switchTab(node.getAttribute('data-tab')); };
      })(tabs[i]));
    }

    var inputs = [el.baseUrl];
    for (var u = 0; u < UTM.length; u++) inputs.push(el[UTM[u]]);
    for (var n = 0; n < inputs.length; n++) {
      if (!inputs[n]) continue;
      inputs[n].addEventListener('input', function () { updatePreview(); });
      inputs[n].addEventListener('change', function () { updatePreview(); });
    }

    if (el.buildBtn) {
      el.buildBtn.addEventListener('click', function () {
        var res = updatePreview();
        if (!res.ok) {
          showToast(res.error || '링크를 만들지 못했습니다. 입력값을 확인해 주세요.', true);
          return;
        }
        showToast('UTM 링크를 만들었습니다. (' + res.length + '자)');
      });
    }
    if (el.resetBtn) el.resetBtn.addEventListener('click', resetBuild);

    if (el.copyUrlBtn) {
      el.copyUrlBtn.addEventListener('click', function () {
        if (!state.lastUrl) {
          showToast('복사할 링크가 없습니다. 먼저 링크를 만들어 주세요.', true);
          return;
        }
        copyText(state.lastUrl, 'UTM 링크를 복사했습니다.');
      });
    }
    if (el.addListBtn) el.addListBtn.addEventListener('click', addToList);

    if (el.parseBtn) el.parseBtn.addEventListener('click', runParse);
    if (el.parseInput) {
      el.parseInput.addEventListener('input', function () {
        if (state.parsed) runParse();
      });
    }
    if (el.parseClearBtn) {
      el.parseClearBtn.addEventListener('click', function () {
        setValue(el.parseInput, '');
        setHidden(el.parseResult, true);
        setHidden(el.parseError, true);
        state.parsed = null;
        showToast('붙여넣은 주소를 지웠습니다.');
      });
    }
    if (el.parseApplyBtn) el.parseApplyBtn.addEventListener('click', applyParsed);
    if (el.parseCopyBtn) {
      el.parseCopyBtn.addEventListener('click', function () {
        if (state.parsed && state.parsed.editBase) copyText(state.parsed.editBase, '기본 URL(쿼리 제외)을 복사했습니다.');
        else showToast('복사할 기본 URL이 없습니다.', true);
      });
    }

    if (el.copyAllListBtn) {
      el.copyAllListBtn.addEventListener('click', function () {
        if (!state.list.length) {
          showToast('복사할 링크가 없습니다.', true);
          return;
        }
        var lines = [];
        for (var r = 0; r < state.list.length; r++) lines.push(state.list[r].url);
        copyText(lines.join('\n'), '목록의 링크 ' + state.list.length + '개를 복사했습니다.');
      });
    }
    if (el.saveTxtBtn) el.saveTxtBtn.addEventListener('click', saveTxt);
    if (el.saveCsvBtn) el.saveCsvBtn.addEventListener('click', saveCsv);
    if (el.clearListBtn) {
      el.clearListBtn.addEventListener('click', function () {
        if (!state.list.length) return;
        state.list = [];
        renderList();
        showToast('목록을 비웠습니다.');
      });
    }

    if (el.themeToggle) {
      el.themeToggle.addEventListener('click', function () {
        var root = document.documentElement;
        var dark = root.getAttribute('data-theme') === 'dark';
        if (!root.getAttribute('data-theme')) {
          dark = typeof window !== 'undefined' && window.matchMedia &&
            window.matchMedia('(prefers-color-scheme: dark)').matches;
        }
        root.setAttribute('data-theme', dark ? 'light' : 'dark');
        el.themeToggle.setAttribute('aria-label', (dark ? '라이트' : '다크') + ' 테마로 전환');
      });
    }

    switchTab('build');
    renderList();
    updatePreview();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
