// 節拍器：轉盤調速、每格音量、反拍 N、音色、練習時間
(function () {
  'use strict';

  var MIN = 30, MAX = 260, KEY = 'metronome.v1';
  var TERMS = [[40, 'Grave'], [60, 'Largo'], [66, 'Larghetto'], [76, 'Adagio'], [108, 'Andante'],
               [120, 'Moderato'], [156, 'Allegro'], [176, 'Vivace'], [200, 'Presto'], [Infinity, 'Prestissimo']];
  var NOTES = [2, 4, 8, 16];
  var SOUNDS = [['beep', '電子音'], ['wood', '木魚'], ['drum', '鼓組'], ['voice', '合成人聲']];
  var NSOUNDS = [['hat', '鈸'], ['soft', '輕拍'], ['and', '合成人聲']];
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

  // ---- 狀態 ----
  // levels：每一拍的音量，3 重音、2 一般、1 輕音、0 靜音。
  // off 打開時偶數拍是反拍 N（數成 1 N 2 N），每一格仍然是一拍、只響一聲。
  // dbl 記錄打開 N 時有沒有把拍數加倍，關掉時才知道要不要減半。
  var state = { v: 4, dbl: false, bpm: 100, beats: 4, note: 4, sub: 'q', off: false, sound: 'beep', nsound: 'hat',
                vol: 80, levels: [3, 2, 2, 2] };

  function clamp(n, lo, hi) { return Math.min(hi, Math.max(lo, n)); }
  function has(list, id) { return list.some(function (x) { return x[0] === id; }); }
  function isN(i) { return state.off && i % 2 === 1; }

  function normalize(s) {
    if (!s || typeof s !== 'object') return;
    var v = s.v || 1;
    if (isFinite(s.bpm)) state.bpm = clamp(Math.round(s.bpm), MIN, MAX);
    if (isFinite(s.beats)) state.beats = clamp(Math.round(s.beats), 1, 12);
    if (NOTES.indexOf(s.note) >= 0) state.note = s.note;
    if (PAT[s.sub]) state.sub = s.sub;
    else if (typeof s.sub === 'number') state.sub = ({ 1: 'q', 2: 'e', 3: 't', 4: 's' })[s.sub] || 'q'; // 第 1 版
    state.off = v >= 3 && !!s.off;                 // 第 2 版的反拍是另一種做法，不沿用
    state.dbl = state.off && (v === 3 || !!s.dbl);
    if (v === 3 && s.off) state.beats = clamp(state.beats * 2, 1, 12); // 第 3 版把 N 算成半拍，格數是拍數的兩倍
    if (has(SOUNDS, s.sound)) state.sound = s.sound;
    if (v >= 4 && has(NSOUNDS, s.nsound)) state.nsound = s.nsound; // 舊版預設是合成人聲，改回預設的鈸
    if (isFinite(s.vol)) state.vol = clamp(Math.round(s.vol), 0, 100);
    if (Array.isArray(s.levels)) {
      state.levels = s.levels.map(function (l) {
        l = l | 0;
        if (v === 1) l = l === 2 ? 3 : l === 1 ? 2 : 0; // 第 1 版只有三級
        return clamp(l, 0, 3);
      });
    }
    fitLevels();
  }
  function fitLevels() {
    var want = state.beats;
    var l = state.levels.slice(0, want);
    while (l.length < want) l.push(l.length === 0 ? 3 : 2);
    state.levels = l;
  }
  function load() { try { normalize(JSON.parse(localStorage.getItem(KEY))); } catch (e) {} }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {} }

  // ---- 元件 ----
  var $ = function (id) { return document.getElementById(id); };
  var dial = $('dial'), ring = $('ring'), bpmText = $('bpmText'), term = $('term'), sig = $('sig'),
      beatsBox = $('beats'), beatsOut = $('beatsOut'), noteOut = $('noteOut'), patterns = $('patterns'),
      offbeat = $('offbeat'), nRow = $('nRow'), vol = $('vol'), playBtn = $('play'), playIcon = $('playIcon'),
      tapBtn = $('tap'), timerBox = $('timer'), timeText = $('timeText'), timeLabel = $('timeLabel'),
      display = $('display');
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
  function cellLabel(i) { return state.off ? (i % 2 ? 'N' : String(i / 2 + 1)) : String(i + 1); }
  function describe(b, i) {
    var what = isN(i) ? '第 ' + ((i - 1) / 2 + 1) + ' 拍的反拍 N' : '第 ' + cellLabel(i) + ' 拍';
    b.setAttribute('aria-label', what + '：' + levelName(state.levels[i]));
  }
  function renderBeats() {
    var cells = state.levels.length;
    beatsOut.textContent = state.beats;
    noteOut.textContent = state.note;
    sig.textContent = state.beats + '/' + state.note;
    beatsBox.style.gridTemplateColumns = 'repeat(' + (cells <= 8 ? cells : Math.ceil(cells / 2)) + ', minmax(0, 46px))';
    beatsBox.innerHTML = '';
    state.levels.forEach(function (l, i) {
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'beat' + (isN(i) ? ' n' : '');
      b.dataset.level = l; b.dataset.i = i;
      b.style.setProperty('--lv', l);
      b.innerHTML = '<span class="bar"><span class="fill"></span></span><span class="num">' + cellLabel(i) + '</span>';
      describe(b, i);
      beatsBox.appendChild(b);
    });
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
  function renderOff() {
    offbeat.setAttribute('aria-checked', String(state.off));
    nRow.hidden = !state.off;
  }
  function renderAll() {
    renderBpm(); renderBeats(); renderPatterns(); renderOff();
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
  var nextTime = 0, cellIdx = 0, subIdx = 0, cellCount = 0;
  var queue = [];           // 已排程、待顯示的格 {t, i}
  var wakeLock = null, noiseBuf = null, voiceBufs = {};
  var startedAt = 0, lastElapsed = 0, lastShown = -1;

  function ensureCtx() {
    if (!ctx) {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      master = ctx.createGain();
      master.connect(ctx.destination);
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
  function applyVol() { if (master) master.gain.value = Math.pow(state.vol / 100, 2); }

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
  // 反拍 N
  function nSound(t, level) {
    if (level <= 0) return;
    var g = GAIN[level];
    if (state.nsound === 'and' && voice(t, 'and', g)) return;
    if (state.nsound === 'soft') { softSound(t, g); return; }
    hat(t, g * 1.1);
  }
  // 輕拍：比正拍低一點、短一點的敲擊聲
  function softSound(t, g) { tone(t, 'triangle', 620, g * 0.9, 0.06); tone(t, 'sine', 1240, g * 0.3, 0.03); }
  // 每拍節奏裡多出來的音
  function subSound(t, strong) {
    if (state.sound === 'drum') hat(t, strong ? 0.5 : 0.28);
    else if (state.sound === 'wood') tone(t, 'sine', strong ? 800 : 600, strong ? 0.5 : 0.3, 0.05);
    else tone(t, 'square', strong ? 988 : 660, strong ? 0.45 : 0.2, 0.05);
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
      var cells = state.levels.length;
      var slots = PAT[state.sub].slots;
      var cellDur = 60 / state.bpm * 4 / state.note;
      if (cellIdx >= cells) cellIdx = 0;
      if (subIdx >= slots.length) subIdx = 0;
      var level = state.levels[cellIdx];
      if (subIdx === 0) {
        if (isN(cellIdx)) nSound(nextTime, level);
        else if (slots[0]) mainSound(nextTime, level, state.off ? Math.floor(cellIdx / 2) + 1 : cellIdx + 1);
        queue.push({ t: nextTime, i: cellIdx });
      } else if (slots[subIdx] && level > 0) {
        subSound(nextTime, state.sub === 'off'); // 只打反拍時，反拍要夠清楚
      }
      nextTime += cellDur / slots.length;
      subIdx++;
      if (subIdx >= slots.length) { subIdx = 0; cellIdx = (cellIdx + 1) % cells; }
    }
    tickTimer();
  }

  function frame() {
    if (!playing) return;
    var now = ctx.currentTime, hit = null;
    while (queue.length && queue[0].t <= now) hit = queue.shift();
    if (hit) {
      var dots = beatsBox.children;
      for (var k = 0; k < dots.length; k++) dots[k].classList.toggle('on', k === hit.i);
      if (!isN(hit.i)) {
        display.classList.add('pulse');
        setTimeout(function () { display.classList.remove('pulse'); }, 90);
      }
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
    cellIdx = 0; subIdx = 0; cellCount = 0; queue = [];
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
    setPlayUi(false);
    renderTime();
    if (wakeLock) { try { wakeLock.release(); } catch (e) {} wakeLock = null; }
  }

  // ---- 操作 ----
  playBtn.addEventListener('click', function () { playing ? stop() : start(); });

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

  var taps = [];
  tapBtn.addEventListener('pointerdown', function () {
    var now = performance.now();
    if (taps.length && now - taps[taps.length - 1] > 2000) taps = [];
    taps.push(now);
    if (taps.length > 6) taps.shift();
    if (taps.length >= 2) setBpm(60000 / ((taps[taps.length - 1] - taps[0]) / (taps.length - 1)));
    tapBtn.classList.add('hit');
    setTimeout(function () { tapBtn.classList.remove('hit'); }, 90);
  });

  beatsBox.addEventListener('click', function (e) {
    var b = e.target.closest('.beat'); if (!b) return;
    var i = +b.dataset.i;
    state.levels[i] = (state.levels[i] + 3) % 4; // 3 → 2 → 1 → 0 → 3
    b.dataset.level = state.levels[i];
    b.style.setProperty('--lv', state.levels[i]);
    describe(b, i);
    save();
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
    state.sub = b.dataset.sub; renderPatterns(); save();
  });

  // 偶數拍變反拍 N：拍數加倍成 1 N 2 N（例如 4 拍變 8 格），每格還是一拍；關掉時還原
  offbeat.addEventListener('click', function () {
    var next = [];
    if (!state.off) {
      state.dbl = state.beats * 2 <= 12;
      if (state.dbl) { state.levels.forEach(function (l) { next.push(l, 2); }); state.beats *= 2; }
      else next = state.levels;
    } else {
      if (state.dbl) { state.levels.forEach(function (l, i) { if (i % 2 === 0) next.push(l); }); state.beats = next.length; }
      else next = state.levels;
      state.dbl = false;
    }
    state.off = !state.off;
    state.levels = next;
    cellIdx = 0; subIdx = 0;
    renderOff(); renderBeats(); renderPatterns(); save();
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
    boot: function (d) { load(); if (d) normalize(d); drawRing(); renderAll(); },
    // 給其他分頁共用同一個 AudioContext
    audio: function () { return ensureCtx() ? ctx : null; }
  };
})();
