/*
 * ツール共通のテーマ（アクセント色とライト／ダーク）。
 * きろくカレンダーの「見た目」の設定を localStorage の "tools:theme" に写しておき、
 * どのツールでもそれを読んで同じ色・同じモードで表示する。<head> で同期的に読み込むこと。
 */
(function () {
  var KEY = 'tools:theme';
  var DEFAULT = '#007aff';
  function hex(v) { return /^#[0-9a-fA-F]{6}$/.test(v || '') ? v : DEFAULT; }
  function rgb(h) { return [1, 3, 5].map(function (i) { return parseInt(h.substr(i, 2), 16); }); }
  function mix(h, to, a) {
    var x = rgb(h), y = rgb(to);
    return '#' + x.map(function (v, i) { return Math.round(v + (y[i] - v) * a).toString(16).padStart(2, '0'); }).join('');
  }
  function lum(h) {
    var c = rgb(h).map(function (v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); });
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  }
  function fgFor(h) {
    var l = lum(h);
    return (1.05 / (l + 0.05)) >= ((l + 0.05) / (lum('#20302c') + 0.05)) ? '#ffffff' : '#20302c';
  }
  function read() {
    try { return JSON.parse(localStorage.getItem(KEY) || 'null') || {}; } catch (e) { return {}; }
  }
  function apply(t) {
    var a = hex(t.accentColor);
    var dark = mix(a, '#000000', 0.28), light = mix(a, '#ffffff', 0.45), fg = fgFor(a);
    var r = rgb(a).join(',');
    var css =
      'html:root{--accent:' + a + ';--tint:' + a + ';--primary:' + a + ';--primary-dark:' + dark + ';--accent-dark:' + dark +
      ';--accent-text:' + dark + ';--primary-fg:' + fg + ';--accent-ink:' + fg + ';--on-accent:' + fg +
      ';--accent-soft:rgba(' + r + ',.12);--tint-soft:rgba(' + r + ',.12)}' +
      '@media (prefers-color-scheme: dark){html:root:not([data-theme="light"]){--primary-dark:' + light + ';--accent-dark:' + light + ';--accent-text:' + light + ';--accent-soft:rgba(' + r + ',.22);--tint-soft:rgba(' + r + ',.22)}}' +
      'html:root[data-theme="dark"]{--primary-dark:' + light + ';--accent-dark:' + light + ';--accent-text:' + light + ';--accent-soft:rgba(' + r + ',.22);--tint-soft:rgba(' + r + ',.22)}';
    var el = document.getElementById('tools-theme-vars');
    if (!el) {
      el = document.createElement('style');
      el.id = 'tools-theme-vars';
      (document.head || document.documentElement).appendChild(el);
    }
    // 各ツールの style より後ろに置き直して、必ず勝つようにする
    if (document.head && el.parentNode !== document.head) document.head.appendChild(el);
    el.textContent = css;
    var root = document.documentElement;
    if (t.mode === 'light' || t.mode === 'dark') root.dataset.theme = t.mode;
    else delete root.dataset.theme;
  }
  function run() { apply(read()); }
  run();
  // head の残りの style より後ろに来るよう、読み込み後にもう一度かける
  document.addEventListener('DOMContentLoaded', run);
  window.addEventListener('storage', function (e) { if (e.key === KEY) run(); });
  window.ToolsTheme = {
    key: KEY,
    /** きろくカレンダーから呼ぶ：選んだ色・モードを全ツールに共有する */
    save: function (t) {
      try { localStorage.setItem(KEY, JSON.stringify({ accentColor: hex(t && t.accentColor), mode: (t && t.mode) || 'system' })); } catch (e) { /* noop */ }
    },
    apply: run,
  };
})();
