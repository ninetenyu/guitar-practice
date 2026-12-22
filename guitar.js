// 吉他分頁：和弦查詢、音階 tab 譜、麥克風調音
(function () {
  'use strict';

  // ---- 樂理資料 ----
  var OPEN = [40, 45, 50, 55, 59, 64];            // 第 6 弦到第 1 弦的空弦音（MIDI）
  var SHARP = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  var FLAT  = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
  var DEG   = ['1', '♭2', '2', '♭3', '3', '4', '♭5', '5', '♭6', '6', '♭7', '7'];
  var ROOTS = [
    { n: 'C', flat: true }, { n: 'C#' }, { n: 'D' }, { n: 'Eb', flat: true }, { n: 'E' }, { n: 'F', flat: true },
    { n: 'F#' }, { n: 'G' }, { n: 'Ab', flat: true }, { n: 'A' }, { n: 'Bb', flat: true }, { n: 'B' }
  ];

  // 和弦類型：iv 是組成音（半音數），f 是級數寫法
  var TYPES = [
    { id: 'maj',   label: '大三',  suf: '',      iv: [0, 4, 7],      f: '1 3 5' },
    { id: 'm',     label: 'm',     suf: 'm',     iv: [0, 3, 7],      f: '1 ♭3 5' },
    { id: '7',     label: '7',     suf: '7',     iv: [0, 4, 7, 10],  f: '1 3 5 ♭7' },
    { id: 'maj7',  label: 'maj7',  suf: 'maj7',  iv: [0, 4, 7, 11],  f: '1 3 5 7' },
    { id: 'm7',    label: 'm7',    suf: 'm7',    iv: [0, 3, 7, 10],  f: '1 ♭3 5 ♭7' },
    { id: 'sus2',  label: 'sus2',  suf: 'sus2',  iv: [0, 2, 7],      f: '1 2 5' },
    { id: 'sus4',  label: 'sus4',  suf: 'sus4',  iv: [0, 5, 7],      f: '1 4 5' },
    { id: 'dim',   label: 'dim',   suf: 'dim',   iv: [0, 3, 6],      f: '1 ♭3 ♭5' },
    { id: 'aug',   label: 'aug',   suf: 'aug',   iv: [0, 4, 8],      f: '1 3 ♯5' },
    { id: '6',     label: '6',     suf: '6',     iv: [0, 4, 7, 9],   f: '1 3 5 6' },
    { id: 'm6',    label: 'm6',    suf: 'm6',    iv: [0, 3, 7, 9],   f: '1 ♭3 5 6' },
    { id: '9',     label: '9',     suf: '9',     iv: [0, 4, 7, 10, 2], f: '1 3 5 ♭7 9' },
    { id: 'add9',  label: 'add9',  suf: 'add9',  iv: [0, 4, 7, 2],   f: '1 3 5 9' },
    { id: '5',     label: '5',     suf: '5',     iv: [0, 7],         f: '1 5' },
    { id: 'm7b5',  label: 'm7♭5',  suf: 'm7♭5',  iv: [0, 3, 6, 10],  f: '1 ♭3 ♭5 ♭7' },
    { id: 'dim7',  label: 'dim7',  suf: 'dim7',  iv: [0, 3, 6, 9],   f: '1 ♭3 ♭5 6' },
    { id: '7sus4', label: '7sus4', suf: '7sus4', iv: [0, 5, 7, 10],  f: '1 4 5 ♭7' }
  ];
  var TYPE = {}; TYPES.forEach(function (t) { TYPE[t.id] = t; });

  // 可移動指型：相對於根音所在格的位移，null 是不彈。base 是該指型空弦時的根音。
  var X = null;
  var SHAPES = [
    { base: 4, s: {                       // 根音在第 6 弦（E 指型）
      maj: [0, 2, 2, 1, 0, 0], m: [0, 2, 2, 0, 0, 0], '7': [0, 2, 0, 1, 0, 0], maj7: [0, 2, 1, 1, 0, 0],
      m7: [0, 2, 0, 0, 0, 0], sus4: [0, 2, 2, 2, 0, 0], dim: [0, 1, 2, 0, X, X], aug: [0, 3, 2, 1, 1, 0],
      '6': [0, 2, 2, 1, 2, 0], m6: [0, 2, 2, 0, 2, 0], '9': [0, 2, 0, 1, 0, 2], add9: [0, 2, 2, 1, 0, 2],
      '5': [0, 2, 2, X, X, X], m7b5: [0, 1, 0, 0, X, X], dim7: [0, X, -1, 0, -1, X], '7sus4': [0, 2, 0, 2, 0, 0] } },
    { base: 9, s: {                       // 根音在第 5 弦（A 指型）
      maj: [X, 0, 2, 2, 2, 0], m: [X, 0, 2, 2, 1, 0], '7': [X, 0, 2, 0, 2, 0], maj7: [X, 0, 2, 1, 2, 0],
      m7: [X, 0, 2, 0, 1, 0], sus2: [X, 0, 2, 2, 0, 0], sus4: [X, 0, 2, 2, 3, 0], dim: [X, 0, 1, 2, 1, X],
      aug: [X, 0, 3, 2, 2, 1], '6': [X, 0, 2, 2, 2, 2], m6: [X, 0, 2, 2, 1, 2], '9': [X, 0, -1, 0, 0, X],
      add9: [X, 0, 2, 4, 2, 0], '5': [X, 0, 2, 2, X, X], m7b5: [X, 0, 1, 0, 1, X], dim7: [X, 0, 1, -1, 1, X],
      '7sus4': [X, 0, 2, 0, 3, 0] } },
    { base: 2, s: {                       // 根音在第 4 弦（D 指型）
      maj: [X, X, 0, 2, 3, 2], m: [X, X, 0, 2, 3, 1], '7': [X, X, 0, 2, 1, 2], maj7: [X, X, 0, 2, 2, 2],
      m7: [X, X, 0, 2, 1, 1], sus2: [X, X, 0, 2, 3, 0], sus4: [X, X, 0, 2, 3, 3], dim: [X, X, 0, 1, 3, 1],
      aug: [X, X, 0, 3, 3, 2], '6': [X, X, 0, 2, 0, 2], m6: [X, X, 0, 2, 0, 1], '5': [X, X, 0, 2, 3, X],
      m7b5: [X, X, 0, 1, 1, 1], dim7: [X, X, 0, 1, 0, 1], '7sus4': [X, X, 0, 2, 1, 3] } }
  ];
  // 另外兩個指型（C 指型、G 指型），湊滿 CAGED 五個把位
  SHAPES.push(
    { base: 0, s: {                       // 根音在第 5 弦（C 指型）
      maj: [X, 3, 2, 0, 1, 0], m: [X, 3, 1, 0, 1, X], '7': [X, 3, 2, 3, 1, 0], maj7: [X, 3, 2, 0, 0, 0],
      m7: [X, 3, 1, 3, 1, X], '6': [X, 3, 2, 2, 1, 0], add9: [X, 3, 2, 0, 3, 0], sus4: [X, 3, 3, 0, 1, 1] } },
    { base: 7, s: {                       // 根音在第 6 弦（G 指型）
      maj: [3, 2, 0, 0, 0, 3], m: [3, 1, 0, 0, 3, 3], '7': [3, 2, 0, 0, 0, 1], maj7: [3, 2, 0, 0, 0, 2],
      m7: [3, 1, 3, 0, 3, X], '6': [3, 2, 0, 0, 0, 0], add9: [3, 2, 0, 2, 0, 3], sus4: [3, 3, 0, 0, 1, 3] } }
  );
  // 常用的開放和弦，排在最前面。-1 是不彈。
  var OPEN_CHORDS = {
    '0:maj': [[-1, 3, 2, 0, 1, 0]], '0:7': [[-1, 3, 2, 3, 1, 0]], '0:maj7': [[-1, 3, 2, 0, 0, 0]],
    '0:add9': [[-1, 3, 2, 0, 3, 0]], '0:6': [[-1, 3, 2, 2, 1, 0]], '0:sus2': [[-1, 3, 0, 0, 1, 3]],
    '0:sus4': [[-1, 3, 3, 0, 1, 1]],
    '7:maj': [[3, 2, 0, 0, 0, 3]], '7:7': [[3, 2, 0, 0, 0, 1]], '7:maj7': [[3, 2, 0, 0, 0, 2]],
    '7:6': [[3, 2, 0, 0, 0, 0]], '7:add9': [[3, 2, 0, 2, 0, 3]], '7:sus4': [[3, 3, 0, 0, 1, 3]],
    '5:maj': [[-1, -1, 3, 2, 1, 1]], '5:maj7': [[-1, -1, 3, 2, 1, 0]],
    '11:7': [[-1, 2, 1, 2, 0, 2]],
    '4:m7': [[0, 2, 2, 0, 3, 0]], '4:7': [[0, 2, 2, 1, 3, 0]]
  };

  function voicings(pc, typeId) {
    var list = (OPEN_CHORDS[pc + ':' + typeId] || []).map(function (v) { return v.slice(); });
    var shaped = [];
    SHAPES.forEach(function (sh) {
      var s = sh.s[typeId]; if (!s) return;
      var r = (pc - sh.base + 12) % 12, min = 0;
      s.forEach(function (o) { if (o !== null && o < min) min = o; });
      if (r + min < 0) r += 12;
      var v = s.map(function (o) { return o === null ? -1 : r + o; });
      if (Math.max.apply(null, v) <= 15) shaped.push(v);
    });
    shaped.sort(function (a, b) { return Math.max.apply(null, a) - Math.max.apply(null, b); });
    var seen = {};
    return list.concat(shaped).filter(function (v) {
      var k = v.join(','); if (seen[k]) return false; seen[k] = 1; return true;
    }).slice(0, 5);
  }

  var SCALES = [
    { id: 'minp',  label: '小調五聲', iv: [0, 3, 5, 7, 10] },
    { id: 'majp',  label: '大調五聲', iv: [0, 2, 4, 7, 9] },
    { id: 'major', label: '大調',     iv: [0, 2, 4, 5, 7, 9, 11] },
    { id: 'minor', label: '自然小調', iv: [0, 2, 3, 5, 7, 8, 10] },
    { id: 'blues', label: '藍調',     iv: [0, 3, 5, 6, 7, 10] },
    { id: 'harm',  label: '和聲小調', iv: [0, 2, 3, 5, 7, 8, 11] },
    { id: 'dor',   label: 'Dorian',   iv: [0, 2, 3, 5, 7, 9, 10] },
    { id: 'mixo',  label: 'Mixolydian', iv: [0, 2, 4, 5, 7, 9, 10] }
  ];
  var SCALE = {}; SCALES.forEach(function (s) { SCALE[s.id] = s; });

  // 一個把位裡由低到高的音階音。同一個音出現在兩條弦時，取格數小的那個。
  function positionNotes(pc, iv, pos) {
    var lo = pos, hi = pos === 0 ? 3 : pos + 4, best = {};
    for (var s = 0; s < 6; s++) {
      for (var f = lo; f <= hi; f++) {
        var m = OPEN[s] + f, d = ((m - pc) % 12 + 12) % 12;
        if (iv.indexOf(d) < 0) continue;
        if (!best[m] || f < best[m].fret) best[m] = { string: s, fret: f, midi: m, deg: d };
      }
    }
    return Object.keys(best).map(function (k) { return best[k]; }).sort(function (a, b) { return a.midi - b.midi; });
  }

  var TUNINGS = [
    { id: 'std',    label: '標準',     m: [40, 45, 50, 55, 59, 64] },
    { id: 'dropd',  label: 'Drop D',   m: [38, 45, 50, 55, 59, 64] },
    { id: 'half',   label: '降半音',   m: [39, 44, 49, 54, 58, 63] },
    { id: 'dadgad', label: 'DADGAD',   m: [38, 45, 50, 55, 57, 62] },
    { id: 'openg',  label: 'Open G',   m: [38, 43, 50, 55, 59, 62] },
    { id: 'opend',  label: 'Open D',   m: [38, 45, 50, 54, 57, 62] }
  ];
  var TUNING = {}; TUNINGS.forEach(function (t) { TUNING[t.id] = t; });

  // 把輸入的字解析成和弦，例如「F#m7」「bb」「CM7」
  var ALIAS = {
    '': 'maj', 'maj': 'maj', 'major': 'maj', 'm': 'm', 'min': 'm', 'minor': 'm', '-': 'm',
    '7': '7', 'dom7': '7', 'maj7': 'maj7', 'major7': 'maj7', '△7': 'maj7', '△': 'maj7',
    'm7': 'm7', 'min7': 'm7', '-7': 'm7', 'sus2': 'sus2', '2': 'sus2', 'sus4': 'sus4', 'sus': 'sus4', '4': 'sus4',
    'dim': 'dim', '°': 'dim', 'o': 'dim', 'aug': 'aug', '+': 'aug', '6': '6', 'm6': 'm6', 'min6': 'm6',
    '9': '9', 'add9': 'add9', 'add2': 'add9', '5': '5',
    'm7b5': 'm7b5', 'm7♭5': 'm7b5', 'm7-5': 'm7b5', 'min7b5': 'm7b5', 'ø': 'm7b5',
    'dim7': 'dim7', '°7': 'dim7', 'o7': 'dim7', '7sus4': '7sus4', '7sus': '7sus4'
  };
  function parseChord(str) {
    var m = /^\s*([A-Ga-g])\s*([#♯b♭]?)(.*)$/.exec(str || '');
    if (!m) return null;
    var letter = m[1].toUpperCase(), acc = m[2] === '♯' ? '#' : m[2] === '♭' ? 'b' : m[2];
    var pc = ({ C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 })[letter] + (acc === '#' ? 1 : acc === 'b' ? -1 : 0);
    var rest = m[3].replace(/[\s()]/g, '');
    if (rest.charAt(0) === 'M' && !/^maj/i.test(rest)) rest = 'maj' + rest.slice(1);
    rest = rest.toLowerCase();
    var name = letter + acc;
    if (!(rest in ALIAS)) return { pc: (pc + 12) % 12, name: name, type: null, rest: m[3].trim() };
    return { pc: (pc + 12) % 12, name: name, type: ALIAS[rest] };
  }

  // 從一段聲音波形找出基頻（Hz）。用正規化自相關（NSDF），取第一個夠高的峰，避免抓到高八度或低八度。
  function detectPitch(x, sr) {
    var N = x.length, i, lag, rms = 0;
    for (i = 0; i < N; i++) rms += x[i] * x[i];
    if (Math.sqrt(rms / N) < 0.008) return null;       // 太小聲
    var minLag = Math.floor(sr / 1200), maxLag = Math.min(Math.floor(sr / 60), N >> 1);
    var nsdf = new Float32Array(maxLag + 2);
    for (lag = minLag; lag <= maxLag + 1; lag++) {
      var acf = 0, m = 0;
      for (i = 0; i < N - lag; i++) { var a = x[i], b = x[i + lag]; acf += a * b; m += a * a + b * b; }
      nsdf[lag] = m > 0 ? 2 * acf / m : 0;
    }
    lag = minLag;
    while (lag <= maxLag && nsdf[lag] > 0) lag++;       // 跳過一開始和自己重疊的那段
    var peaks = [], best = 0;
    while (lag <= maxLag) {
      while (lag <= maxLag && nsdf[lag] <= 0) lag++;
      var pk = -1, pv = 0;
      while (lag <= maxLag && nsdf[lag] > 0) { if (nsdf[lag] > pv) { pv = nsdf[lag]; pk = lag; } lag++; }
      if (pk > 0) { peaks.push(pk); if (pv > best) best = pv; }
    }
    if (best < 0.6) return null;                         // 不像有音高的聲音
    for (i = 0; i < peaks.length; i++) {
      var k = peaks[i];
      if (nsdf[k] >= best * 0.9) {
        var y0 = nsdf[k - 1], y1 = nsdf[k], y2 = nsdf[k + 1], den = y0 - 2 * y1 + y2;
        return sr / (k + (den ? (y0 - y2) / (2 * den) : 0));
      }
    }
    return null;
  }

  // 在 Node 裡只匯出純函式，方便檢查資料
  if (typeof document === 'undefined') {
    module.exports = { OPEN: OPEN, TYPES: TYPES, voicings: voicings, positionNotes: positionNotes, parseChord: parseChord, SCALES: SCALES, detectPitch: detectPitch };
    return;
  }

  // ---- 狀態 ----
  var KEY = 'guitar.v1';
  var state = { cr: 0, cn: 'C', ct: 'maj', sr: 9, st: 'minp', lab: 'name', pos: 5, tun: 'std', a4: 440, tauto: true };
  function clamp(n, lo, hi) { return Math.min(hi, Math.max(lo, n)); }
  function normalize(s) {
    if (!s || typeof s !== 'object') return;
    if (s.cr >= 0 && s.cr < 12) state.cr = s.cr | 0;
    if (typeof s.cn === 'string' && /^[A-G][#b]?$/.test(s.cn)) state.cn = s.cn; else state.cn = ROOTS[state.cr].n;
    if (TYPE[s.ct]) state.ct = s.ct;
    if (s.sr >= 0 && s.sr < 12) state.sr = s.sr | 0;
    if (SCALE[s.st]) state.st = s.st;
    if (s.lab === 'name' || s.lab === 'deg') state.lab = s.lab;
    if (isFinite(s.pos)) state.pos = clamp(s.pos | 0, 0, 12);
    if (TUNING[s.tun]) state.tun = s.tun;
    if (typeof s.tauto === 'boolean') state.tauto = s.tauto;
    if (isFinite(s.a4)) state.a4 = clamp(s.a4 | 0, 430, 450);
  }
  function load() { try { normalize(JSON.parse(localStorage.getItem(KEY))); } catch (e) {} }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {} }

  var $ = function (id) { return document.getElementById(id); };
  function useFlats(pc, rootName, iv) {
    if (rootName.length > 1) return rootName.charAt(1) === 'b';
    if (ROOTS[pc].flat) return true;
    return iv.indexOf(3) >= 0 && (pc === 2 || pc === 7); // Dm、Gm 這類用降記號
  }
  function noteName(pc, flats) { return (flats ? FLAT : SHARP)[((pc % 12) + 12) % 12]; }
  function pretty(n) { return n.replace('#', '♯').replace(/([A-G])b/, '$1♭'); }

  // ---- 聲音：撥弦（Karplus-Strong）----
  var plucks = {}, out = null;
  function audio() {
    var ctx = window.Metro && window.Metro.audio();
    if (ctx && (!out || out.context !== ctx)) {
      out = ctx.createBiquadFilter();                   // 低通：壓掉太亮的高頻
      out.type = 'lowpass'; out.frequency.value = 2400; out.Q.value = 0.5;
      out.connect(ctx.destination);
    }
    return ctx;
  }
  function freq(midi) { return state.a4 * Math.pow(2, (midi - 69) / 12); }
  function pluckBuffer(ctx, f) {
    var key = f.toFixed(2);
    if (plucks[key]) return plucks[key];
    var sr = ctx.sampleRate, len = Math.floor(sr * 2.4), n = Math.max(2, Math.round(sr / f));
    var buf = ctx.createBuffer(1, len, sr), d = buf.getChannelData(0), prev = 0;
    for (var i = 0; i < n; i++) { var x = Math.random() * 2 - 1; prev = d[i] = (x + prev) / 2; }
    for (var pass = 0; pass < 3; pass++) {              // 多平滑幾次，起音不那麼尖
      for (i = 0; i < n; i++) d[i] = (d[i] + d[(i + 1) % n] + d[(i + n - 1) % n]) / 3;
    }
    var pk = 0; for (i = 0; i < n; i++) pk = Math.max(pk, Math.abs(d[i]));
    for (i = 0; i < n; i++) d[i] *= 0.9 / (pk || 1);
    for (i = n; i < len; i++) d[i] = (d[i - n] + d[i - n + 1]) * 0.5 * 0.9965;
    for (i = 0; i < 2000; i++) d[len - 1 - i] *= i / 2000;
    plucks[key] = buf;
    return buf;
  }
  function pluck(midi, when, gain) {
    var ctx = audio(); if (!ctx) return;
    var s = ctx.createBufferSource(), g = ctx.createGain();
    s.buffer = pluckBuffer(ctx, freq(midi));
    g.gain.value = gain || 0.8;
    s.connect(g); g.connect(out);
    s.start(ctx.currentTime + (when || 0));
  }
  function strum(v) {
    var k = 0;
    v.forEach(function (f, s) { if (f >= 0) pluck(OPEN[s] + f, 0.02 + (k++) * 0.04, 0.55); });
  }

  // ---- 選項鈕 ----
  function chips(box, items, isOn, onPick) {
    box.innerHTML = '';
    items.forEach(function (it) {
      var b = document.createElement('button');
      b.type = 'button'; b.textContent = it.label;
      b.setAttribute('aria-pressed', String(isOn(it)));
      b.addEventListener('click', function () { onPick(it); });
      box.appendChild(b);
    });
  }
  var ROOT_ITEMS = ROOTS.map(function (r, i) { return { label: pretty(r.n), pc: i, n: r.n }; });

  // ---- 和弦 ----
  var shown = [];
  // 橫向指法圖：左邊是琴頭，最下面是第 6 弦，和 tab 譜同一個方向
  function chordDiagram(v, pc, flats) {
    var fretted = v.filter(function (f) { return f > 0; });
    var maxF = fretted.length ? Math.max.apply(null, fretted) : 0;
    var minF = fretted.length ? Math.min.apply(null, fretted) : 1;
    var base = maxF <= 5 ? 1 : minF;
    var y = function (i) { return 96 - i * 16; }, left = 34, w = 20, s = '';
    for (var r = 0; r <= 5; r++) s += '<line y1="16" y2="96" x1="' + (left + r * w) + '" x2="' + (left + r * w) + '" style="stroke:var(--muted)" stroke-width="1"/>';
    for (var i = 0; i < 6; i++) s += '<line x1="' + left + '" x2="' + (left + 5 * w) + '" y1="' + y(i) + '" y2="' + y(i) + '" style="stroke:var(--muted)" stroke-width="' + (1 + (5 - i) * 0.2) + '"/>';
    if (base === 1) s += '<rect x="' + (left - 3.5) + '" y="15" width="4" height="82" style="fill:var(--ink)"/>';
    for (r = 0; r < 5; r++) {
      var n = base + r, mark = r === 0 && base > 1;
      s += '<text x="' + (left + r * w + w / 2) + '" y="113" text-anchor="middle" font-size="' + (mark ? 10 : 8.5) + '" font-weight="' + (mark ? 700 : 400) +
           '" style="fill:var(' + (mark ? '--ink' : '--muted') + ')">' + n + '</text>';
    }
    v.forEach(function (f, i) {
      var isRoot = f >= 0 && (OPEN[i] + f) % 12 === pc;
      if (f < 0) s += '<text x="22" y="' + (y(i) + 4) + '" text-anchor="middle" font-size="11" style="fill:var(--muted)">×</text>';
      else if (f === 0) s += '<circle cx="22" cy="' + y(i) + '" r="4" fill="none" stroke-width="1.5" style="stroke:var(' + (isRoot ? '--accent' : '--ink') + ')"/>';
      else s += '<circle cx="' + (left + (f - base) * w + w / 2) + '" cy="' + y(i) + '" r="6.4" style="fill:var(' + (isRoot ? '--accent' : '--ink') + ')"/>';
      if (f >= 0) s += '<text x="145" y="' + (y(i) + 3.2) + '" text-anchor="middle" font-size="8.5" style="fill:var(--muted)">' + pretty(noteName(OPEN[i] + f, flats)) + '</text>';
    });
    return '<svg viewBox="0 0 156 118" aria-hidden="true" font-family="system-ui, sans-serif">' + s + '</svg>';
  }
  function renderChord() {
    var t = TYPE[state.ct], flats = useFlats(state.cr, state.cn, t.iv);
    chips($('chordRoots'), ROOT_ITEMS, function (it) { return it.pc === state.cr; }, function (it) {
      state.cr = it.pc; state.cn = it.n; clearSearch(); renderChord(); save();
    });
    chips($('chordTypes'), TYPES, function (it) { return it.id === state.ct; }, function (it) {
      state.ct = it.id; clearSearch(); renderChord(); save();
    });
    $('chordName').textContent = pretty(state.cn) + t.suf;
    $('chordNotes').innerHTML = '組成音 <b>' + t.iv.map(function (d) { return pretty(noteName(state.cr + d, flats)); }).join(' ') +
                                '</b>　級數 <b>' + t.f + '</b>';
    shown = voicings(state.cr, state.ct);
    var box = $('diagrams'); box.innerHTML = '';
    shown.forEach(function (v) {
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'diagram';
      var txt = v.map(function (f) { return f < 0 ? 'x' : f > 9 ? '(' + f + ')' : f; }).join('');
      b.setAttribute('aria-label', '指法 ' + txt + '，點一下聽');
      b.innerHTML = chordDiagram(v, state.cr, flats) + '<span class="frets">' + txt + '</span>';
      b.addEventListener('click', function () { strum(v); });
      box.appendChild(b);
    });
  }
  function clearSearch() { $('chordSearch').value = ''; $('chordMsg').textContent = ''; }
  $('chordSearch').addEventListener('input', function () {
    var q = this.value, msg = $('chordMsg');
    if (!q.trim()) { msg.textContent = ''; return; }
    var c = parseChord(q);
    if (!c) { msg.textContent = '和弦要用 A 到 G 開頭，例如 Am7。'; return; }
    if (!c.type) { msg.textContent = '找不到「' + c.rest + '」這種類型，先顯示 ' + c.name + ' 開頭、目前選的類型。'; }
    else { msg.textContent = ''; state.ct = c.type; }
    state.cr = c.pc; state.cn = c.name;
    renderChord(); save();
  });
  $('chordPlay').addEventListener('click', function () { if (shown[0]) strum(shown[0]); });

  // ---- 音階 ----
  var run = [];
  function labelOf(note, pc, flats) {
    return state.lab === 'deg' ? DEG[note.deg] : pretty(noteName(note.midi, flats));
  }
  function renderScale() {
    var sc = SCALE[state.st], pc = state.sr, rootName = ROOTS[pc].n, flats = useFlats(pc, rootName, sc.iv);
    chips($('scaleRoots'), ROOT_ITEMS, function (it) { return it.pc === state.sr; }, function (it) {
      state.sr = it.pc; state.pos = (it.pc - 4 + 12) % 12; // 把位跟著移到第 6 弦的根音
      renderScale(); save();
    });
    chips($('scaleTypes'), SCALES, function (it) { return it.id === state.st; }, function (it) { state.st = it.id; renderScale(); save(); });
    chips($('scaleLabels'), [{ id: 'name', label: '音名' }, { id: 'deg', label: '級數' }],
      function (it) { return it.id === state.lab; }, function (it) { state.lab = it.id; renderScale(); save(); });
    $('scaleTitle').innerHTML = '<span>' + pretty(rootName) + '</span> ' + sc.label + '：<span>' +
      sc.iv.map(function (d) { return pretty(noteName(pc + d, flats)); }).join(' ') + '</span>';
    $('posOut').textContent = state.pos;

    // Tab 譜：最上面是第 1 弦
    run = positionNotes(pc, sc.iv, state.pos);
    var colW = 30, left = 30, W = left + run.length * colW + 12, s = '';
    var y = function (string) { return 44 + (5 - string) * 17; };
    var letters = ['E', 'A', 'D', 'G', 'B', 'e'];
    for (var st = 0; st < 6; st++) {
      s += '<line x1="' + (left - 6) + '" x2="' + (W - 6) + '" y1="' + y(st) + '" y2="' + y(st) + '" style="stroke:var(--line)" stroke-width="1.2"/>';
      s += '<text x="10" y="' + (y(st) + 4) + '" text-anchor="middle" font-size="11" style="fill:var(--muted)">' + letters[st] + '</text>';
    }
    s += '<line x1="' + (left - 6) + '" x2="' + (left - 6) + '" y1="' + y(5) + '" y2="' + y(0) + '" style="stroke:var(--muted)" stroke-width="2"/>';
    s += '<line x1="' + (W - 6) + '" x2="' + (W - 6) + '" y1="' + y(5) + '" y2="' + y(0) + '" style="stroke:var(--muted)" stroke-width="2"/>';
    run.forEach(function (n, k) {
      var cx = left + k * colW + colW / 2, cy = y(n.string), root = n.deg === 0;
      s += '<text x="' + cx + '" y="24" text-anchor="middle" font-size="12" font-weight="' + (root ? 700 : 500) +
           '" style="fill:var(' + (root ? '--accent' : '--ink') + ')">' + labelOf(n, pc, flats) + '</text>';
      s += '<rect x="' + (cx - 10) + '" y="' + (cy - 9) + '" width="20" height="18" rx="4" style="fill:var(--surface)"/>';
      s += '<text x="' + cx + '" y="' + (cy + 5) + '" text-anchor="middle" font-size="14" font-weight="700" style="fill:var(' +
           (root ? '--accent' : '--ink') + ')">' + n.fret + '</text>';
    });
    $('tabBox').innerHTML = run.length
      ? '<svg width="' + W + '" height="142" viewBox="0 0 ' + W + ' 142" role="img" aria-label="音階 tab 譜" font-family="Red Hat Mono, ui-monospace, monospace">' + s + '</svg>'
      : '<p class="note">這個把位沒有音階音，換一個把位。</p>';

    // 整個指板
    var nut = 56, fw = 40, last = 15, BW = nut + last * fw + 14, b = '';
    var by = function (string) { return 22 + (5 - string) * 24; };
    var lo = state.pos, hi = state.pos === 0 ? 3 : state.pos + 4;
    b += '<rect x="' + (lo === 0 ? nut - 30 : nut + (lo - 1) * fw) + '" y="8" width="' + (lo === 0 ? 30 + hi * fw : (hi - lo + 1) * fw) +
         '" height="148" rx="8" style="fill:var(--accent)" opacity=".12"/>';
    for (var f = 0; f <= last; f++) {
      b += '<line x1="' + (nut + f * fw) + '" x2="' + (nut + f * fw) + '" y1="' + by(5) + '" y2="' + by(0) + '" style="stroke:var(--muted)" stroke-width="' + (f === 0 ? 4 : 1) + '"/>';
      if (f > 0) {
        var mark = [3, 5, 7, 9, 12, 15].indexOf(f) >= 0;
        b += '<text x="' + (nut + (f - 0.5) * fw) + '" y="174" text-anchor="middle" font-size="' + (mark ? 12 : 10) + '" font-weight="' + (mark ? 700 : 400) +
             '" style="fill:var(' + (mark ? '--ink' : '--muted') + ')">' + f + '</text>';
      }
    }
    for (st = 0; st < 6; st++) {
      b += '<line x1="' + nut + '" x2="' + (BW - 14) + '" y1="' + by(st) + '" y2="' + by(st) + '" style="stroke:var(--line)" stroke-width="' + (1 + (5 - st) * 0.3) + '"/>';
      b += '<text x="8" y="' + (by(st) + 4) + '" text-anchor="middle" font-size="11" style="fill:var(--muted)">' + letters[st] + '</text>';
      for (f = 0; f <= last; f++) {
        var m = OPEN[st] + f, d = ((m - pc) % 12 + 12) % 12;
        if (sc.iv.indexOf(d) < 0) continue;
        var cx = f === 0 ? nut - 18 : nut + (f - 0.5) * fw, root = d === 0;
        b += '<circle cx="' + cx + '" cy="' + by(st) + '" r="10.5" style="fill:var(' + (root ? '--accent' : '--surface') + ');stroke:var(' + (root ? '--accent' : '--ink') + ')" stroke-width="1.3"/>';
        b += '<text x="' + cx + '" y="' + (by(st) + 3.8) + '" text-anchor="middle" font-size="10" font-weight="700" style="fill:var(' + (root ? '--accent-ink' : '--ink') + ')">' +
             labelOf({ midi: m, deg: d }, pc, flats) + '</text>';
      }
    }
    $('boardBox').innerHTML = '<svg width="' + BW + '" height="180" viewBox="0 0 ' + BW + ' 180" role="img" aria-label="整個指板上的音階音" font-family="system-ui, sans-serif">' + b + '</svg>';
  }
  $('posDown').addEventListener('click', function () { state.pos = clamp(state.pos - 1, 0, 12); renderScale(); save(); });
  $('posUp').addEventListener('click', function () { state.pos = clamp(state.pos + 1, 0, 12); renderScale(); save(); });
  $('tabPlay').addEventListener('click', function () { run.forEach(function (n, k) { pluck(n.midi, 0.03 + k * 0.32, 0.7); }); });

  // ---- 調音：用麥克風聽，顯示離目標音多遠 ----
  var PAGES_URL = 'https://ninetenyu.github.io/guitar-practice/#tuner';
  var mic = null, micTimer = null, recent = [], lastHeard = 0;
  var manual = 0;            // 關掉自動時要調的那條弦（0 是第 6 弦）
  var done = [], okSince = 0, okString = -1; // 哪幾條弦已經調準
  // 圓點不直接跳到新位置，而是每一格畫面往目標靠近一點，看得出它正在接近
  var dotTarget = 0, dotCur = 0, dotRaf = 0, dotT = 0;
  function dotStep(ts) {
    var dt = Math.min(100, Math.max(0, ts - dotT)); dotT = ts;
    dotCur += (dotTarget - dotCur) * (1 - Math.exp(-dt / 260));
    $('micDot').style.left = (50 + dotCur) + '%';
    dotRaf = Math.abs(dotTarget - dotCur) > 0.05 ? requestAnimationFrame(dotStep) : 0;
  }
  function setMeter(cents, idle) {
    dotTarget = clamp(cents, -50, 50);
    if (!dotRaf) { dotT = performance.now(); dotRaf = requestAnimationFrame(dotStep); }
    $('meter').classList.toggle('idle', !!idle);
    var ok = !idle && Math.abs(cents) <= 5;
    $('meter').classList.toggle('ok', ok);
    $('tunerCard').classList.toggle('ok', ok);
  }
  // 調準時的提示音：兩個往上的高音。音高在偵測範圍以外，麥克風聽到也不會被當成弦音
  var lastChime = 0, chimed = false;
  function chime() {
    var ctx = audio(), now = performance.now();
    if (!ctx || now - lastChime < 2500) return;
    lastChime = now;
    [[1318.5, 0], [1760, 0.13]].forEach(function (n) {
      var o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + 0.02 + n[1];
      o.type = 'sine'; o.frequency.value = n[0];
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.3, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.45);
      o.connect(g); g.connect(ctx.destination);
      o.start(t); o.stop(t + 0.5);
    });
  }
  // 把目前在調的弦和已經調準的弦畫出來
  function paintStrings(active) {
    Array.prototype.forEach.call($('strings').children, function (b, i) {
      b.classList.toggle('on', i === active);
      b.classList.toggle('done', !!done[i]);
      b.setAttribute('aria-pressed', String(i === active));
      var line = document.getElementById('hs' + i);
      if (line) line.setAttribute('class', i === active ? 'on' : done[i] ? 'done' : '');
    });
  }
  function showIdle(text) {
    $('micNote').textContent = '–';
    $('micSub').textContent = text;
    $('micCents').textContent = '0 cent';
    setMeter(0, true);
    okSince = 0;
    paintStrings(state.tauto ? -1 : manual);
  }
  function showPitch(f) {
    var mf = 69 + 12 * Math.log(f / state.a4) / Math.LN2, tun = TUNING[state.tun].m;
    var si = -1, sd = 99;
    tun.forEach(function (m, i) { var d = Math.abs(mf - m); if (d < sd) { sd = d; si = i; } });
    // 自動：目標是離得最近的那條弦，差超過兩個半音半就改顯示最近的音。手動：固定調你點的那條弦。
    var onString = !state.tauto || sd <= 2.5;
    if (!state.tauto) si = manual;
    var target = onString ? tun[si] : Math.round(mf);
    var cents = Math.round((mf - target) * 100), ok = Math.abs(cents) <= 5;
    $('micNote').textContent = pretty(SHARP[((target % 12) + 12) % 12]) + (Math.floor(target / 12) - 1);
    var tip = ok ? '準了' : cents < 0 ? '太低，轉緊一點' : '太高，放鬆一點';
    $('micSub').textContent = (onString ? '第 ' + (6 - si) + ' 弦　' : '') + tip;
    $('micCents').textContent = (cents > 0 ? '+' : '') + cents + ' cent';
    setMeter(cents, false);
    // 連續準了超過半秒，這條弦就打勾
    var now = performance.now();
    if (ok && onString) {
      if (okString !== si || !okSince) { okString = si; okSince = now; chimed = false; }
      else if (now - okSince > 500) { done[si] = true; if (!chimed) { chimed = true; chime(); } }
    } else okSince = 0;
    paintStrings(onString ? si : -1);
  }
  function listen() {
    if (!mic) return;
    mic.analyser.getFloatTimeDomainData(mic.buf);
    var f = detectPitch(mic.buf, mic.ctx.sampleRate), now = performance.now();
    if (f && f > 55 && f < 1200) {
      recent.push(f); if (recent.length > 3) recent.shift();
      var sorted = recent.slice().sort(function (a, b) { return a - b; });
      showPitch(sorted[sorted.length >> 1]);            // 取中位數，避免指針亂跳
      lastHeard = now;
    } else if (now - lastHeard > 1500) {
      recent = [];
      showIdle(state.tauto ? '彈任一條弦開始調音' : '彈第 ' + (6 - manual) + ' 弦');
    }
  }
  function stopMic() {
    clearInterval(micTimer); micTimer = null;
    if (mic) {
      try { mic.stream.getTracks().forEach(function (t) { t.stop(); }); } catch (e) {}
      try { mic.source.disconnect(); } catch (e) {}
      mic = null;
    }
    recent = [];
    var btn = $('micBtn');
    btn.textContent = '開啟麥克風'; btn.setAttribute('aria-pressed', 'false');
    showIdle('還沒開始聽');
  }
  function micError(err) {
    var msg = $('micMsg'), name = err && err.name;
    var onPages = /github\.io$|^localhost$|^127\.0\.0\.1$/.test(location.hostname);
    if (!onPages) {
      msg.innerHTML = '這個網址不能使用麥克風。請改開 GitHub Pages 版：<a href="' + PAGES_URL + '">' + PAGES_URL.replace('https://', '') + '</a>';
    } else if (name === 'NotFoundError') {
      msg.textContent = '找不到麥克風。請確認裝置有麥克風後再試一次。';
    } else {
      msg.textContent = '麥克風沒有開啟。請在瀏覽器的網站設定裡允許這個網站使用麥克風，再按一次。';
    }
  }
  function startMic() {
    var ctx = audio();
    $('micMsg').textContent = '';
    if (!ctx || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { micError(null); return; }
    navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } })
      .then(function (stream) {
        var source = ctx.createMediaStreamSource(stream), analyser = ctx.createAnalyser();
        analyser.fftSize = 4096;
        source.connect(analyser);                       // 只分析，不接到喇叭
        mic = { ctx: ctx, stream: stream, source: source, analyser: analyser, buf: new Float32Array(analyser.fftSize) };
        var btn = $('micBtn');
        btn.textContent = '關閉麥克風'; btn.setAttribute('aria-pressed', 'true');
        lastHeard = 0; done = []; showIdle(state.tauto ? '彈任一條弦開始調音' : '彈第 ' + (6 - manual) + ' 弦');
        micTimer = setInterval(listen, 90);
      }, micError);
  }
  $('micBtn').addEventListener('click', function () { if (mic) stopMic(); else startMic(); });

  // 琴頭示意圖：左邊由上到下是第 4、5、6 弦，右邊是第 3、2、1 弦，和真的琴頭一樣
  var PEG_Y = [205, 150, 95, 95, 150, 205];            // 每條弦的弦鈕高度（第 6 弦到第 1 弦）
  function drawHead() {
    var s = '<path class="wood" d="M42 44 Q100 6 158 44 L164 232 Q150 252 131 262 L131 300 L69 300 L69 262 Q50 252 36 232 Z"/>';
    s += '<rect class="nut" x="69" y="264" width="62" height="6" rx="2"/>';
    for (var i = 0; i < 6; i++) {
      var left = i < 3, px = left ? 70 : 130, py = PEG_Y[i], nx = 78 + i * 8.8;
      s += '<rect class="key" x="' + (left ? 8 : 166) + '" y="' + (py - 13) + '" width="26" height="26" rx="9"/>';
      s += '<line class="shaft" x1="' + (left ? 34 : 166) + '" x2="' + px + '" y1="' + py + '" y2="' + py + '"/>';
      s += '<g id="hs' + i + '"><path class="str" d="M' + px + ' ' + py + ' L' + nx + ' 266 L' + nx + ' 300"/>';
      s += '<circle class="post" cx="' + px + '" cy="' + py + '" r="7"/></g>';
    }
    $('headSvg').innerHTML = s;
  }
  function renderTuner() {
    var tun = TUNING[state.tun];
    chips($('tunings'), TUNINGS, function (it) { return it.id === state.tun; }, function (it) { state.tun = it.id; done = []; renderTuner(); save(); });
    $('a4Out').textContent = state.a4;
    $('autoBtn').setAttribute('aria-checked', String(state.tauto));
    drawHead();
    var box = $('strings'); box.innerHTML = '';
    tun.m.forEach(function (m, i) {
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'sbtn ' + (i < 3 ? 'l' : 'r');
      b.style.top = (PEG_Y[i] / 300 * 100) + '%';
      b.textContent = pretty(SHARP[m % 12]);
      b.title = '第 ' + (6 - i) + ' 弦';
      b.setAttribute('aria-label', '第 ' + (6 - i) + ' 弦 ' + pretty(SHARP[m % 12]) + (Math.floor(m / 12) - 1) + '，點一下只調這條弦');
      b.addEventListener('click', function () {      // 點弦：改成手動，只調這條
        manual = i; state.tauto = false; recent = [];
        $('autoBtn').setAttribute('aria-checked', 'false');
        showIdle(mic ? '彈第 ' + (6 - i) + ' 弦' : '第 ' + (6 - i) + ' 弦，先開啟麥克風');
        save();
      });
      box.appendChild(b);
    });
    paintStrings(state.tauto ? -1 : manual);
  }
  $('autoBtn').addEventListener('click', function () {
    state.tauto = !state.tauto; recent = [];
    this.setAttribute('aria-checked', String(state.tauto));
    showIdle(!mic ? '還沒開始聽' : state.tauto ? '彈任一條弦開始調音' : '彈第 ' + (6 - manual) + ' 弦');
    save();
  });
  function stepA4(d) { state.a4 = clamp(state.a4 + d, 430, 450); plucks = {}; done = []; renderTuner(); save(); }
  $('a4Down').addEventListener('click', function () { stepA4(-1); });
  $('a4Up').addEventListener('click', function () { stepA4(1); });

  window.Guitar = {
    state: state,
    boot: function (d) { load(); if (d) normalize(d); renderChord(); renderScale(); renderTuner(); showIdle('還沒開始聽'); },
    leave: function (view) { if (view !== 'tuner' && mic) stopMic(); } // 離開調音分頁就關掉麥克風
  };
})();
