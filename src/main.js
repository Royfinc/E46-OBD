import { BleClient } from '@capacitor-community/bluetooth-le';

(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };

  var PIDS = [
    { pid: '05', key: 'coolant', label: 'Coolant', unit: '°C', dec: function (b) { return b[0] - 40; }, d: 0 },
    { pid: '0C', key: 'rpm', label: 'Engine speed', unit: 'rpm', dec: function (b) { return (b[0] * 256 + b[1]) / 4; }, d: 0 },
    { pid: '0D', key: 'speed', label: 'Speed', unit: 'km/h', dec: function (b) { return b[0]; }, d: 0 },
    { pid: '04', key: 'load', label: 'Engine load', unit: '%', dec: function (b) { return b[0] * 100 / 255; }, d: 0 },
    { pid: '0F', key: 'iat', label: 'Intake air', unit: '°C', dec: function (b) { return b[0] - 40; }, d: 0 },
    { pid: '0B', key: 'map', label: 'Manifold pressure', unit: 'kPa', dec: function (b) { return b[0]; }, d: 0 },
    { pid: '10', key: 'maf', label: 'Air flow', unit: 'g/s', dec: function (b) { return (b[0] * 256 + b[1]) / 100; }, d: 1 },
    { pid: '11', key: 'throttle', label: 'Throttle', unit: '%', dec: function (b) { return b[0] * 100 / 255; }, d: 0 },
    { pid: '23', key: 'rail', label: 'Fuel rail', unit: 'kPa', dec: function (b) { return (b[0] * 256 + b[1]) * 10; }, d: 0 },
    { pid: '5C', key: 'oil', label: 'Oil temp', unit: '°C', dec: function (b) { return b[0] - 40; }, d: 0 }
  ];

  var DTC_INFO = {
    P0128: 'Coolant below thermostat regulating temperature (thermostat stuck open is the usual cause)',
    P0100: 'Mass air flow circuit fault',
    P0101: 'Mass air flow out of range',
    P0105: 'Manifold pressure circuit fault',
    P0110: 'Intake air temperature circuit fault',
    P0115: 'Coolant temperature sensor circuit fault',
    P0116: 'Coolant temperature sensor out of range',
    P0117: 'Coolant temperature sensor circuit low',
    P0118: 'Coolant temperature sensor circuit high',
    P0190: 'Fuel rail pressure sensor circuit fault',
    P0201: 'Injector circuit, cylinder 1',
    P0202: 'Injector circuit, cylinder 2',
    P0203: 'Injector circuit, cylinder 3',
    P0204: 'Injector circuit, cylinder 4',
    P0205: 'Injector circuit, cylinder 5',
    P0206: 'Injector circuit, cylinder 6',
    P0234: 'Turbo overboost',
    P0235: 'Boost pressure sensor circuit fault',
    P0299: 'Turbo underboost',
    P0335: 'Crankshaft position sensor circuit fault',
    P0340: 'Camshaft position sensor circuit fault',
    P0380: 'Glow plug circuit fault',
    P0401: 'EGR flow insufficient',
    P0402: 'EGR flow excessive',
    P0403: 'EGR circuit fault',
    P0405: 'EGR sensor circuit low',
    P0406: 'EGR sensor circuit high',
    P0487: 'EGR throttle control circuit fault',
    P0606: 'Control module processor fault',
    P0670: 'Glow plug control module fault'
  };

  var deviceId = null, svcUuid = null, notifyUuid = null, writeUuid = null, writeNoResp = false;
  var buf = '', pending = null, chain = Promise.resolve();
  var demo = false, running = false, protoNum = 0;
  var supported = {}, vals = {}, hist = [], engineStart = null, maxTemp = null;
  var logLines = [], demoT0 = 0, wakeLock = null;
  var decoder = new TextDecoder(), encoder = new TextEncoder();

  /* ---------- helpers ---------- */
  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function hex2(n) { n = Math.round(n); if (n < 0) n = 0; if (n > 255) n = 255; return (n < 16 ? '0' : '') + n.toString(16).toUpperCase(); }
  function log(dir, text) {
    var line = new Date().toLocaleTimeString('en-GB') + ' ' + dir + ' ' + String(text).replace(/[\r\n]+/g, ' | ');
    logLines.push(line);
    if (logLines.length > 500) logLines.shift();
    var el = $('log');
    el.textContent = logLines.join('\n');
    el.scrollTop = el.scrollHeight;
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
  function buildTiles() {
    var wrap = $('tiles');
    wrap.innerHTML = '';
    PIDS.forEach(function (p) {
      if (p.key === 'coolant') return;
      var d = document.createElement('div');
      d.className = 'tile na';
      d.id = 'tile-' + p.key;
      d.innerHTML = '<div class="label">' + p.label + '</div><div class="v"><span id="v-' + p.key + '">--</span><span class="u">' + p.unit + '</span></div>';
      wrap.appendChild(d);
    });
    var bat = document.createElement('div');
    bat.className = 'tile na';
    bat.id = 'tile-volt';
    bat.innerHTML = '<div class="label">Battery</div><div class="v"><span id="v-volt">--</span><span class="u">V</span></div>';
    wrap.appendChild(bat);
  }
  function setVal(key, v, d) {
    vals[key] = v;
    var el = $('v-' + key);
    if (el) {
      el.textContent = v.toFixed(d);
      $('tile-' + key).classList.remove('na');
    }
  }

  /* ---------- coolant / thermostat verdict ---------- */
  function updateCoolant(t) {
    var now = Date.now();
    if (engineStart === null && (vals.rpm === undefined || vals.rpm > 400)) engineStart = now;
    hist.push({ t: now, v: t });
    var cutoff = now - 20 * 60 * 1000;
    while (hist.length && hist[0].t < cutoff) hist.shift();
    if (maxTemp === null || t > maxTemp) maxTemp = t;
    $('coolant').textContent = Math.round(t);

    var run = engineStart ? (now - engineStart) / 60000 : 0;
    var chip = $('coolChip'), v = $('verdict');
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
    chip.className = 'chip ' + cls;
    chip.textContent = label;
    v.innerHTML = '';
    var a = document.createElement('div'); a.textContent = text; v.appendChild(a);
    if (detail) { var b = document.createElement('div'); b.className = 'detail'; b.textContent = detail; v.appendChild(b); }
    drawSpark();
  }
  function drawSpark() {
    var c = $('spark'), dpr = window.devicePixelRatio || 1;
    var w = c.clientWidth, h = c.clientHeight;
    if (!w || !h) return;
    c.width = Math.round(w * dpr); c.height = Math.round(h * dpr);
    var g = c.getContext('2d');
    g.scale(dpr, dpr); g.clearRect(0, 0, w, h);
    var y = function (v) { return h - 6 - (v / 110) * (h - 12); };
    g.fillStyle = 'rgba(74,210,149,0.14)';
    g.fillRect(0, y(95), w, y(85) - y(95));
    g.fillStyle = '#8d9c99'; g.font = '11px system-ui, sans-serif'; g.textAlign = 'right';
    g.fillText('85-95 °C normal', w - 4, y(95) - 3);
    if (hist.length < 2) return;
    var span = 15 * 60 * 1000, now = Date.now();
    g.beginPath();
    hist.forEach(function (p, i) {
      var x = w - ((now - p.t) / span) * w;
      if (i === 0) g.moveTo(x, y(p.v)); else g.lineTo(x, y(p.v));
    });
    g.strokeStyle = '#ffb020'; g.lineWidth = 2; g.lineJoin = 'round'; g.stroke();
    var last = hist[hist.length - 1];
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
      return getPid(base).then(function (b) {
        if (!b || b.length < 4) return;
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
    var steps = ['ATZ', 'ATE0', 'ATL0', 'ATS0', 'ATH0', 'ATSP0'], i = 0;
    function next() {
      if (i >= steps.length) return Promise.resolve();
      var c = steps[i++];
      return send(c, c === 'ATZ' ? 4000 : 3000).catch(function (e) { log('!', e.message); }).then(function () { return sleep(60); }).then(next);
    }
    return next().then(function () {
      setStatus('Finding car protocol…', 'busy');
      return send('0100', 15000);
    }).then(function () { return send('ATDPN', 3000); }).then(function (r) {
      var m = /A?([0-9A-C])/i.exec(r.replace(/[\r\n\s]/g, ''));
      protoNum = m ? parseInt(m[1], 16) : 0;
      log('i', 'Protocol number ' + protoNum);
      return detectSupported();
    }).then(function () {
      if (!Object.keys(supported).length) {
        log('i', 'Could not read supported list, trying all');
        PIDS.forEach(function (p) { supported[p.pid] = true; });
      }
    });
  }
  function startSession() {
    running = true;
    vals = {}; hist = []; engineStart = null; maxTemp = null;
    $('btnConnect').hidden = true; $('btnDemo').hidden = true; $('btnDisc').hidden = false;
    $('btnRead').disabled = false; $('btnClear').disabled = false;
    setStatus(demo ? 'Demo data (not your car)' : 'Connected', 'on');
    try { if (navigator.wakeLock) navigator.wakeLock.request('screen').then(function (l) { wakeLock = l; }, function () {}); } catch (e) {}
    pollLoop();
  }
  function connect() {
    demo = false;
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
  function pollLoop() {
    var fails = 0;
    (function cycle() {
      if (!running) return;
      var list = PIDS.filter(function (p) { return supported[p.pid]; }), i = 0;
      function one() {
        if (!running) return Promise.resolve();
        if (i >= list.length) return Promise.resolve();
        var p = list[i++];
        return getPid(p.pid).then(function (b) {
          if (b && b.length) {
            var v = p.dec(b);
            if (p.key === 'coolant') { vals.coolant = v; updateCoolant(v); } else { setVal(p.key, v, p.d); }
          }
        }).then(one);
      }
      one().then(function () {
        return send('ATRV', 3000).then(function (r) {
          var m = /([0-9]+\.?[0-9]*)\s*V/i.exec(r);
          if (m) setVal('volt', parseFloat(m[1]), 1);
        });
      }).then(function () { fails = 0; return sleep(demo ? 700 : 150); })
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
      s.textContent = DTC_INFO[name] || (name.charAt(1) === '1' ? 'BMW-specific code. Search the code with "E46 330d" for its meaning.' : 'Search this code with "E46 330d" for its meaning.');
      d.appendChild(k); d.appendChild(b); d.appendChild(s);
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
      .then(function (r) { pend = parseDtcs(r, 0x47).filter(function (n) { return stored.indexOf(n) < 0; }); renderCodes(stored, pend, mil); })
      .catch(function (e) { log('!', e.message); $('mil').textContent = 'Could not read codes: ' + e.message; })
      .then(function () { $('btnRead').disabled = !running; });
  }
  function clearCodes() {
    $('confirmBox').hidden = true;
    send('04', 8000).then(function (r) {
      $('mil').textContent = /44/.test(r) ? 'Codes cleared. Tap Read codes to check what comes back.' : 'The car did not confirm the clear. Reply was: ' + r.trim();
      $('codes').innerHTML = '';
    }).catch(function (e) { $('mil').textContent = 'Clear failed: ' + e.message; });
  }

  /* ---------- UI wiring ---------- */
  function selectTab(which) {
    var faults = which === 'faults';
    $('tabFaults').setAttribute('aria-selected', faults); $('tabLog').setAttribute('aria-selected', !faults);
    $('pFaults').hidden = !faults; $('pLog').hidden = faults;
  }
  $('tabFaults').addEventListener('click', function () { selectTab('faults'); });
  $('tabLog').addEventListener('click', function () { selectTab('log'); });
  $('btnConnect').addEventListener('click', connect);
  $('btnDemo').addEventListener('click', startDemo);
  $('btnDisc').addEventListener('click', disconnect);
  $('btnRead').addEventListener('click', readCodes);
  $('btnClear').addEventListener('click', function () { $('confirmBox').hidden = false; });
  $('btnClearNo').addEventListener('click', function () { $('confirmBox').hidden = true; });
  $('btnClearYes').addEventListener('click', clearCodes);
  $('btnWipe').addEventListener('click', function () { logLines = []; $('log').textContent = ''; });
  $('btnCopy').addEventListener('click', function () {
    var text = logLines.join('\n');
    var fallback = function () {
      var r = document.createRange(); r.selectNodeContents($('log'));
      var s = window.getSelection(); s.removeAllRanges(); s.addRange(r);
    };
    try { navigator.clipboard.writeText(text).then(function () { $('btnCopy').textContent = 'Copied'; setTimeout(function () { $('btnCopy').textContent = 'Copy log'; }, 1500); }, fallback); } catch (e) { fallback(); }
  });
  window.addEventListener('resize', drawSpark);

  buildTiles();
  drawSpark();
})();
