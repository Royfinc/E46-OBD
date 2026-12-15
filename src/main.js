import { BleClient } from '@capacitor-community/bluetooth-le';
import { Filesystem, Directory, Encoding } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';

(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };

  var PIDS = [
    { pid: '05', key: 'coolant', label: 'Coolant', unit: '°C', dec: function (b) { return b[0] - 40; }, d: 0 },
    { pid: '0C', key: 'rpm', label: 'Engine speed', unit: 'rpm', dec: function (b) { return (b[0] * 256 + b[1]) / 4; }, d: 0 },
    { pid: '0D', key: 'speed', label: 'Speed', unit: 'mph', dec: function (b) { return b[0] * 0.621371; }, d: 0 },
    { pid: '04', key: 'load', label: 'Engine load', unit: '%', dec: function (b) { return b[0] * 100 / 255; }, d: 0 },
    { pid: '0F', key: 'iat', label: 'Intake air', unit: '°C', dec: function (b) { return b[0] - 40; }, d: 0 },
    { pid: '0B', key: 'map', label: 'Manifold pressure', unit: 'kPa', dec: function (b) { return b[0]; }, d: 0 },
    { pid: '10', key: 'maf', label: 'Air flow', unit: 'g/s', dec: function (b) { return (b[0] * 256 + b[1]) / 100; }, d: 1 },
    { pid: '11', key: 'throttle', label: 'Throttle', unit: '%', dec: function (b) { return b[0] * 100 / 255; }, d: 0 },
    { pid: '23', key: 'rail', label: 'Fuel rail', unit: 'kPa', dec: function (b) { return (b[0] * 256 + b[1]) * 10; }, d: 0 },
    { pid: '5C', key: 'oil', label: 'Oil temp', unit: '°C', dec: function (b) { return b[0] - 40; }, d: 0 },
    { pid: '46', key: 'ambient', label: 'Outside air', unit: '°C', dec: function (b) { return b[0] - 40; }, d: 0 },
    { pid: '33', key: 'baro', label: 'Air pressure', unit: 'kPa', dec: function (b) { return b[0]; }, d: 0 },
    { pid: '1F', key: 'runtime', label: 'Engine run time', unit: 'min', dec: function (b) { return (b[0] * 256 + b[1]) / 60; }, d: 1 },
    { pid: '31', key: 'sinceclear', label: 'Distance since codes cleared', unit: 'km', dec: function (b) { return b[0] * 256 + b[1]; }, d: 0 },
    { pid: '42', key: 'ecuv', label: 'ECU voltage', unit: 'V', dec: function (b) { return (b[0] * 256 + b[1]) / 1000; }, d: 1 }
  ];

  var DTC_INFO = {
    P0016: 'Crankshaft and camshaft position signals do not match (timing or sensor fault)',
    P0045: 'Turbo boost control solenoid circuit fault',
    P0087: 'Fuel rail pressure too low',
    P0088: 'Fuel rail pressure too high',
    P0089: 'Fuel pressure regulator performance fault',
    P0090: 'Fuel pressure regulator control circuit fault',
    P0100: 'Air mass meter (MAF) circuit fault',
    P0101: 'Air mass meter (MAF) reading out of range',
    P0102: 'Air mass meter (MAF) signal too low',
    P0103: 'Air mass meter (MAF) signal too high',
    P0105: 'Manifold pressure sensor circuit fault',
    P0106: 'Manifold pressure sensor out of range',
    P0107: 'Manifold pressure sensor signal too low',
    P0108: 'Manifold pressure sensor signal too high',
    P0110: 'Intake air temperature sensor circuit fault',
    P0112: 'Intake air temperature sensor signal too low',
    P0113: 'Intake air temperature sensor signal too high',
    P0115: 'Coolant temperature sensor circuit fault',
    P0116: 'Coolant temperature sensor reading implausible',
    P0117: 'Coolant temperature sensor signal too low',
    P0118: 'Coolant temperature sensor signal too high',
    P0119: 'Coolant temperature sensor intermittent fault',
    P0120: 'Throttle or pedal position sensor circuit fault',
    P0121: 'Throttle or pedal position sensor out of range',
    P0122: 'Throttle or pedal position sensor signal too low',
    P0123: 'Throttle or pedal position sensor signal too high',
    P0128: 'Coolant not reaching normal temperature. A thermostat stuck open is the usual cause',
    P0190: 'Fuel rail pressure sensor circuit fault',
    P0191: 'Fuel rail pressure sensor out of range',
    P0192: 'Fuel rail pressure sensor signal too low',
    P0193: 'Fuel rail pressure sensor signal too high',
    P0201: 'Injector circuit fault, cylinder 1',
    P0202: 'Injector circuit fault, cylinder 2',
    P0203: 'Injector circuit fault, cylinder 3',
    P0204: 'Injector circuit fault, cylinder 4',
    P0205: 'Injector circuit fault, cylinder 5',
    P0206: 'Injector circuit fault, cylinder 6',
    P0234: 'Turbo overboost (too much boost pressure)',
    P0235: 'Boost pressure sensor circuit fault',
    P0236: 'Boost pressure sensor out of range',
    P0237: 'Boost pressure sensor signal too low',
    P0238: 'Boost pressure sensor signal too high',
    P0299: 'Turbo underboost (not enough boost pressure)',
    P0335: 'Crankshaft position sensor circuit fault',
    P0336: 'Crankshaft position sensor out of range',
    P0340: 'Camshaft position sensor circuit fault',
    P0341: 'Camshaft position sensor out of range',
    P0380: 'Glow plug circuit fault',
    P0381: 'Glow plug warning light circuit fault',
    P0400: 'Exhaust gas recirculation (EGR) flow fault',
    P0401: 'EGR flow too low (often a clogged valve or pipes)',
    P0402: 'EGR flow too high',
    P0403: 'EGR control circuit fault',
    P0404: 'EGR control out of range',
    P0405: 'EGR sensor signal too low',
    P0406: 'EGR sensor signal too high',
    P0480: 'Cooling fan control circuit fault',
    P0487: 'EGR throttle control circuit fault',
    P0500: 'Vehicle speed sensor fault',
    P0503: 'Vehicle speed signal intermittent',
    P0562: 'System voltage too low (check battery and alternator)',
    P0563: 'System voltage too high',
    P0601: 'Engine computer memory fault',
    P0602: 'Engine computer programming fault',
    P0606: 'Engine computer processor fault',
    P0670: 'Glow plug control module circuit fault',
    P0671: 'Glow plug circuit fault, cylinder 1',
    P0672: 'Glow plug circuit fault, cylinder 2',
    P0673: 'Glow plug circuit fault, cylinder 3',
    P0674: 'Glow plug circuit fault, cylinder 4',
    P0675: 'Glow plug circuit fault, cylinder 5',
    P0676: 'Glow plug circuit fault, cylinder 6',
    P0700: 'Gearbox control system has stored a fault (read the gearbox module for details)',
    U0100: 'Lost communication with the engine computer',
    U0101: 'Lost communication with the gearbox computer'
  };

  var deviceId = null, svcUuid = null, notifyUuid = null, writeUuid = null, writeNoResp = false;
  var buf = '', pending = null, chain = Promise.resolve();
  var demo = false, running = false, protoNum = 0;
  var drives = [], cur = null, logTimer = null, logSaveAt = 0, recording = false;
  var miss = {}, noDataCycles = 0, lastDataAt = 0, adapterInfo = {};
  var supported = {}, vals = {}, hist = [], histories = {}, coolVerdict = null, selected = 'coolant', engineStart = null, maxTemp = null;
  var logHead = [], logCut = false, logLines = [], demoT0 = 0, wakeLock = null;
  var decoder = new TextDecoder(), encoder = new TextEncoder();

  /* ---------- helpers ---------- */
  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function hex2(n) { n = Math.round(n); if (n < 0) n = 0; if (n > 255) n = 255; return (n < 16 ? '0' : '') + n.toString(16).toUpperCase(); }
  function log(dir, text) {
    var line = new Date().toLocaleTimeString('en-GB') + ' ' + dir + ' ' + String(text).replace(/[\r\n]+/g, ' | ');
    if (logHead.length < 120) { logHead.push(line); }
    else { logLines.push(line); if (logLines.length > 350) { logLines.shift(); logCut = true; } }
    var el = $('log');
    el.textContent = logText();
    el.scrollTop = el.scrollHeight;
  }
  function logText() {
    var t = logHead.join('\n');
    if (logLines.length) t += (logCut ? '\n... (middle of the log left out) ...\n' : '\n') + logLines.join('\n');
    return t;
  }
  function cleanReply(r, cmd) {
    return String(r || '').split(/[\r\n]+/).map(function (s) { return s.trim(); }).filter(function (s) { return s && s !== cmd && s !== '>'; }).join(' ');
  }
  function saveAdapterLog() {
    try { localStorage.setItem('e46adapter', JSON.stringify({ info: adapterInfo, head: logHead, when: Date.now() })); } catch (e) {}
  }
  function loadAdapterLog() {
    try {
      var s = localStorage.getItem('e46adapter');
      if (!s) return;
      var o = JSON.parse(s);
      if (o && o.head && o.head.length) {
        logHead = o.head; adapterInfo = o.info || {};
        $('log').textContent = '(saved from the last time you connected)\n' + logText();
        showAdapterInfo();
      }
    } catch (e) {}
  }
  function showAdapterInfo() {
    var box = $('adapterInfo'), parts = [];
    if (adapterInfo.id) parts.push('Adapter: ' + adapterInfo.id);
    if (adapterInfo.desc) parts.push('Description: ' + adapterInfo.desc);
    if (adapterInfo.serial) parts.push('Device ID: ' + adapterInfo.serial);
    if (adapterInfo.sti !== undefined) {
      var stn = adapterInfo.sti === '?' || adapterInfo.sti === '' || /NO DATA|ERROR/i.test(adapterInfo.sti);
      parts.push('STN chip commands: ' + (stn ? 'not supported (plain ELM327 style adapter)' : 'reply "' + adapterInfo.sti + '"'));
    }
    if (adapterInfo.proto) parts.push('Car protocol: ' + adapterInfo.proto);
    box.hidden = !parts.length;
    box.innerHTML = '';
    parts.forEach(function (p) { addLine(box, '', p); });
  }
  function setStatus(text, mode) {
    $('statusText').textContent = text;
    $('dot').className = 'dot' + (mode ? ' ' + mode : '');
  }
  function showBanner(html) {
    var b = $('banner');
    if (!html) { b.hidden = true; return; }
    b.innerHTML = html;
    b.hidden = false;
  }

  /* ---------- tiles ---------- */
  var META = {};
  PIDS.forEach(function (p) { META[p.key] = { label: p.label, unit: p.unit, d: p.d }; });
  META.coolant.label = 'Coolant temperature';
  META.volt = { label: 'Battery', unit: 'V', d: 1 };
  META.boost = { label: 'Boost (above outside air pressure)', unit: 'kPa', d: 0 };
  var SHORT = { coolant: 'Coolant', rpm: 'RPM', load: 'Load', map: 'Manifold', maf: 'Air flow', iat: 'Intake air', rail: 'Fuel rail', oil: 'Oil temp', ambient: 'Outside', baro: 'Air pressure', runtime: 'Run time', sinceclear: 'Since clear', ecuv: 'ECU volts', boost: 'Boost' };
  var TILE_ORDER = PIDS.map(function (p) { return p.key; }).concat(['volt', 'boost']);

  function histFor(key) {
    if (key === 'coolant') return hist;
    return histories[key] || (histories[key] = []);
  }
  function buildTiles() {
    var wrap = $('tiles');
    wrap.innerHTML = '';
    TILE_ORDER.forEach(function (key) {
      var m = META[key];
      var d = document.createElement('button');
      d.type = 'button';
      d.className = 'tile na';
      d.id = 'tile-' + key;
      d.innerHTML = '<div class="label">' + (SHORT[key] || m.label) + '</div><div class="v"><span id="v-' + key + '">--</span><span class="u">' + m.unit + '</span></div>';
      d.addEventListener('click', function () { selectKey(key, true); });
      wrap.appendChild(d);
    });
    syncTiles();
  }
  function syncTiles() {
    TILE_ORDER.forEach(function (key) {
      var t = $('tile-' + key), on = key === selected;
      t.classList.toggle('sel', on);
      t.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
  }
  function selectKey(key, scroll) {
    selected = key;
    try { localStorage.setItem('e46sel', key); } catch (e) {}
    syncTiles();
    renderHero();
    if (scroll) { try { $('hero').scrollIntoView({ block: 'start' }); } catch (e) {} }
  }
  function setVal(key, v, d) {
    vals[key] = v;
    var el = $('v-' + key);
    if (el) {
      el.textContent = v.toFixed(d);
      $('tile-' + key).classList.remove('na');
    }
    if (key === 'coolant') {
      updateCoolant(v);
    } else {
      var arr = histFor(key), now = Date.now();
      arr.push({ t: now, v: v });
      while (arr.length && arr[0].t < now - 20 * 60 * 1000) arr.shift();
      if (key === selected) renderHero();
    }
    if ((key === 'map' || key === 'baro') && vals.map !== undefined && vals.baro !== undefined) setVal('boost', vals.map - vals.baro, 0);
  }
  function addLine(parent, cls, text) {
    var x = document.createElement('div'); if (cls) x.className = cls; x.textContent = text; parent.appendChild(x);
  }
  function renderHero() {
    var m = META[selected], v = vals[selected], chip = $('coolChip'), vd = $('verdict');
    $('heroLabel').textContent = m.label;
    $('heroUnit').textContent = m.unit;
    $('heroValue').textContent = v === undefined ? '--' : v.toFixed(m.d);
    $('spark').setAttribute('aria-label', m.label + ' over the last 15 minutes');
    vd.innerHTML = '';
    if (selected === 'coolant') {
      if (coolVerdict) {
        chip.className = 'chip ' + coolVerdict.cls; chip.textContent = coolVerdict.label;
        addLine(vd, '', coolVerdict.text);
        if (coolVerdict.detail) addLine(vd, 'detail', coolVerdict.detail);
      } else {
        chip.className = 'chip'; chip.textContent = 'No data';
        addLine(vd, '', 'Connect the adapter with the ignition on. Start the engine and drive for 10 minutes to check the thermostat.');
      }
    } else {
      var arr = histFor(selected);
      if (!arr.length) {
        chip.className = 'chip'; chip.textContent = 'No data';
        addLine(vd, '', 'No reading yet. If this stays empty, your car does not report it.');
      } else {
        var lo = Infinity, hi = -Infinity;
        arr.forEach(function (p) { if (p.v < lo) lo = p.v; if (p.v > hi) hi = p.v; });
        chip.className = 'chip ok'; chip.textContent = 'Live';
        addLine(vd, '', 'Last 15 minutes: lowest ' + lo.toFixed(m.d) + ' ' + m.unit + ', highest ' + hi.toFixed(m.d) + ' ' + m.unit + '.');
      }
    }
    drawSpark();
  }

  /* ---------- coolant / thermostat verdict ---------- */
  function updateCoolant(t) {
    var now = Date.now();
    if (engineStart === null && (vals.rpm === undefined || vals.rpm > 400)) engineStart = now;
    hist.push({ t: now, v: t });
    var cutoff = now - 20 * 60 * 1000;
    while (hist.length && hist[0].t < cutoff) hist.shift();
    if (maxTemp === null || t > maxTemp) maxTemp = t;

    var run = engineStart ? (now - engineStart) / 60000 : 0;
    var cls, label, text, detail = '';
    if (t >= 105) {
      cls = 'bad'; label = 'Too hot';
      text = 'Coolant is very hot. Stop safely and let it cool before checking the coolant level.';
    } else if (t >= 85) {
      cls = 'ok'; label = 'Normal';
      text = 'Up to temperature. The thermostat is opening, which is what a healthy one does around 88 °C.';
    } else if (run < 8 && t < 70) {
      cls = 'cold'; label = 'Warming up';
      text = 'Engine running for ' + run.toFixed(0) + ' min. Keep driving and check again after about 10 minutes.';
    } else if (run >= 10 && maxTemp < 75) {
      cls = 'bad'; label = 'Stays cold';
      text = 'Still only ' + Math.round(t) + ' °C after ' + run.toFixed(0) + ' min. A thermostat stuck open is likely.';
      detail = 'Check this on a steady drive rather than idling in cold weather. Code P0128 will usually be stored as well.';
    } else if (run >= 10 && t < 85) {
      cls = 'warn'; label = 'Running cool';
      text = 'At ' + Math.round(t) + ' °C after ' + run.toFixed(0) + ' min, a bit under the normal 85-95 °C.';
      detail = 'Cold weather and short trips can cause this. If it never gets to 85 on a long steady drive, replace the thermostat.';
    } else {
      cls = 'cold'; label = 'Warming up';
      text = 'Engine running for ' + run.toFixed(0) + ' min.';
    }
    coolVerdict = { cls: cls, label: label, text: text, detail: detail };
    renderHero();
  }
  function drawSpark() {
    var c = $('spark'), dpr = window.devicePixelRatio || 1;
    var w = c.clientWidth, ht = c.clientHeight;
    if (!w || !ht) return;
    c.width = Math.round(w * dpr); c.height = Math.round(ht * dpr);
    var g = c.getContext('2d');
    g.scale(dpr, dpr); g.clearRect(0, 0, w, ht);
    var pts = histFor(selected), isC = selected === 'coolant', lo = 0, hi = 110;
    if (!isC) {
      if (pts.length) {
        lo = Infinity; hi = -Infinity;
        pts.forEach(function (p) { if (p.v < lo) lo = p.v; if (p.v > hi) hi = p.v; });
        if (hi - lo < 1) { hi = lo + 1; }
        var pad = (hi - lo) * 0.15; lo -= pad; hi += pad;
      } else { lo = 0; hi = 1; }
    }
    var y = function (v) { return ht - 6 - ((v - lo) / (hi - lo)) * (ht - 12); };
    if (isC) {
      g.fillStyle = 'rgba(74,210,149,0.14)';
      g.fillRect(0, y(95), w, y(85) - y(95));
      g.fillStyle = '#8d9c99'; g.font = '11px system-ui, sans-serif'; g.textAlign = 'right';
      g.fillText('85-95 °C normal', w - 4, y(95) - 3);
    }
    if (pts.length < 2) return;
    var span = 15 * 60 * 1000, now = Date.now();
    g.beginPath();
    pts.forEach(function (p, i) {
      var x = w - ((now - p.t) / span) * w;
      if (i === 0) g.moveTo(x, y(p.v)); else g.lineTo(x, y(p.v));
    });
    g.strokeStyle = '#ffb020'; g.lineWidth = 2; g.lineJoin = 'round'; g.stroke();
    var last = pts[pts.length - 1];
    g.beginPath(); g.arc(w - ((now - last.t) / span) * w, y(last.v), 4, 0, Math.PI * 2);
    g.fillStyle = '#ffb020'; g.fill();
  }

  /* ---------- Bluetooth transport ---------- */
  function onNotify(value) {
    var text = decoder.decode(value);
    buf += text;
    if (buf.indexOf('>') >= 0 && pending) {
      var out = buf.replace(/>/g, '');
      buf = '';
      clearTimeout(pending.timer);
      var p = pending; pending = null;
      log('<', out.trim());
      p.resolve(out);
    }
  }
  function writeChunks(str) {
    var data = encoder.encode(str), i = 0;
    function next() {
      if (i >= data.length) return Promise.resolve();
      var part = data.slice(i, i + 20); i += 20;
      var view = new DataView(part.buffer, part.byteOffset, part.byteLength);
      var p = writeNoResp ? BleClient.writeWithoutResponse(deviceId, svcUuid, writeUuid, view)
                          : BleClient.write(deviceId, svcUuid, writeUuid, view);
      return p.then(next);
    }
    return next();
  }
  function demoReply(cmd) {
    var t = (Date.now() - demoT0) / 1000;
    var temp = Math.min(86, 20 + t * 1.2);
    var rpm = 760 + Math.sin(t) * 25;
    var rp = function (b) { return b.map(hex2).join(' '); };
    var m = {
      'ATRV': '13.8V',
      '0100': '41 00 BE 3F A8 13',
      '0120': '41 20 80 01 80 01',
      '0140': '41 40 40 00 00 00',
      '0160': '41 60 00 00 00 01',
      '0105': '41 05 ' + hex2(temp + 40),
      '010C': '41 0C ' + rp([Math.floor(rpm * 4 / 256), (rpm * 4) % 256]),
      '010D': '41 0D 00',
      '0104': '41 04 ' + hex2(30 + Math.sin(t) * 3),
      '010F': '41 0F 3C',
      '010B': '41 0B 65',
      '0110': '41 10 02 BC',
      '0111': '41 11 2F',
      '0123': '41 23 0A 8C',
      '0146': '41 46 3C',
      '0133': '41 33 65',
      '011F': '41 1F 00 3C',
      '0131': '41 31 00 64',
      '0142': '41 42 37 CF',
      '015C': '41 5C ' + hex2(Math.min(75, 20 + t * 0.8) + 40),
      '0101': '41 01 81 07 E5 00',
      '03': '43 01 01 28 00 00 00 00',
      '07': '47 00 00 00 00 00 00',
      '04': '44',
      'ATDPN': 'A5'
    };
    return m[cmd] !== undefined ? m[cmd] : 'OK';
  }
  function sendRaw(cmd, timeout) {
    log('>', cmd);
    if (demo) {
      return sleep(60).then(function () { var r = demoReply(cmd); log('<', r); return r; });
    }
    return new Promise(function (resolve, reject) {
      buf = '';
      var timer = setTimeout(function () { pending = null; reject(new Error('Timeout waiting for ' + cmd)); }, timeout);
      pending = { resolve: resolve, reject: reject, timer: timer };
      writeChunks(cmd + '\r').catch(function (e) { clearTimeout(timer); pending = null; reject(e); });
    });
  }
  function send(cmd, timeout) {
    var p = chain.then(function () { return sendRaw(cmd, timeout || 5000); });
    chain = p.catch(function () {});
    return p;
  }

  /* ---------- parsing ---------- */
  function lineBytes(line) {
    line = line.replace(/^[0-9A-Fa-f]:\s*/, '');
    if (/[^0-9A-Fa-f\s]/.test(line)) return null;
    var s = line.replace(/\s+/g, '');
    if (!s.length || s.length % 2) return null;
    return s.match(/../g).map(function (x) { return parseInt(x, 16); });
  }
  function responseLines(resp) {
    return resp.split(/[\r\n]+/).map(function (s) { return s.trim(); }).filter(Boolean);
  }
  function getPid(pid) {
    return send('01' + pid).then(function (resp) {
      var want = parseInt(pid, 16), ls = responseLines(resp);
      for (var i = 0; i < ls.length; i++) {
        var b = lineBytes(ls[i]);
        if (b && b[0] === 0x41 && b[1] === want) return b.slice(2);
      }
      return null;
    });
  }
  function getPidAll(pid) {
    return send('01' + pid).then(function (resp) {
      var want = parseInt(pid, 16), ls = responseLines(resp), out = [];
      for (var i = 0; i < ls.length; i++) {
        var b = lineBytes(ls[i]);
        if (b && b[0] === 0x41 && b[1] === want) out.push(b.slice(2));
      }
      return out;
    });
  }
  function dtcName(b1, b2) {
    return ['P', 'C', 'B', 'U'][b1 >> 6] + ((b1 >> 4) & 3) + (b1 & 15).toString(16).toUpperCase() + hex2(b2);
  }
  function parseDtcs(resp, mode) {
    var ls = responseLines(resp), isCan = protoNum >= 6, payloads = [], i, b;
    if (isCan) {
      var all = [];
      ls.forEach(function (l) { var x = lineBytes(l); if (x) all = all.concat(x); });
      var at = all.indexOf(mode);
      if (at >= 0) payloads.push(all.slice(at + 2));
    } else {
      for (i = 0; i < ls.length; i++) {
        b = lineBytes(ls[i]);
        if (b && b[0] === mode) payloads.push(b.slice(1));
      }
    }
    var out = [];
    payloads.forEach(function (p) {
      for (var j = 0; j + 1 < p.length; j += 2) {
        if (p[j] === 0 && p[j + 1] === 0) continue;
        var name = dtcName(p[j], p[j + 1]);
        if (out.indexOf(name) < 0) out.push(name);
      }
    });
    return out;
  }
  function detectSupported() {
    var bases = ['00', '20', '40', '60'], idx = 0;
    function step() {
      if (idx >= bases.length) return Promise.resolve();
      var base = bases[idx++], start = parseInt(base, 16);
      return getPidAll(base).then(function (all) {
        var b = [0, 0, 0, 0], ok = false;
        all.forEach(function (x) { if (x.length >= 4) { ok = true; for (var k = 0; k < 4; k++) b[k] |= x[k]; } });
        if (!ok) return;
        var mask = ((b[0] * 16777216) + (b[1] << 16) + (b[2] << 8) + b[3]);
        for (var i = 0; i < 32; i++) {
          if (Math.floor(mask / Math.pow(2, 31 - i)) % 2 === 1) supported[hex2(start + i + 1)] = true;
        }
        if (!(b[3] & 1)) { idx = bases.length; }
      }).then(step);
    }
    return step();
  }

  /* ---------- connection ---------- */
  function pickChars(services) {
    var skip = /^0000(1800|1801|180a)-/i, best = null;
    services.forEach(function (s) {
      if (best || skip.test(s.uuid)) return;
      var n = s.characteristics.filter(function (c) { return c.properties.notify || c.properties.indicate; })[0];
      var w = s.characteristics.filter(function (c) { return c.properties.write || c.properties.writeWithoutResponse; })[0];
      if (n && w) best = { svc: s.uuid, n: n.uuid, w: w.uuid, noResp: !w.properties.write && !!w.properties.writeWithoutResponse };
    });
    return Promise.resolve(best);
  }
  function initAdapter() {
    adapterInfo = {};
    var steps = ['ATZ', 'ATI', 'AT@1', 'AT@2', 'STI', 'STDI', 'ATE0', 'ATL0', 'ATS0', 'ATH0', 'ATSP0'], i = 0;
    function next() {
      if (i >= steps.length) return Promise.resolve();
      var c = steps[i++];
      return send(c, c === 'ATZ' ? 4000 : 3000).then(function (r) {
        if (c === 'ATI') adapterInfo.id = cleanReply(r, c);
        if (c === 'AT@1') adapterInfo.desc = cleanReply(r, c);
        if (c === 'AT@2') adapterInfo.serial = cleanReply(r, c);
        if (c === 'STI') adapterInfo.sti = cleanReply(r, c);
        if (c === 'STDI') adapterInfo.stdi = cleanReply(r, c);
      }).catch(function (e) { log('!', e.message); }).then(function () { return sleep(60); }).then(next);
    }
    return next().then(function () {
      setStatus('Finding car protocol…', 'busy');
      return send('0100', 15000);
    }).then(function () { return send('ATDP', 3000).then(function (r) { adapterInfo.proto = cleanReply(r, 'ATDP'); }).catch(function () {}); }).then(function () { showAdapterInfo(); return send('ATDPN', 3000); }).then(function (r) {
      var m = /A?([0-9A-C])/i.exec(r.replace(/[\r\n\s]/g, ''));
      protoNum = m ? parseInt(m[1], 16) : 0;
      log('i', 'Protocol number ' + protoNum);
      return detectSupported();
    }).then(function () {
      if (!Object.keys(supported).length) {
        log('i', 'Could not read supported list, trying all');
        PIDS.forEach(function (p) { supported[p.pid] = true; });
      }
      saveAdapterLog();
    });
  }
  function startSession() {
    running = true;
    vals = {}; hist = []; histories = {}; coolVerdict = null; engineStart = null; maxTemp = null;
    miss = {}; noDataCycles = 0; lastDataAt = Date.now();
    renderHero();
    startLog();
    $('btnConnect').hidden = true; $('btnDemo').hidden = true; $('btnDisc').hidden = false;
    $('btnRead').disabled = false; $('btnClear').disabled = false;
    setStatus(demo ? 'Demo data (not your car)' : 'Connected', 'on');
    try { if (navigator.wakeLock) navigator.wakeLock.request('screen').then(function (l) { wakeLock = l; }, function () {}); } catch (e) {}
    pollLoop();
  }
  function connect() {
    demo = false;
    logHead = []; logLines = []; logCut = false; $('log').textContent = '';
    setStatus('Choose your adapter…', 'busy');
    BleClient.initialize({ androidNeverForLocation: true }).then(function () {
      return BleClient.requestDevice({});
    }).then(function (d) {
      deviceId = d.deviceId;
      log('i', 'Selected ' + (d.name || d.deviceId));
      setStatus('Connecting…', 'busy');
      return BleClient.connect(deviceId, onDisconnected);
    }).then(function () {
      return BleClient.getServices(deviceId);
    }).then(function (services) {
      log('i', 'Services: ' + services.map(function (s) { return s.uuid; }).join(', '));
      return pickChars(services);
    }).then(function (best) {
      if (!best) throw new Error('No readable/writable characteristic found on this device. Make sure you picked the vLinker.');
      svcUuid = best.svc; notifyUuid = best.n; writeUuid = best.w; writeNoResp = best.noResp;
      log('i', 'Using service ' + svcUuid + ', notify ' + notifyUuid + ', write ' + writeUuid + (writeNoResp ? ' (no response)' : ''));
      return BleClient.startNotifications(deviceId, svcUuid, notifyUuid, onNotify);
    }).then(function () {
      setStatus('Starting adapter…', 'busy');
      return initAdapter();
    }).then(function () {
      startSession();
    }).catch(function (e) {
      var msg = (e && (e.message || e.errorMessage)) || String(e);
      log('!', msg);
      cleanup();
      setStatus('Not connected', '');
      showBanner('<strong>Could not connect.</strong> ' + msg + ' If the engine is off, turn the ignition on first. See the Adapter log tab for details.');
    });
  }
  function startDemo() {
    demo = true; demoT0 = Date.now();
    showBanner('<strong>Demo mode.</strong> These numbers are simulated so you can see the layout. Connect the adapter to see your car.');
    protoNum = 5;
    supported = {};
    PIDS.forEach(function (p) { supported[p.pid] = true; });
    startSession();
  }
  function cleanup() {
    running = false;
    if (recording) stopLog();
    try { if (deviceId && !demo) BleClient.disconnect(deviceId).catch(function () {}); } catch (e) {}
    try { if (wakeLock) wakeLock.release(); } catch (e) {}
    wakeLock = null;
    if (pending) { clearTimeout(pending.timer); pending.reject(new Error('Disconnected')); pending = null; }
    $('btnConnect').hidden = false; $('btnDemo').hidden = false; $('btnDisc').hidden = true;
    $('btnRead').disabled = true; $('btnClear').disabled = true;
  }
  function onDisconnected() {
    if (!running) return;
    log('!', 'Adapter disconnected');
    cleanup();
    setStatus('Disconnected', '');
    showBanner('<strong>Adapter disconnected.</strong> Check it is still plugged in and tap Connect adapter to reconnect.');
  }
  function disconnect() {
    cleanup(); demo = false;
    setStatus('Not connected', '');
    showBanner('');
  }

  /* ---------- polling ---------- */
  function afterCycle(list, seen) {
    var got = Object.keys(seen).length;
    if (got) {
      lastDataAt = Date.now();
      if (noDataCycles >= 3 && !demo) setStatus('Connected', 'on');
      noDataCycles = 0;
      list.forEach(function (p) {
        if (seen[p.pid]) { miss[p.pid] = 0; return; }
        miss[p.pid] = (miss[p.pid] || 0) + 1;
        if (miss[p.pid] >= 3 && supported[p.pid]) {
          delete supported[p.pid];
          log('i', 'The car does not answer ' + p.pid + ', so the app has stopped asking for it');
        }
      });
    } else {
      noDataCycles++;
      if (noDataCycles === 3 && !demo) setStatus('Car not responding. Is the ignition on?', 'busy');
    }
  }
  function pollLoop() {
    var fails = 0;
    (function cycle() {
      if (!running) return;
      var list = PIDS.filter(function (p) { return supported[p.pid]; }), i = 0, seen = {};
      function one() {
        if (!running) return Promise.resolve();
        if (i >= list.length) return Promise.resolve();
        var p = list[i++];
        return getPid(p.pid).then(function (b) {
          if (b && b.length) {
            var v = p.dec(b);
            seen[p.pid] = true;
            setVal(p.key, v, p.d);
          }
        }).then(one);
      }
      one().then(function () {
        afterCycle(list, seen);
        return send('ATRV', 3000).then(function (r) {
          var m = /([0-9]+\.?[0-9]*)\s*V/i.exec(r);
          if (m) setVal('volt', parseFloat(m[1]), 1);
        });
      }).then(function () { fails = 0; return sleep(noDataCycles >= 3 ? 1500 : (demo ? 700 : 150)); })
        .catch(function (e) {
          fails++;
          log('!', e.message);
          if (fails >= 6 && running) {
            cleanup(); setStatus('Lost connection', '');
            showBanner('<strong>Lost contact with the adapter.</strong> Tap Connect adapter to start again.');
          }
          return sleep(500);
        }).then(cycle);
    })();
  }

  /* ---------- fault codes ---------- */
  function renderCodes(stored, pending, milText) {
    var box = $('codes');
    box.innerHTML = '';
    $('mil').textContent = milText || '';
    function add(name, kind) {
      var d = document.createElement('div'); d.className = 'code';
      var k = document.createElement('div'); k.className = 'kind'; k.textContent = kind;
      var b = document.createElement('b'); b.textContent = name;
      var s = document.createElement('span');
      var kindText = name.charAt(0) === 'P' && (name.charAt(1) === '1' || name.charAt(1) === '3')
        ? 'BMW-specific code, not in the built-in list.'
        : 'Not in the built-in list.';
      s.textContent = DTC_INFO[name] || kindText;
      var q = encodeURIComponent(name + ' BMW E46 330d M57');
      var l = document.createElement('a');
      l.href = 'https://www.google.com/search?q=' + q;
      l.target = '_blank'; l.rel = 'noopener';
      l.textContent = 'Search this code online';
      l.className = 'lookup';
      d.appendChild(k); d.appendChild(b); d.appendChild(s); d.appendChild(l);
      box.appendChild(d);
    }
    stored.forEach(function (n) { add(n, 'Stored'); });
    pending.forEach(function (n) { add(n, 'Pending'); });
    if (!stored.length && !pending.length) {
      var e = document.createElement('div'); e.className = 'banner'; e.textContent = 'No engine fault codes stored.';
      box.appendChild(e);
    }
  }
  function readCodes() {
    $('btnRead').disabled = true;
    var stored = [], pend = [], mil = '';
    send('0101').then(function (r) {
      var ls = responseLines(r);
      for (var i = 0; i < ls.length; i++) {
        var b = lineBytes(ls[i]);
        if (b && b[0] === 0x41 && b[1] === 0x01) { mil = 'Warning light: ' + ((b[2] & 0x80) ? 'on' : 'off') + '. Codes reported by the engine ECU: ' + (b[2] & 0x7f) + '.'; break; }
      }
      return send('03', 8000);
    }).then(function (r) { stored = parseDtcs(r, 0x43); return send('07', 8000); })
      .then(function (r) { pend = parseDtcs(r, 0x47).filter(function (n) { return stored.indexOf(n) < 0; }); renderCodes(stored, pend, mil); lastRead = { stored: stored, pend: pend }; addCodeEntry('read', stored, pend); })
      .catch(function (e) { log('!', e.message); $('mil').textContent = 'Could not read codes: ' + e.message; })
      .then(function () { $('btnRead').disabled = !running; });
  }
  function clearCodes() {
    $('confirmBox').hidden = true;
    send('04', 8000).then(function (r) {
      $('mil').textContent = /44/.test(r) ? 'Codes cleared. Tap Read codes to check what comes back.' : 'The car did not confirm the clear. Reply was: ' + r.trim();
      $('codes').innerHTML = '';
      if (/44/.test(r)) { addCodeEntry('cleared', lastRead ? lastRead.stored : null, lastRead ? lastRead.pend : null); lastRead = null; }
    }).catch(function (e) { $('mil').textContent = 'Clear failed: ' + e.message; });
  }

  /* ---------- code history ---------- */
  var codeLog = [], lastRead = null;
  function loadCodeLog() {
    try { var s = localStorage.getItem('e46codes'); if (s) { var a = JSON.parse(s); if (a && a.length) codeLog = a; } } catch (e) {}
  }
  function saveCodeLog() {
    try { localStorage.setItem('e46codes', JSON.stringify(codeLog.filter(function (x) { return !x.demo; }))); } catch (e) {}
  }
  function addCodeEntry(kind, stored, pend) {
    codeLog.push({ t: Date.now(), kind: kind, stored: stored, pend: pend, demo: demo });
    if (codeLog.length > 50) codeLog.shift();
    saveCodeLog(); renderCodeLog();
  }
  function entryText(en) {
    var when = stamp(new Date(en.t)).slice(0, 16);
    var parts = [];
    function list(arr, label) {
      (arr || []).forEach(function (n) { parts.push(n + ' (' + label + ')' + (DTC_INFO[n] ? ' ' + DTC_INFO[n] : '')); });
    }
    list(en.stored, 'stored'); list(en.pend, 'pending');
    var what;
    if (en.kind === 'cleared') {
      what = en.stored === null ? 'Codes cleared (none were read first)' : 'Codes cleared. Before clearing: ' + (parts.length ? parts.join('; ') : 'none');
    } else {
      what = 'Read: ' + (parts.length ? parts.join('; ') : 'no fault codes');
    }
    return when + (en.demo ? ' (demo)' : '') + '  ' + what;
  }
  function renderCodeLog() {
    var wrap = $('codeHistory'), box = $('codeHistList');
    wrap.hidden = !codeLog.length;
    box.innerHTML = '';
    codeLog.slice().reverse().forEach(function (en) {
      var d = document.createElement('div'); d.className = 'dcard';
      var t = document.createElement('div'); t.className = 'l'; t.textContent = entryText(en);
      d.appendChild(t); box.appendChild(d);
    });
  }
  function copyCodeLog() {
    var text = codeLog.slice().reverse().map(entryText).join('\n');
    try {
      navigator.clipboard.writeText(text).then(function () { $('histMsg').textContent = 'Copied. Paste it into a message.'; },
        function () { $('histMsg').textContent = 'Copy was blocked on this phone.'; });
    } catch (e) { $('histMsg').textContent = 'Copy was blocked on this phone.'; }
  }

  /* ---------- health report ---------- */
  function seriesOf(rows, key) { return rows.map(function (r) { return r.v[key]; }).filter(function (v) { return v !== undefined; }); }
  function sorted(a) { return a.slice().sort(function (x, y) { return x - y; }); }
  function pct(a, p) { if (!a.length) return null; var s = sorted(a); return s[Math.min(s.length - 1, Math.floor(p * (s.length - 1) + 0.5))]; }
  function median(a) { return pct(a, 0.5); }
  function maxOf(a) { return a.length ? Math.max.apply(null, a) : null; }
  function spanMin(rows) { return rows.length ? (rows[rows.length - 1].t - rows[0].t) / 60000 : 0; }
  function pickDrive() {
    for (var i = drives.length - 1; i >= 0; i--) { if (drives[i].rows.length >= 20) return i; }
    return -1;
  }
  function prevDrives(idx) {
    var out = [];
    for (var i = idx - 1; i >= 0 && out.length < 4; i--) { if (drives[i].rows.length >= 20 && !drives[i].demo) out.push(drives[i]); }
    return out;
  }
  function chkWarm(rows, prev) {
    var T = 'Warm-up and thermostat', c = seriesOf(rows, 'coolant'), mins = spanMin(rows);
    if (!c.length) return { level: 'none', title: T, text: 'No coolant readings in this drive.' };
    var mx = maxOf(c), amb = median(seriesOf(rows, 'ambient'));
    var cold = amb !== null && amb < 8 ? ' It was ' + Math.round(amb) + ' °C outside, which slows warm-up, but not by this much.' : '';
    var hist = prev.map(function (d) { var m = maxOf(seriesOf(d.rows, 'coolant')); return m === null ? null : Math.round(m); }).filter(function (x) { return x !== null; });
    var trend = hist.length ? ' Highest coolant in earlier drives: ' + hist.join(', ') + ' °C.' : '';
    if (mx >= 105) return { level: 'bad', title: T, text: 'Coolant reached ' + Math.round(mx) + ' °C. That is too hot. Stop and let it cool, then check the coolant level and the cooling fan before driving again.' + trend };
    if (mx >= 85) return { level: 'ok', title: T, text: 'Reached ' + Math.round(mx) + ' °C. Normal working temperature is about 85 to 95 °C.' + trend };
    if (mins < 6) return { level: 'none', title: T, text: 'This drive was only ' + mins.toFixed(0) + ' min. The engine needs about 10 minutes of driving to judge the thermostat.' };
    if (mx < 70 && mins >= 8) return { level: 'bad', title: T, text: 'The engine only reached ' + Math.round(mx) + ' °C in ' + mins.toFixed(0) + ' min, including faster driving. This points to a thermostat stuck open. Replace it, and check the coolant level at the same time.' + cold + trend };
    return { level: 'watch', title: T, text: 'Reached ' + Math.round(mx) + ' °C in ' + mins.toFixed(0) + ' min, a bit under the normal 85 to 95 °C. Cold weather and short drives can cause this. If it stays low on a long steady drive, the thermostat needs replacing.' + trend };
  }
  function chkCharge(rows, prev) {
    var T = 'Battery and charging';
    var run = rows.filter(function (r) { return r.v.rpm > 500 && r.v.volt !== undefined; }).map(function (r) { return r.v.volt; });
    if (run.length < 10) return { level: 'none', title: T, text: 'Not enough readings with the engine running.' };
    var m = median(run);
    var hist = prev.map(function (d) { var v = median(d.rows.filter(function (r) { return r.v.rpm > 500 && r.v.volt !== undefined; }).map(function (r) { return r.v.volt; })); return v === null ? null : v.toFixed(1); }).filter(function (x) { return x !== null; });
    var trend = hist.length ? ' Earlier drives: ' + hist.join(', ') + ' V.' : '';
    if (m < 13.2) return { level: 'bad', title: T, text: 'Charging voltage with the engine running is ' + m.toFixed(1) + ' V, which is low. Check the alternator, the drive belt and the battery connections, and have the battery tested.' + trend };
    if (m < 13.7) return { level: 'watch', title: T, text: 'Charging voltage is ' + m.toFixed(1) + ' V, a little low. The normal range is about 13.8 to 14.5 V. Keep an eye on it and have the battery and alternator tested.' + trend };
    if (m > 14.9) return { level: 'bad', title: T, text: 'Charging voltage is ' + m.toFixed(1) + ' V, which is too high and can damage the battery. The alternator regulator may be faulty.' + trend };
    return { level: 'ok', title: T, text: 'Charging voltage is ' + m.toFixed(1) + ' V with the engine running, which is healthy.' + trend };
  }
  function chkIdle(rows) {
    var T = 'Idle smoothness';
    var idle = rows.filter(function (r) { return r.v.speed === 0 && r.v.rpm >= 500 && r.v.rpm <= 1100; }).map(function (r) { return r.v.rpm; });
    if (idle.length < 10) return { level: 'none', title: T, text: 'Not enough time idling in this drive to judge it.' };
    var med = median(idle), spread = pct(idle, 0.9) - pct(idle, 0.1);
    if (spread > 200) return { level: 'bad', title: T, text: 'Idle speed is unsteady (typically ' + Math.round(med) + ' rpm, swinging by about ' + Math.round(spread) + ' rpm). Look at the EGR valve, injectors and air leaks in the intake.' };
    if (spread > 100) return { level: 'watch', title: T, text: 'Idle speed varies a little more than expected (typically ' + Math.round(med) + ' rpm, swinging by about ' + Math.round(spread) + ' rpm). Worth watching. A sticky EGR valve or dirty air flow meter are common causes.' };
    return { level: 'ok', title: T, text: 'Idle is steady at about ' + Math.round(med) + ' rpm.' };
  }
  function chkAir(rows) {
    var T = 'Air flow at idle';
    var idle = rows.filter(function (r) { return r.v.speed === 0 && r.v.rpm >= 600 && r.v.rpm <= 1000 && r.v.maf !== undefined; });
    if (idle.length < 10) return { level: 'none', title: T, text: 'Not enough idling with air flow readings to judge it.' };
    var maf = median(idle.map(function (r) { return r.v.maf; })), rpm = median(idle.map(function (r) { return r.v.rpm; }));
    var ratio = maf / (rpm * 0.027);
    if (ratio < 0.45) return { level: 'bad', title: T, text: 'Air flow at idle is ' + maf.toFixed(1) + ' g/s, well under the ' + (rpm * 0.027).toFixed(0) + ' g/s I would expect for this engine. Suspect a dirty or failing air flow meter, an intake leak, or an EGR valve stuck open.' };
    if (ratio < 0.6) return { level: 'watch', title: T, text: 'Air flow at idle is ' + maf.toFixed(1) + ' g/s, lower than the roughly ' + (rpm * 0.027).toFixed(0) + ' g/s I would expect. An EGR valve that stays open or a tired air flow meter can cause this.' };
    return { level: 'ok', title: T, text: 'Air flow at idle is ' + maf.toFixed(1) + ' g/s, in line with what this engine should draw.' };
  }
  function chkBoost(rows) {
    var T = 'Turbo boost under load';
    var full = rows.filter(function (r) { return r.v.load >= 85 && r.v.rpm >= 1800 && r.v.map !== undefined; });
    if (full.length < 2) return { level: 'none', title: T, text: 'No hard acceleration in this drive. A firm pull in a gear, only where it is safe and legal, gives the turbo a proper test.' };
    var peak = maxOf(full.map(function (r) { return r.v.map; }));
    var baro = median(seriesOf(rows, 'baro')); if (baro === null) baro = 101;
    var bar = ((peak - baro) / 100).toFixed(1);
    if (peak < 170) return { level: 'bad', title: T, text: 'Peak manifold pressure at full load was only ' + Math.round(peak) + ' kPa (about ' + bar + ' bar of boost). That is low. Check the boost hoses and intercooler for leaks and the turbo actuator.' };
    if (peak < 200) return { level: 'watch', title: T, text: 'Peak manifold pressure at full load was ' + Math.round(peak) + ' kPa (about ' + bar + ' bar of boost), a little low. Check the boost pipes and clamps for leaks.' };
    if (peak > 300) return { level: 'watch', title: T, text: 'Peak manifold pressure was ' + Math.round(peak) + ' kPa (about ' + bar + ' bar), which is high. Have the turbo control checked.' };
    return { level: 'ok', title: T, text: 'Peak manifold pressure at full load was ' + Math.round(peak) + ' kPa (about ' + bar + ' bar of boost), which looks healthy.' };
  }
  function chkIat(rows) {
    var T = 'Intake air temperature sensor';
    var s = seriesOf(rows, 'iat');
    if (s.length < 40 || spanMin(rows) < 5) return { level: 'none', title: T, text: 'Not enough readings to judge the sensor.' };
    if (maxOf(s) - Math.min.apply(null, s) <= 1) return { level: 'watch', title: T, text: 'The intake air temperature stays at about ' + Math.round(median(s)) + ' °C for the whole drive, which cannot be right. The sensor or its wiring may be faulty. It is a small job but can upset how the engine runs.' };
    return { level: 'ok', title: T, text: 'The intake air temperature changes as expected.' };
  }
  function chkLink(rows) {
    var T = 'Adapter connection';
    var gaps = 0, longest = 0;
    for (var i = 1; i < rows.length; i++) { var g = (rows[i].t - rows[i - 1].t) / 1000; if (g > 20) { gaps++; if (g > longest) longest = g; } }
    if (gaps) return { level: 'watch', title: T, text: 'Readings stopped ' + gaps + (gaps === 1 ? ' time' : ' times') + ' (longest ' + Math.round(longest) + ' s). Make sure the adapter is pushed fully into the socket, and that the phone is not putting the app to sleep.' };
    return { level: 'ok', title: T, text: 'No gaps in the readings.' };
  }
  function chkCodes() {
    var T = 'Fault codes';
    var last = null;
    for (var i = codeLog.length - 1; i >= 0; i--) { if (codeLog[i].kind === 'read' && !codeLog[i].demo) { last = codeLog[i]; break; } }
    if (!last) return { level: 'none', title: T, text: 'No fault codes have been read yet. Open the Fault codes tab and tap Read codes.' };
    var when = stamp(new Date(last.t)).slice(0, 16);
    var names = (last.stored || []).concat(last.pend || []);
    if (!names.length) return { level: 'ok', title: T, text: 'No fault codes at the last read (' + when + ').' };
    return { level: 'bad', title: T, text: 'At the last read (' + when + '): ' + names.map(function (n) { return n + (DTC_INFO[n] ? ' (' + DTC_INFO[n] + ')' : ''); }).join('; ') + '.' };
  }
  function renderHealth() {
    var box = $('healthList'), info = $('healthFor');
    box.innerHTML = '';
    var idx = pickDrive();
    var results = [];
    if (idx < 0) {
      info.textContent = 'No drive with enough data yet. Drive for a few minutes with the app connected and the report appears here.';
      results.push(chkCodes());
    } else {
      var d = drives[idx], rows = d.rows, prev = prevDrives(idx);
      info.textContent = 'Based on the drive of ' + stamp(new Date(d.start)).slice(0, 16) + ' (' + spanMin(rows).toFixed(0) + ' min' + (d.demo ? ', demo data' : '') + (d === cur ? ', still recording' : '') + ')' + (prev.length ? ' and ' + prev.length + ' earlier drive' + (prev.length === 1 ? '' : 's') + ' for comparison.' : '.');
      results = [chkCodes(), chkWarm(rows, prev), chkCharge(rows, prev), chkIdle(rows), chkAir(rows), chkBoost(rows), chkIat(rows), chkLink(rows)];
    }
    var bad = results.filter(function (r) { return r.level === 'bad'; }), watch = results.filter(function (r) { return r.level === 'watch'; });
    var sum = document.createElement('div'); sum.className = 'dcard';
    var sh = document.createElement('h3'); sh.textContent = 'Summary'; sum.appendChild(sh);
    if (!bad.length && !watch.length) addLine(sum, 'l', results.some(function (r) { return r.level === 'ok'; }) ? 'Nothing needs attention from this drive.' : 'Not enough data yet.');
    bad.forEach(function (r) { addLine(sum, 'l', 'Needs fixing: ' + r.title); });
    watch.forEach(function (r) { addLine(sum, 'l', 'Keep an eye on: ' + r.title); });
    box.appendChild(sum);
    var LABEL = { ok: 'OK', watch: 'Watch', bad: 'Fix', none: 'No data' }, CHIP = { ok: 'ok', watch: 'warn', bad: 'bad', none: '' };
    results.forEach(function (r) {
      var c = document.createElement('div'); c.className = 'dcard';
      var top = document.createElement('div'); top.className = 'row';
      var t = document.createElement('h3'); t.textContent = r.title;
      var chip = document.createElement('span'); chip.className = 'chip ' + CHIP[r.level]; chip.textContent = LABEL[r.level];
      top.appendChild(t); top.appendChild(chip); c.appendChild(top);
      addLine(c, 'l', r.text);
      box.appendChild(c);
    });
  }

  /* ---------- drive log ---------- */
  var SPEED_CAP = 70, MAX_DRIVES = 12, MAX_ROWS = 15000, MAX_DRIVE_ROWS = 7200;
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function stamp(d) {
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()) + ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes()) + ':' + pad2(d.getSeconds());
  }
  function fileStamp(d) {
    return d.getFullYear() + pad2(d.getMonth() + 1) + pad2(d.getDate()) + '-' + pad2(d.getHours()) + pad2(d.getMinutes());
  }
  function totalRows() { return drives.reduce(function (n, d) { return n + d.rows.length; }, 0); }
  function trimDrives() {
    while (drives.length > 1 && (drives.length > MAX_DRIVES || totalRows() > MAX_ROWS)) {
      var i = drives[0] === cur ? 1 : 0;
      drives.splice(i, 1);
    }
  }
  function saveLog() {
    trimDrives();
    try {
      var keep = drives.filter(function (d) { return !d.demo && d.rows.length; });
      localStorage.setItem('e46drives', JSON.stringify(keep));
    } catch (e) {}
  }
  function loadLog() {
    try {
      var s = localStorage.getItem('e46drives');
      if (s) {
        var arr = JSON.parse(s);
        if (arr && arr.length) {
          drives = arr.filter(function (d) { return d && d.rows && d.rows.length; });
          var changed = false;
          drives.forEach(function (d) {
            if (d.u === 'mph') return;
            d.rows.forEach(function (r) {
              if (r.v.speed !== undefined) r.v.speed = Math.min(SPEED_CAP, r.v.speed * 0.621371);
            });
            d.u = 'mph'; changed = true;
          });
          if (changed) saveLog();
        }
      }
    } catch (e) {}
  }
  function startLog() {
    cur = { start: Date.now(), demo: demo, u: 'mph', rows: [] };
    drives.push(cur); trimDrives();
    recording = true;
    clearInterval(logTimer);
    logTimer = setInterval(sampleLog, 3000);
    renderDrive();
  }
  function stopLog() {
    recording = false; clearInterval(logTimer); logTimer = null;
    if (cur && !cur.rows.length) drives = drives.filter(function (d) { return d !== cur; });
    cur = null;
    saveLog(); renderDrive();
  }
  function sampleLog() {
    if (!running || !cur) return;
    if (Date.now() - lastDataAt > 5000) return;
    var row = { t: Date.now(), v: {} }, any = false;
    TILE_ORDER.forEach(function (k) { if (vals[k] !== undefined) { row.v[k] = vals[k]; any = true; } });
    if (!any) return;
    if (row.v.speed !== undefined && row.v.speed > SPEED_CAP) row.v.speed = SPEED_CAP;
    cur.rows.push(row);
    if (cur.rows.length > MAX_DRIVE_ROWS) cur.rows.shift();
    if (Date.now() - logSaveAt > 30000) { logSaveAt = Date.now(); saveLog(); }
    if (!$('pDrive').hidden) renderDrive();
  }
  function buildCsv(list) {
    var head = ['drive', 'time', 'elapsed_s'].concat(TILE_ORDER.map(function (k) { return k + '_' + META[k].unit; }));
    var lines = [head.join(',')];
    list.forEach(function (d, i) {
      var t0 = d.rows.length ? d.rows[0].t : 0;
      d.rows.forEach(function (r) {
        var cells = [i + 1, stamp(new Date(r.t)), Math.round((r.t - t0) / 1000)];
        TILE_ORDER.forEach(function (k) { cells.push(r.v[k] === undefined ? '' : r.v[k].toFixed(META[k].d === 0 ? 0 : 1)); });
        lines.push(cells.join(','));
      });
    });
    return lines.join('\n');
  }
  function colStats(rows, key) {
    var first = null, last = null, max = -Infinity, n = 0;
    rows.forEach(function (r) {
      var v = r.v[key];
      if (v === undefined) return;
      if (first === null) first = v;
      last = v; n++;
      if (v > max) max = v;
    });
    return n ? { first: first, last: last, max: max } : null;
  }
  function driveLines(d) {
    var rows = d.rows, out = [];
    if (!rows.length) return ['Waiting for the first sample.'];
    var mins = (rows[rows.length - 1].t - rows[0].t) / 60000;
    out.push(rows.length + ' samples over ' + mins.toFixed(1) + ' min.');
    var c = colStats(rows, 'coolant');
    if (c) {
      var t80 = null;
      for (var i = 0; i < rows.length; i++) { if (rows[i].v.coolant >= 80) { t80 = (rows[i].t - rows[0].t) / 60000; break; } }
      out.push('Coolant ' + Math.round(c.first) + ' to ' + Math.round(c.last) + ' °C, highest ' + Math.round(c.max) + ' °C. ' + (t80 === null ? 'Never reached 80 °C.' : 'Reached 80 °C after ' + t80.toFixed(1) + ' min.'));
    }
    var sp = colStats(rows, 'speed');
    if (sp) out.push('Top speed ' + Math.round(sp.max) + ' mph.');
    return out;
  }
  function withRows() { return drives.filter(function (d) { return d.rows.length; }); }
  function driveMsg(t) { $('driveMsg').textContent = t; }
  function renderDrive() {
    var box = $('driveList');
    box.innerHTML = '';
    var list = withRows();
    $('btnShareAll').disabled = !list.length;
    $('btnClearAll').disabled = !drives.some(function (d) { return d !== cur; });
    if (!drives.length) {
      var e = document.createElement('div'); e.className = 'banner';
      e.textContent = 'No drives recorded yet. The app starts recording as soon as it connects to the car, and keeps your last ' + MAX_DRIVES + ' drives.';
      box.appendChild(e);
      return;
    }
    drives.slice().reverse().forEach(function (d) {
      var card = document.createElement('div'); card.className = 'dcard';
      var t = document.createElement('h3');
      t.textContent = stamp(new Date(d.start)).slice(0, 16) + (d === cur ? ' (recording)' : '') + (d.demo ? ' (demo)' : '');
      card.appendChild(t);
      driveLines(d).forEach(function (l) { addLine(card, 'l', l); });
      var row = document.createElement('div'); row.className = 'row';
      var bShare = document.createElement('button'); bShare.type = 'button'; bShare.textContent = 'Share'; bShare.disabled = !d.rows.length;
      bShare.addEventListener('click', function () { shareDrives([d]); });
      var bCopy = document.createElement('button'); bCopy.type = 'button'; bCopy.textContent = 'Copy CSV'; bCopy.disabled = !d.rows.length;
      bCopy.addEventListener('click', function () { copyDrives([d]); });
      row.appendChild(bShare); row.appendChild(bCopy);
      if (d !== cur) {
        var bDel = document.createElement('button'); bDel.type = 'button'; bDel.textContent = 'Delete';
        bDel.addEventListener('click', function () { drives = drives.filter(function (x) { return x !== d; }); saveLog(); renderDrive(); });
        row.appendChild(bDel);
      }
      card.appendChild(row);
      box.appendChild(card);
    });
  }
  function copyDrives(list) {
    var csv = buildCsv(list), n = list.reduce(function (a, d) { return a + d.rows.length; }, 0);
    try {
      navigator.clipboard.writeText(csv).then(function () { driveMsg('Copied ' + n + ' rows. Paste them into a message or note.'); },
        function () { driveMsg('Copy was blocked. Use Share instead.'); });
    } catch (e) { driveMsg('Copy was blocked. Use Share instead.'); }
  }
  function shareDrives(list) {
    list = list.filter(function (d) { return d.rows.length; });
    if (!list.length) return;
    var name = list.length === 1 ? 'e46-drive-' + fileStamp(new Date(list[0].start)) + '.csv' : 'e46-drives-' + list.length + '-' + fileStamp(new Date()) + '.csv';
    driveMsg('Preparing file…');
    Filesystem.writeFile({ path: name, data: buildCsv(list), directory: Directory.Cache, encoding: Encoding.UTF8 }).then(function (r) {
      return Share.share({ title: 'E46 drive log', text: 'E46 330d drive log', url: r.uri, dialogTitle: 'Send drive log' });
    }).then(function () { driveMsg(''); }).catch(function (e) {
      var m = (e && (e.message || e.errorMessage)) || String(e);
      if (/cancel/i.test(m)) { driveMsg(''); return; }
      log('!', 'Share failed: ' + m);
      driveMsg('Sharing failed (' + m + '). Use Copy CSV instead.');
    });
  }

  /* ---------- UI wiring ---------- */
  var TABS = { faults: ['tabFaults', 'pFaults'], health: ['tabHealth', 'pHealth'], drive: ['tabDrive', 'pDrive'], log: ['tabLog', 'pLog'] };
  function selectTab(which) {
    Object.keys(TABS).forEach(function (k) {
      var on = k === which;
      $(TABS[k][0]).setAttribute('aria-selected', on ? 'true' : 'false');
      $(TABS[k][1]).hidden = !on;
    });
    if (which === 'drive') renderDrive();
    if (which === 'health') renderHealth();
  }
  $('tabFaults').addEventListener('click', function () { selectTab('faults'); });
  $('tabLog').addEventListener('click', function () { selectTab('log'); });
  $('tabDrive').addEventListener('click', function () { selectTab('drive'); });
  $('tabHealth').addEventListener('click', function () { selectTab('health'); });
  $('btnHistCopy').addEventListener('click', copyCodeLog);
  $('btnHistClear').addEventListener('click', function () { codeLog = []; saveCodeLog(); $('histMsg').textContent = ''; renderCodeLog(); });
  $('btnShareAll').addEventListener('click', function () { shareDrives(withRows()); });
  $('btnClearAll').addEventListener('click', function () { drives = drives.filter(function (d) { return d === cur; }); saveLog(); driveMsg(''); renderDrive(); });
  $('btnConnect').addEventListener('click', connect);
  $('btnDemo').addEventListener('click', startDemo);
  $('btnDisc').addEventListener('click', disconnect);
  $('btnRead').addEventListener('click', readCodes);
  $('btnClear').addEventListener('click', function () { $('confirmBox').hidden = false; });
  $('btnClearNo').addEventListener('click', function () { $('confirmBox').hidden = true; });
  $('btnClearYes').addEventListener('click', clearCodes);
  $('btnWipe').addEventListener('click', function () { logHead = []; logLines = []; logCut = false; $('log').textContent = ''; });
  $('btnCopy').addEventListener('click', function () {
    var text = (adapterInfo.id ? 'Adapter: ' + adapterInfo.id + (adapterInfo.desc ? ' / ' + adapterInfo.desc : '') + (adapterInfo.proto ? ' / protocol ' + adapterInfo.proto : '') + (adapterInfo.serial ? ' / id ' + adapterInfo.serial : '') + (adapterInfo.sti !== undefined ? ' / STI ' + adapterInfo.sti : '') + '\n' : '') + logText();
    var fallback = function () {
      var r = document.createRange(); r.selectNodeContents($('log'));
      var s = window.getSelection(); s.removeAllRanges(); s.addRange(r);
    };
    try { navigator.clipboard.writeText(text).then(function () { $('btnCopy').textContent = 'Copied'; setTimeout(function () { $('btnCopy').textContent = 'Copy log'; }, 1500); }, fallback); } catch (e) { fallback(); }
  });
  window.addEventListener('resize', drawSpark);

  try { var saved = localStorage.getItem('e46sel'); if (saved && META[saved]) selected = saved; } catch (e) {}
  loadLog();
  loadAdapterLog();
  loadCodeLog();
  renderCodeLog();
  buildTiles();
  renderHero();
  renderDrive();
})();
