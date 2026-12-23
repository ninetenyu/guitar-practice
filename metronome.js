// 節拍器：轉盤調速、每格音量、反拍 N、音色、練習時間
(function () {
  'use strict';

  var MIN = 30, MAX = 260, KEY = 'metronome.v1';
  var TERMS = [[40, 'Grave'], [60, 'Largo'], [66, 'Larghetto'], [76, 'Adagio'], [108, 'Andante'],
               [120, 'Moderato'], [156, 'Allegro'], [176, 'Vivace'], [200, 'Presto'], [Infinity, 'Prestissimo']];
  var NOTES = [2, 4, 8, 16];
  var SOUNDS = [['beep', '電子音'], ['wood', '木魚'], ['drum', '鼓組'], ['voice', '人聲']];
  var NSOUNDS = [['auto', '跟隨音色'], ['hat', '鈸'], ['and', '合成人聲']];
  // 每拍節奏：一拍切成幾格，1 發聲、0 休止
  var PATTERNS = [
    { id: 'q',   slots: [1],          name: '只打正拍' },
    { id: 'e',   slots: [1, 1],       name: '8 分音符' },
    { id: 'off', slots: [0, 1],       name: '只打反拍' },
    { id: 't',   slots: [1, 1, 1],    name: '三連音' },
    { id: 'sw',  slots: [1, 0, 1],    name: '搖擺（三連音的第 1、3 個）' },
    { id: 's',   slots: [1, 1, 1, 1], name: '16 分音符' }
  ];
  var PAT = {}; PATTERNS.forEach(function (p) { PAT[p.id] = p; });
  var SENS = { low: 0.05, mid: 0.025, high: 0.012 };   // 節拍練習：聲音要多大才算彈了一下

  // ---- 狀態 ----
  // levels：每一拍正拍的音量，3 重音、2 一般、1 輕音、0 靜音。
  // nlevels：每一拍反拍 N 的音量。每拍節奏切成兩格（8 分、只打反拍）時，畫面會多出 N 那一格：1 N 2 N。
  var state = { v: 5, bpm: 100, beats: 4, note: 4, sub: 'q', sound: 'beep', nsound: 'auto', showN: true,
                vol: 80, levels: [3, 2, 2, 2], nlevels: [2, 2, 2, 2],
                // 節拍練習：容許誤差（毫秒）、要連續幾次、以小節或拍計算、延遲校正（毫秒）、靈敏度、只看亮光
                ptol: 60, pneed: 3, punit: 'bar', pcomp: 0, psens: 'mid', pmute: false };

  function clamp(n, lo, hi) { return Math.min(hi, Math.max(lo, n)); }
  function has(list, id) { return list.some(function (x) { return x[0] === id; }); }
  // 反拍 N 的格子：節奏切成兩格，而且「顯示反拍 N」開著
  function twoSlot() { return state.showN && PAT[state.sub].slots.length === 2; }

  function normalize(s) {
    if (!s || typeof s !== 'object') return;
    var v = s.v || 1;
    if (isFinite(s.bpm)) state.bpm = clamp(Math.round(s.bpm), MIN, MAX);
    if (isFinite(s.beats)) state.beats = clamp(Math.round(s.beats), 1, 12);
    if (NOTES.indexOf(s.note) >= 0) state.note = s.note;
    if (PAT[s.sub]) state.sub = s.sub;
    else if (typeof s.sub === 'number') state.sub = ({ 1: 'q', 2: 'e', 3: 't', 4: 's' })[s.sub] || 'q'; // 第 1 版
    if (has(SOUNDS, s.sound)) state.sound = s.sound;
    if (v >= 5 && has(NSOUNDS, s.nsound)) state.nsound = s.nsound;
    if (typeof s.showN === 'boolean') state.showN = s.showN;
    if (isFinite(s.vol)) state.vol = clamp(Math.round(s.vol), 0, 100);
    if (isFinite(s.ptol)) state.ptol = clamp(Math.round(s.ptol), 30, 120);
    if (isFinite(s.pneed)) state.pneed = clamp(Math.round(s.pneed), 1, 20);
    if (s.punit === 'bar' || s.punit === 'beat') state.punit = s.punit;
    if (isFinite(s.pcomp)) state.pcomp = clamp(Math.round(s.pcomp), -300, 300);
    if (SENS[s.psens]) state.psens = s.psens;
    if (typeof s.pmute === 'boolean') state.pmute = s.pmute;
    var fix = function (l) {
      l = l | 0;
      if (v === 1) l = l === 2 ? 3 : l === 1 ? 2 : 0; // 第 1 版只有三級
      return clamp(l, 0, 3);
    };
    var raw = Array.isArray(s.levels) ? s.levels.map(fix) : null;
    // 第 3、4 版用開關把 N 和正拍交錯存在 levels 裡：拆回兩個陣列，並改用 8 分節奏
    if (raw && (v === 3 || v === 4) && s.off && (v === 3 || s.dbl)) {
      if (v === 4) state.beats = clamp(Math.round(state.beats / 2), 1, 12);
      state.levels = raw.filter(function (l, i) { return i % 2 === 0; });
      state.nlevels = raw.filter(function (l, i) { return i % 2 === 1; });
      state.sub = 'e';
    } else if (raw) {
      state.levels = raw;
    }
    if (Array.isArray(s.nlevels)) state.nlevels = s.nlevels.map(function (l) { return clamp(l | 0, 0, 3); });
    fitLevels();
  }
  function fitLevels() {
    var l = state.levels.slice(0, state.beats), n = state.nlevels.slice(0, state.beats);
    while (l.length < state.beats) l.push(l.length === 0 ? 3 : 2);
    while (n.length < state.beats) n.push(2);
    state.levels = l; state.nlevels = n;
  }
  function load() { try { normalize(JSON.parse(localStorage.getItem(KEY))); } catch (e) {} }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {} }

  // ---- 元件 ----
  var $ = function (id) { return document.getElementById(id); };
  var dial = $('dial'), ring = $('ring'), bpmText = $('bpmText'), term = $('term'), sig = $('sig'),
      beatsBox = $('beats'), beatsOut = $('beatsOut'), noteOut = $('noteOut'), patterns = $('patterns'),
      nRow = $('nRow'), showNBtn = $('showN'), vol = $('vol'), playBtn = $('play'), playIcon = $('playIcon'),
      timerBox = $('timer'), timeText = $('timeText'), timeLabel = $('timeLabel'),
      display = $('display'), downbeat = $('downbeat');
  var DEG_PER_BPM = 6; // 轉盤每轉 6 度是 1 BPM，一圈 60 BPM

  function drawRing() {
    var out = '';
    for (var i = 0; i < 60; i++) {
      var a = i * 6 * Math.PI / 180, big = i % 5 === 0;
      var r1 = 47.5, r2 = big ? 43 : 45.2;
      out += '<line x1="' + (50 + Math.sin(a) * r1).toFixed(2) + '" y1="' + (50 - Math.cos(a) * r1).toFixed(2) +
             '" x2="' + (50 + Math.sin(a) * r2).toFixed(2) + '" y2="' + (50 - Math.cos(a) * r2).toFixed(2) +
             '" stroke-width="' + (big ? 0.9 : 0.5) + '" stroke-linecap="round" opacity="' + (big ? 0.8 : 0.45) + '"/>';
    }
    out += '<circle cx="50" cy="8.5" r="3.4"/>';
    ring.innerHTML = out;
  }

  // 用音符畫出節奏型的小圖示
  function patternIcon(slots) {
    var n = slots.length, W = 44, top = 10, headY = 25, s = '';
    var gap = n === 1 ? 0 : Math.min(11, 30 / (n - 1));
    var x0 = W / 2 - gap * (n - 1) / 2 - 1.5;
    var stems = [];
    slots.forEach(function (on, i) {
      var x = x0 + gap * i;
      if (on) {
        s += '<ellipse cx="' + x + '" cy="' + headY + '" rx="3.6" ry="2.7" transform="rotate(-20 ' + x + ' ' + headY + ')" fill="currentColor"/>';
        s += '<line x1="' + (x + 3.1) + '" y1="' + headY + '" x2="' + (x + 3.1) + '" y2="' + top + '" stroke="currentColor" stroke-width="1.4"/>';
        stems.push(x + 3.1);
      } else { // 8 分休止符
        s += '<circle cx="' + (x - 0.5) + '" cy="16" r="1.9" fill="currentColor"/>';
        s += '<path d="M' + (x - 0.5) + ' 17.5 Q' + (x + 2.5) + ' 17.5 ' + (x + 4) + ' 14.5 L' + (x + 1) + ' 26" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/>';
      }
    });
    if (n > 1) {
      if (stems.length > 1) {
        var a = stems[0] - 0.7, b = stems[stems.length - 1] + 0.7;
        s += '<rect x="' + a + '" y="' + top + '" width="' + (b - a) + '" height="3" fill="currentColor"/>';
        if (n === 4) s += '<rect x="' + a + '" y="' + (top + 4.5) + '" width="' + (b - a) + '" height="3" fill="currentColor"/>';
      } else if (stems.length === 1) { // 單獨一個 8 分音符：畫符尾
        var x = stems[0];
        s += '<path d="M' + x + ' ' + top + ' q1 5 5.5 7.5 q-1.5 -4.5 -5.5 -4.5 z" fill="currentColor" stroke="currentColor" stroke-width=".8"/>';
      }
    }
    if (n === 3) s += '<text x="' + (W / 2) + '" y="7" text-anchor="middle" font-size="8" font-weight="700" fill="currentColor" font-family="sans-serif">3</text>';
    return '<svg viewBox="0 0 ' + W + ' 30" aria-hidden="true">' + s + '</svg>';
  }

  function renderBpm() {
    bpmText.textContent = state.bpm;
    dial.setAttribute('aria-valuenow', state.bpm);
    ring.style.transform = 'rotate(' + (state.bpm * DEG_PER_BPM) + 'deg)';
    for (var i = 0; i < TERMS.length; i++) if (state.bpm < TERMS[i][0]) { term.textContent = TERMS[i][1]; break; }
  }
  function levelName(l) { return ['靜音', '輕音', '一般', '重音'][l]; }
  function describe(b) {
    var i = +b.dataset.i, n = b.dataset.k === 'n';
    b.setAttribute('aria-label', '第 ' + (i + 1) + ' 拍' + (n ? '的反拍 N' : '') + '：' + levelName((n ? state.nlevels : state.levels)[i]));
  }
  function addCell(kind, i) {
    var l = (kind === 'n' ? state.nlevels : state.levels)[i];
    var b = document.createElement('button');
    b.type = 'button'; b.className = 'beat' + (kind === 'n' ? ' n' : '');
    b.dataset.level = l; b.dataset.i = i; b.dataset.k = kind;
    b.style.setProperty('--lv', l);
    b.innerHTML = '<span class="bar"><span class="fill"></span></span><span class="num">' + (kind === 'n' ? 'N' : i + 1) + '</span>';
    describe(b);
    beatsBox.appendChild(b);
  }
  function renderBeats() {
    var two = twoSlot(), cells = state.beats * (two ? 2 : 1);
    beatsOut.textContent = state.beats;
    noteOut.textContent = state.note;
    sig.textContent = state.beats + '/' + state.note;
    beatsBox.style.gridTemplateColumns = 'repeat(' + (cells <= 8 ? cells : Math.ceil(cells / 2)) + ', minmax(0, 46px))';
    beatsBox.innerHTML = '';
    for (var i = 0; i < state.beats; i++) { addCell('b', i); if (two) addCell('n', i); }
    nRow.hidden = !two;
    showNBtn.setAttribute('aria-checked', String(state.showN));
  }
  function chips(box, list, key, after) {
    if (!box.children.length) {
      list.forEach(function (x) {
        var b = document.createElement('button');
        b.type = 'button'; b.dataset.id = x[0]; b.textContent = x[1];
        box.appendChild(b);
      });
      box.addEventListener('click', function (e) {
        var b = e.target.closest('button'); if (!b) return;
        state[key] = b.dataset.id; chips(box, list, key); save();
        if (after) after();
      });
    }
    Array.prototype.forEach.call(box.children, function (b) {
      b.setAttribute('aria-pressed', String(b.dataset.id === state[key]));
    });
  }
  function renderPatterns() {
    if (!patterns.children.length) {
      PATTERNS.forEach(function (p) {
        var b = document.createElement('button');
        b.type = 'button'; b.dataset.sub = p.id;
        b.setAttribute('aria-label', p.name); b.title = p.name;
        b.innerHTML = patternIcon(p.slots);
        patterns.appendChild(b);
      });
    }
    Array.prototype.forEach.call(patterns.children, function (b) {
      b.setAttribute('aria-pressed', String(b.dataset.sub === state.sub));
    });
  }
  function renderAll() {
    renderBpm(); renderBeats(); renderPatterns();
    chips($('sounds'), SOUNDS, 'sound', preview);
    chips($('nSounds'), NSOUNDS, 'nsound', previewN);
    vol.value = state.vol;
    renderTime();
  }

  function setBpm(n, keep) {
    state.bpm = clamp(Math.round(n), MIN, MAX);
    renderBpm();
    if (!keep) save();
  }

  // ---- 聲音：Web Audio 預先排程，節拍不受畫面卡頓影響 ----
  var ctx = null, master = null, timer = null, playing = false;
  var nextTime = 0, cellIdx = 0, subIdx = 0, cellCount = 0, barNo = 0;
  var queue = [];           // 已排程、待顯示的格 {t, i}
  var wakeLock = null, noiseBuf = null, voiceBufs = {};
  var startedAt = 0, lastElapsed = 0, lastShown = -1;

  function ensureCtx() {
    if (!ctx) {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      master = ctx.createGain();
      // 整體放大後接一個限幅器，大聲但不破音
      var lim = ctx.createDynamicsCompressor();
      lim.threshold.value = -8; lim.knee.value = 6; lim.ratio.value = 14;
      lim.attack.value = 0.002; lim.release.value = 0.08;
      master.connect(lim); lim.connect(ctx.destination);
      applyVol();
      // 白噪音（鈸、小鼓用）
      noiseBuf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.3), ctx.sampleRate);
      var d = noiseBuf.getChannelData(0);
      for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      // 人聲音檔：voice.js 裡的 16 位元 PCM
      var V = window.VOICE;
      if (V && V.samples) {
        Object.keys(V.samples).forEach(function (k) {
          try {
            var bin = atob(V.samples[k]), n = bin.length >> 1;
            var buf = ctx.createBuffer(1, n, V.rate), ch = buf.getChannelData(0);
            for (var j = 0; j < n; j++) {
              var x = bin.charCodeAt(j * 2) | (bin.charCodeAt(j * 2 + 1) << 8);
              ch[j] = (x >= 32768 ? x - 65536 : x) / 32768;
            }
            voiceBufs[k] = buf;
          } catch (e) {}
        });
      }
    }
    if (ctx.state !== 'running') { try { ctx.resume(); } catch (e) {} }
    return true;
  }
  function applyVol() { if (master) master.gain.value = (pr.on && state.pmute) ? 0 : Math.pow(state.vol / 100, 2) * 2.6; }

  function tone(t, type, freq, gain, dur, freqEnd) {
    var o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (freqEnd) o.frequency.exponentialRampToValueAtTime(freqEnd, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.002);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(master);
    o.start(t); o.stop(t + dur + 0.02);
  }
  function noise(t, gain, dur, type, freq) {
    var s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noiseBuf;
    f.type = type; f.frequency.value = freq;
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(master);
    s.start(t); s.stop(t + dur + 0.02);
  }
  function voice(t, name, gain) {
    var buf = voiceBufs[name];
    if (!buf) return false;
    var s = ctx.createBufferSource(), g = ctx.createGain();
    s.buffer = buf; g.gain.value = gain * VOICE_GAIN;
    s.connect(g); g.connect(master);
    s.start(t);
    return true;
  }
  var GAIN = [0, 0.4, 0.7, 1];
  var VOICE_GAIN = 0.5;   // 人聲音檔本身很滿，壓到和其他音色差不多
  function hat(t, gain) { noise(t, gain, 0.05, 'highpass', 7000); }

  // 正拍：依音色與音量發聲。num 是第幾拍（人聲用）
  function mainSound(t, level, num) {
    if (level <= 0) return;
    var g = GAIN[level];
    switch (state.sound) {
      case 'wood':
        var f = [0, 700, 900, 1250][level];
        tone(t, 'sine', f, g * 0.9, 0.07); tone(t, 'sine', f * 2.7, g * 0.35, 0.03);
        break;
      case 'drum':
        if (level === 3) tone(t, 'sine', 150, 1, 0.18, 45);
        else if (level === 2) { noise(t, 0.55, 0.12, 'bandpass', 2000); tone(t, 'triangle', 190, 0.4, 0.08); }
        else hat(t, 0.4);
        break;
      case 'voice':
        if (voice(t, String(num), g)) break;
        /* 沒有音檔或超過 12 時用電子音 */
      default:
        tone(t, 'square', [0, 880, 1175, 1760][level], g * 0.9, 0.05);
    }
  }
  // 反拍 N：level 2 是平常的音量
  function nSound(t, level) {
    if (level <= 0) return;
    var g = GAIN[level];
    if (state.nsound === 'and' && voice(t, 'and', g)) return;
    if (state.nsound === 'hat') { hat(t, g * 1.1); return; }
    subSound(t, state.sub === 'off', g / GAIN[2]);       // 只打反拍時，反拍要夠清楚
  }
  // 每拍節奏裡正拍以外的音，跟著正拍音色
  function subSound(t, strong, k) {
    k = k || 1;
    if (state.sound === 'drum') hat(t, (strong ? 0.5 : 0.28) * k);
    else if (state.sound === 'wood') tone(t, 'sine', strong ? 800 : 600, (strong ? 0.5 : 0.3) * k, 0.05);
    else tone(t, 'square', strong ? 988 : 660, (strong ? 0.45 : 0.2) * k, 0.05);
  }
  // 轉盤每轉過一格 BPM 響一下，像齒輪的答答聲
  var lastRatchet = 0;
  function ratchet() {
    if (!ctx || ctx.state !== 'running') return;
    var now = performance.now();
    if (now - lastRatchet < 22) return;                 // 轉很快時不要疊成一片
    lastRatchet = now;
    var t = ctx.currentTime;
    noise(t, 0.35, 0.012, 'bandpass', 3200);
    tone(t, 'square', 1900, 0.12, 0.008);
  }
  function preview() { if (ensureCtx() && !playing) mainSound(ctx.currentTime + 0.03, 2, 1); }
  function previewN() { if (ensureCtx() && !playing) nSound(ctx.currentTime + 0.03, 2); }

  function schedule() {
    while (playing && nextTime < ctx.currentTime + 0.12) {
      var slots = PAT[state.sub].slots, two = twoSlot();
      var beatDur = 60 / state.bpm * 4 / state.note;
      if (cellIdx >= state.beats) cellIdx = 0;
      if (subIdx >= slots.length) subIdx = 0;
      var level = state.levels[cellIdx];
      if (subIdx === 0) {
        if (cellIdx === 0) { barNo++; prBarStart(barNo); }
        if (slots[0]) mainSound(nextTime, level, cellIdx + 1);
        queue.push({ t: nextTime, i: two ? cellIdx * 2 : cellIdx, main: true });
        if (slots[0] && level > 0) prTarget(nextTime, two ? cellIdx * 2 : cellIdx);
      } else if (two) {                                  // 反拍 N 有自己的格子和音量
        nSound(nextTime, state.nlevels[cellIdx]);
        queue.push({ t: nextTime, i: cellIdx * 2 + 1, main: false });
        if (state.nlevels[cellIdx] > 0) prTarget(nextTime, cellIdx * 2 + 1);
      } else if (slots[subIdx] && level > 0) {
        subSound(nextTime, state.sub === 'off');
      }
      nextTime += beatDur / slots.length;
      subIdx++;
      if (subIdx >= slots.length) { subIdx = 0; cellIdx = (cellIdx + 1) % state.beats; }
    }
    prSweep();
    tickTimer();
  }

  function frame() {
    if (!playing) return;
    var now = ctx.currentTime, hit = null;
    while (queue.length && queue[0].t <= now) hit = queue.shift();
    if (hit) {
      var dots = beatsBox.children;
      for (var k = 0; k < dots.length; k++) dots[k].classList.toggle('on', k === hit.i);
      var el = dots[hit.i];                              // 重新觸發亮光（只有一格時也要閃）
      if (el) { el.classList.remove('on'); void el.offsetWidth; el.classList.add('on'); }
      if (hit.i === 0 && hit.main) { downbeat.classList.remove('go'); void downbeat.offsetWidth; downbeat.classList.add('go'); }
    }
    requestAnimationFrame(frame);
  }

  // ---- 計時器 ----
  function mmss(sec) {
    sec = Math.max(0, Math.round(sec));
    var m = Math.floor(sec / 60), s = sec % 60;
    return (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s;
  }
  function renderTime() {
    var sec = Math.floor(playing ? (performance.now() - startedAt) / 1000 : lastElapsed);
    if (sec === lastShown) return;
    lastShown = sec;
    timeText.textContent = mmss(sec);
  }
  function tickTimer() { if (playing) renderTime(); }

  function setPlayUi(on) {
    playBtn.setAttribute('aria-pressed', String(on));
    playBtn.setAttribute('aria-label', on ? '暫停' : '開始');
    playIcon.innerHTML = on ? '<path d="M6 4h4v16H6zM14 4h4v16h-4z"/>' : '<path d="M7 4l14 8-14 8z"/>';
  }
  function start() {
    if (!ensureCtx()) { timeLabel.textContent = '此瀏覽器不支援聲音'; return; }
    playing = true;
    cellIdx = 0; subIdx = 0; cellCount = 0; queue = []; barNo = 0;
    prReset();
    nextTime = ctx.currentTime + 0.08;
    startedAt = performance.now();
    lastShown = -1;
    schedule();
    timer = setInterval(schedule, 25);
    requestAnimationFrame(frame);
    setPlayUi(true);
    try {
      if (navigator.wakeLock) navigator.wakeLock.request('screen').then(function (w) { wakeLock = w; }, function () {});
    } catch (e) {}
  }
  function stop() {
    if (playing) lastElapsed = (performance.now() - startedAt) / 1000;
    playing = false;
    clearInterval(timer); timer = null;
    queue = [];
    Array.prototype.forEach.call(beatsBox.children, function (d) { d.classList.remove('on'); });
    downbeat.classList.remove('go');
    setPlayUi(false);
    renderTime();
    if (wakeLock) { try { wakeLock.release(); } catch (e) {} wakeLock = null; }
  }

  // ---- 節拍練習：用麥克風聽你彈的每一下，落在拍點的容許誤差內才算對 ----
  // 第一小節是預備，不計分。之後每個有聲音的格子都是一個要彈的拍點（靜音的格子是休息）。
  var pr = { on: false, mic: null, targets: [], bars: {}, streak: 0, loose: [], last: 0, slow: 0 };
  var DETECT_LAG = 0.012;   // 偵測本身固定會晚的時間（秒），先扣掉
  function outLat() { return (ctx && (ctx.outputLatency || ctx.baseLatency)) || 0; }
  function prHeard(t) { return t + outLat() + state.pcomp / 1000; }   // 這一拍實際被聽到的時間
  function prCount() {
    $('pracCount').textContent = pr.streak + ' / ' + state.pneed;
  }
  function prMsg(text, cls) { var el = $('pracMsg'); el.textContent = text; el.className = 'prac-msg' + (cls ? ' ' + cls : ''); }
  function prReset() {
    pr.targets = []; pr.bars = {}; pr.streak = 0; pr.loose = [];
    Array.prototype.forEach.call(beatsBox.children, function (d) { d.classList.remove('hit', 'miss'); });
    if (pr.on) { prCount(); prMsg('預備一小節，下一小節開始算'); }
  }
  function prBarStart(n) {
    if (!pr.on) return;
    pr.bars[n] = { total: 0, res: 0, ok: true, closed: false, counted: false };
    if (pr.bars[n - 1]) { pr.bars[n - 1].closed = true; prBarCheck(n - 1); }
    if (n === 2) prMsg('開始！跟著拍子彈');
  }
  function prTarget(t, i) {
    if (!pr.on) return;
    var tg = { t: t, i: i, bar: barNo, done: false };
    pr.targets.push(tg); pr.bars[barNo].total++;
    // 稍早彈下去、當時還沒排到這一拍的聲音，現在補對一次
    for (var k = 0; k < pr.loose.length; k++) {
      var err = pr.loose[k] - prHeard(t);
      if (Math.abs(err) <= state.ptol / 1000) { pr.loose.splice(k, 1); prResolve(tg, true, err); break; }
    }
  }
  function prBarCheck(n) {
    var b = pr.bars[n];
    if (!b || b.counted || n < 2 || state.punit !== 'bar') return;
    if (!b.ok) { b.counted = true; pr.streak = 0; prCount(); }
    else if (b.closed && b.res >= b.total && b.total > 0) { b.counted = true; pr.streak++; prCount(); prPassCheck(); }
  }
  function prResolve(tg, ok, err) {
    if (tg.done) return;
    tg.done = true;
    var el = beatsBox.children[tg.i];
    if (el) { el.classList.toggle('hit', ok); el.classList.toggle('miss', !ok); }
    if (tg.bar < 2) return;                              // 預備小節不算
    var ms = Math.round((err || 0) * 1000);
    if (ok) prMsg(Math.abs(ms) <= 15 ? '準！' : ms < 0 ? '早 ' + (-ms) + ' 毫秒，算對' : '晚 ' + ms + ' 毫秒，算對', 'good');
    else prMsg('第 ' + (Math.floor(tg.i / (twoSlot() ? 2 : 1)) + 1) + ' 拍' + (twoSlot() && tg.i % 2 ? '的 N' : '') + '沒對到', 'bad');
    var b = pr.bars[tg.bar];
    if (b) { b.res++; if (!ok) b.ok = false; }
    if (state.punit === 'beat') { pr.streak = ok ? pr.streak + 1 : 0; prCount(); if (ok) prPassCheck(); }
    else prBarCheck(tg.bar);
  }
  function prPassCheck() {
    if (pr.streak < state.pneed) return;
    stop();
    prMsg('過關！連續 ' + state.pneed + (state.punit === 'bar' ? ' 小節' : ' 拍') + '都在拍點上', 'good');
    $('pracBar').classList.add('pass');
    var t = ctx.currentTime + 0.05;
    [659.3, 784, 1046.5].forEach(function (f, k) {       // 過關音效，不受「只看亮光」影響
      var o = ctx.createOscillator(), g = ctx.createGain(), s = t + k * 0.12;
      o.type = 'triangle'; o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, s); g.gain.exponentialRampToValueAtTime(0.35, s + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, s + 0.5);
      o.connect(g); g.connect(ctx.destination); o.start(s); o.stop(s + 0.55);
    });
  }
  // 聽到一下：找最近、還沒對過的拍點
  function prOnset(o) {
    if (!playing) return;
    var best = null, bd = 9;
    pr.targets.forEach(function (tg) {
      if (tg.done) return;
      var d = Math.abs(o - prHeard(tg.t));
      if (d < bd) { bd = d; best = tg; }
    });
    if (best && bd <= state.ptol / 1000) prResolve(best, true, o - prHeard(best.t));
    else {
      pr.loose.push(o); if (pr.loose.length > 6) pr.loose.shift();
      if (best && barNo >= 2 && bd < 0.4) {
        var ms = Math.round((o - prHeard(best.t)) * 1000);
        prMsg(ms < 0 ? '太早 ' + (-ms) + ' 毫秒' : '太晚 ' + ms + ' 毫秒', 'bad');
      }
    }
  }
  // 過了容許時間還沒彈的拍點算沒對到
  function prSweep() {
    if (!pr.on || !playing) return;
    var now = ctx.currentTime, tol = state.ptol / 1000;
    pr.targets.forEach(function (tg) { if (!tg.done && now > prHeard(tg.t) + tol + 0.15) prResolve(tg, false); });
    if (pr.targets.length > 64) pr.targets.splice(0, 32);
  }
  // 麥克風：每 64 個取樣算一次音量，突然變大就是彈了一下
  function prProcess(e) {
    var x = e.inputBuffer.getChannelData(0), sr = e.inputBuffer.sampleRate, n = x.length;
    var t0 = e.playbackTime - 2 * n / sr - DETECT_LAG, thr = SENS[state.psens];
    for (var a = 0; a < n; a += 64) {
      var sum = 0, end = Math.min(n, a + 64);
      for (var k = a; k < end; k++) sum += x[k] * x[k];
      var rms = Math.sqrt(sum / (end - a)), t = t0 + a / sr;
      if (rms > thr && rms > pr.slow * 2.2 && t - pr.last > 0.1) { pr.last = t; prOnset(t); }
      pr.slow += (rms - pr.slow) * (rms > pr.slow ? 0.5 : 0.016);   // 很快跟上、慢慢放掉，餘音不會被當成又彈一下
    }
  }
  function prStop(msg) {
    if (pr.mic) {
      try { pr.mic.stream.getTracks().forEach(function (t) { t.stop(); }); } catch (e) {}
      try { pr.mic.source.disconnect(); pr.mic.node.disconnect(); } catch (e) {}
      pr.mic = null;
    }
    pr.on = false;
    $('pracOn').setAttribute('aria-checked', 'false');
    $('pracBar').hidden = true; $('pracBar').classList.remove('pass');
    $('pracNote').textContent = msg || '';
    Array.prototype.forEach.call(beatsBox.children, function (d) { d.classList.remove('hit', 'miss'); });
    applyVol();
  }
  function prStart() {
    $('pracNote').textContent = '';
    var onPages = /github\.io$|^localhost$|^127\.0\.0\.1$/.test(location.hostname);
    if (!ensureCtx() || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      prStop(onPages ? '這個瀏覽器不能使用麥克風。' : '這個網址不能使用麥克風，請改開 ninetenyu.github.io/guitar-practice'); return;
    }
    // 開回音消除，盡量不要把喇叭放出來的節拍聲當成你彈的
    navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: false, autoGainControl: false } })
      .then(function (stream) {
        var source = ctx.createMediaStreamSource(stream);
        var node = ctx.createScriptProcessor(1024, 1, 1), mute = ctx.createGain();
        mute.gain.value = 0;
        node.onaudioprocess = prProcess;
        source.connect(node); node.connect(mute); mute.connect(ctx.destination);   // 要接到輸出才會運作，音量是 0
        pr.mic = { stream: stream, source: source, node: node };
        pr.on = true; pr.slow = 0; pr.last = 0;
        $('pracOn').setAttribute('aria-checked', 'true');
        $('pracBar').hidden = false; $('pracBar').classList.remove('pass');
        applyVol();
        if (playing) { stop(); }
        pr.streak = 0; prCount(); prMsg('按開始。第一小節是預備');
      }, function () {
        prStop(onPages ? '麥克風沒有開啟。請在瀏覽器的網站設定裡允許麥克風，再開一次。' : '這個網址不能使用麥克風，請改開 ninetenyu.github.io/guitar-practice');
      });
  }
  function renderPrac() {
    $('pneedOut').textContent = state.pneed;
    $('ptolOut').textContent = '±' + state.ptol;
    $('pcompOut').textContent = (state.pcomp > 0 ? '+' : '') + state.pcomp;
    $('pmute').setAttribute('aria-checked', String(state.pmute));
    chips($('punit'), [['bar', '整小節都對'], ['beat', '每一拍']], 'punit', function () { pr.streak = 0; prCount(); });
    chips($('psens'), [['low', '低'], ['mid', '中'], ['high', '高']], 'psens');
    prCount();
  }
  function prStep(id, key, d, lo, hi) {
    $(id).addEventListener('click', function () { state[key] = clamp(state[key] + d, lo, hi); renderPrac(); save(); });
  }
  $('pracOn').addEventListener('click', function () { pr.on ? prStop() : prStart(); });
  prStep('pneedDown', 'pneed', -1, 1, 20); prStep('pneedUp', 'pneed', 1, 1, 20);
  prStep('ptolDown', 'ptol', -10, 30, 120); prStep('ptolUp', 'ptol', 10, 30, 120);
  prStep('pcompDown', 'pcomp', -10, -300, 300); prStep('pcompUp', 'pcomp', 10, -300, 300);
  $('pmute').addEventListener('click', function () { state.pmute = !state.pmute; renderPrac(); applyVol(); save(); });

  // ---- 操作 ----
  // 中間的鈕：點一下開始或停止。播放中在 2 秒內接著連點，就當成點拍測速（不會停），速度跟著你點的間隔走。
  var taps = [];
  playBtn.addEventListener('click', function (e) {
    $('pracBar').classList.remove('pass');
    var now = performance.now(), gap = taps.length ? now - taps[taps.length - 1] : Infinity;
    if (e.detail !== 0 && playing && gap < 2000) {
      taps.push(now); if (taps.length > 6) taps.shift();
      setBpm(60000 / ((taps[taps.length - 1] - taps[0]) / (taps.length - 1)));
      return;
    }
    taps = [now];
    playing ? stop() : start();
  });

  // 轉盤：繞著中心拖動，順時針加快
  var drag = null;
  function angleAt(e) {
    var r = dial.getBoundingClientRect();
    return Math.atan2(e.clientY - (r.top + r.height / 2), e.clientX - (r.left + r.width / 2)) * 180 / Math.PI;
  }
  dial.addEventListener('pointerdown', function (e) {
    if (e.target.closest('button')) return;
    ensureCtx();                                         // 手指按下時先把聲音打開，轉動才有答答聲
    drag = { id: e.pointerId, last: angleAt(e), acc: 0, bpm: state.bpm };
    try { dial.setPointerCapture(e.pointerId); } catch (err) {}
    dial.classList.add('dragging');
  });
  dial.addEventListener('pointermove', function (e) {
    if (!drag || e.pointerId !== drag.id) return;
    var a = angleAt(e), d = a - drag.last;
    if (d > 180) d -= 360; else if (d < -180) d += 360;
    drag.last = a; drag.acc += d;
    var was = state.bpm;
    setBpm(drag.bpm + drag.acc / DEG_PER_BPM, true);
    if (state.bpm !== was) ratchet();
  });
  function endDrag(e) {
    if (!drag || e.pointerId !== drag.id) return;
    drag = null; dial.classList.remove('dragging'); save();
  }
  dial.addEventListener('pointerup', endDrag);
  dial.addEventListener('pointercancel', endDrag);

  // 箭頭：一次 1 BPM，按住連續
  function holdable(btn, d) {
    var t1 = null, t2 = null;
    function clear() { clearTimeout(t1); clearInterval(t2); t1 = t2 = null; }
    btn.addEventListener('pointerdown', function () {
      setBpm(state.bpm + d);
      clear();
      t1 = setTimeout(function () { t2 = setInterval(function () { setBpm(state.bpm + d); }, 70); }, 400);
    });
    ['pointerup', 'pointerleave', 'pointercancel'].forEach(function (ev) { btn.addEventListener(ev, clear); });
    btn.addEventListener('click', function (e) { if (e.detail === 0) setBpm(state.bpm + d); }); // 鍵盤
  }
  holdable($('bpmDown'), -1);
  holdable($('bpmUp'), 1);

  // 每格音量：按住上下滑，往上大聲、往下小聲，滑到底是靜音。點一下也可以，會依序切換。
  function setLevel(b, l) {
    var arr = b.dataset.k === 'n' ? state.nlevels : state.levels, i = +b.dataset.i;
    l = clamp(l, 0, 3);
    if (arr[i] === l) return;
    arr[i] = l;
    b.dataset.level = l;
    b.style.setProperty('--lv', l);
    describe(b);
    save();
    if (!playing && l > 0 && ensureCtx()) {              // 沒在播時讓你聽到這個音量
      if (b.dataset.k === 'n') nSound(ctx.currentTime + 0.02, l); else mainSound(ctx.currentTime + 0.02, l, i + 1);
    }
  }
  function levelOf(b) { return (b.dataset.k === 'n' ? state.nlevels : state.levels)[+b.dataset.i]; }
  var STEP_PX = 22, slide = null;
  beatsBox.addEventListener('pointerdown', function (e) {
    var b = e.target.closest('.beat'); if (!b) return;
    slide = { b: b, y: e.clientY, l: levelOf(b), id: e.pointerId, moved: false };
    try { b.setPointerCapture(e.pointerId); } catch (err) {}
    b.classList.add('drag');
  });
  beatsBox.addEventListener('pointermove', function (e) {
    if (!slide || e.pointerId !== slide.id) return;
    if (Math.abs(slide.y - e.clientY) > 8) slide.moved = true;
    if (slide.moved) setLevel(slide.b, slide.l + Math.round((slide.y - e.clientY) / STEP_PX));
  });
  function endSlide(e) {
    if (!slide || e.pointerId !== slide.id) return;
    slide.b.classList.remove('drag');
    if (!slide.moved && e.type === 'pointerup') setLevel(slide.b, (slide.l + 3) % 4);   // 點一下：重音 → 一般 → 輕音 → 靜音
    slide = null;
  }
  beatsBox.addEventListener('pointerup', endSlide);
  beatsBox.addEventListener('pointercancel', endSlide);
  beatsBox.addEventListener('keydown', function (e) {     // 鍵盤：上下鍵
    var b = e.target.closest('.beat'); if (!b) return;
    if (e.key === 'ArrowUp') { setLevel(b, levelOf(b) + 1); e.preventDefault(); }
    else if (e.key === 'ArrowDown') { setLevel(b, levelOf(b) - 1); e.preventDefault(); }
  });

  function setBeats(n) {
    state.beats = clamp(n, 1, 12);
    fitLevels(); renderBeats(); save();
  }
  $('beatsDown').addEventListener('click', function () { setBeats(state.beats - 1); });
  $('beatsUp').addEventListener('click', function () { setBeats(state.beats + 1); });

  function stepNote(d) {
    state.note = NOTES[clamp(NOTES.indexOf(state.note) + d, 0, NOTES.length - 1)];
    renderBeats(); save();
  }
  $('noteDown').addEventListener('click', function () { stepNote(-1); });
  $('noteUp').addEventListener('click', function () { stepNote(1); });

  patterns.addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return;
    state.sub = b.dataset.sub; cellIdx = 0; subIdx = 0; renderPatterns(); renderBeats(); save();
  });

  showNBtn.addEventListener('click', function () {
    state.showN = !state.showN; cellIdx = 0; subIdx = 0;
    renderBeats(); save();
  });

  vol.addEventListener('input', function () { state.vol = +vol.value; applyVol(); save(); });

  document.addEventListener('keydown', function (e) {
    var tag = e.target.tagName;
    if (tag === 'INPUT' || tag === 'BUTTON' || document.getElementById('view-metro').hidden) return;
    if (e.code === 'Space') { e.preventDefault(); playing ? stop() : start(); }
    else if (e.key === 'ArrowUp' || e.key === 'ArrowRight') { e.preventDefault(); setBpm(state.bpm + 1); }
    else if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') { e.preventDefault(); setBpm(state.bpm - 1); }
  });

  // 回到前景時重新取得螢幕恆亮
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible' && playing) {
      if (ctx && ctx.state !== 'running') { try { ctx.resume(); } catch (e) {} }
      try {
        if (navigator.wakeLock) navigator.wakeLock.request('screen').then(function (w) { wakeLock = w; }, function () {});
      } catch (e) {}
    }
  });

  window.Metro = {
    state: state,
    boot: function (d) { load(); if (d) normalize(d); drawRing(); renderAll(); renderPrac(); },
    // 給其他分頁共用同一個 AudioContext
    audio: function () { return ensureCtx() ? ctx : null; }
  };
})();
