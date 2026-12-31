/* Service worker mirror statis O&M Makelar WEJ (GitHub Pages).
 * Semua data internal dilayani dari folder snapshots/.
 * Peta Google, cuaca Open-Meteo, dan radar hujan RainViewer diambil live
 * dari sumber publik; radar BMKG Juanda memakai snapshot frame.
 */
'use strict';

const SNAPSHOT_AT = "31/12/2026 17:38 WIB";
const EVENT_DASHBOARDS = {
  "KEA CTO Visit Monas-Bundaran HI Malam Tahun Baru 2027": "event-dashboard-1.json",
  "KEA SITE NATARU 2027": "event-dashboard-2.json",
  "SITE has HIGH TRAFFIC": "event-dashboard-3.json",
  "KEA 11 POSKO UTAMA KOMDIGI NATARU 2027": "event-dashboard-4.json",
  "KEA RAN HYGIENE NATARU 2027": "event-dashboard-5.json",
  "KEA 14 POSKO UTAMA KOMDIGI NATARU 2027": "event-dashboard-6.json",
  "KEA SMC Marching Band festival Kirab": "event-dashboard-7.json"
};
const EVENT_STANDBY = {
  "KEA CTO Visit Monas-Bundaran HI Malam Tahun Baru 2027": "event-standby-1.json",
  "KEA SITE NATARU 2027": "event-standby-2.json",
  "SITE has HIGH TRAFFIC": "event-standby-3.json",
  "KEA 11 POSKO UTAMA KOMDIGI NATARU 2027": "event-standby-4.json",
  "KEA RAN HYGIENE NATARU 2027": "event-standby-5.json",
  "KEA 14 POSKO UTAMA KOMDIGI NATARU 2027": "event-standby-6.json",
  "KEA SMC Marching Band festival Kirab": "event-standby-7.json"
};
const MAPPING_REGIONS = {
  "PG": "mapping-1.json",
  "West EJ": "mapping-2.json"
};
const MAPPING_DOWNLOADS = {
  "PG": "mapping-download-1.xlsx",
  "West EJ": "mapping-download-2.xlsx",
  "__default__": "mapping-download-default.xlsx"
};
const WEATHER_FALLBACKS = {
  "-7.25,112.25": "weather-m7p25_112p25.json",
  "-2.50,118.00": "weather-m2p50_118p00.json"
};
const READ_ONLY_MESSAGE = 'Mode statis GitHub Pages: aksi ini dinonaktifkan. Tampilan ini hanya snapshot read-only.';
const XLSX_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

self.addEventListener('install', (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

function snapUrl(rel) {
  return new URL('snapshots/' + rel, self.registration.scope).href;
}

function jsonResponse(status, payload, extraHeaders) {
  const headers = Object.assign({
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store'
  }, extraHeaders || {});
  return new Response(JSON.stringify(payload), { status: status, headers: headers });
}

async function snapshotJson(rel) {
  let res;
  try {
    res = await fetch(snapUrl(rel), { cache: 'no-store' });
  } catch (_) {
    return jsonResponse(502, { ok: false, error: 'snapshot_unavailable', message: 'Snapshot tidak dapat dimuat.' });
  }
  if (!res.ok) {
    return jsonResponse(404, { ok: false, error: 'snapshot_missing', message: 'Snapshot tidak ditemukan.' });
  }
  const body = await res.text();
  return new Response(body, {
    status: 200,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }
  });
}

async function snapshotFile(rel, headers) {
  let res;
  try {
    res = await fetch(snapUrl(rel), { cache: 'no-store' });
  } catch (_) {
    return new Response(null, { status: 502 });
  }
  if (!res.ok) return new Response(null, { status: 404 });
  const body = await res.arrayBuffer();
  return new Response(body, {
    status: 200,
    headers: Object.assign({ 'Cache-Control': 'public, max-age=3600' }, headers || {})
  });
}

function pad2(n) {
  return n < 10 ? '0' + n : String(n);
}

function wibStamp(dt) {
  const wib = new Date(dt.getTime() + 7 * 3600 * 1000);
  return pad2(wib.getUTCDate()) + '/' + pad2(wib.getUTCMonth() + 1) + '/' + wib.getUTCFullYear()
    + ' ' + pad2(wib.getUTCHours()) + ':' + pad2(wib.getUTCMinutes()) + ' WIB';
}

function isoUtc(dt) {
  return dt.toISOString().replace(/\.\d{3}Z$/, '+00:00');
}

async function handlePost(path) {
  if (path === '/api/login') return jsonResponse(200, { ok: true, static_mode: true });
  if (path === '/api/logout') return jsonResponse(200, { ok: true, static_mode: true });
  return jsonResponse(503, { ok: false, error: 'read_only', message: READ_ONLY_MESSAGE });
}

// ---------- Ring FO: status dihitung dari snapshot Netdrone ----------

async function ringfoStatus(url) {
  const ringId = (url.searchParams.get('ring') || '').trim();
  const [rfRes, ndRes] = await Promise.all([
    fetch(snapUrl('ringfo-dashboard.json'), { cache: 'no-store' }),
    fetch(snapUrl('netdrone-dashboard.json'), { cache: 'no-store' })
  ]);
  if (!rfRes.ok || !ndRes.ok) {
    return jsonResponse(502, { ok: false, message: 'Snapshot ring/Netdrone tidak tersedia.' });
  }
  const rf = await rfRes.json();
  const nd = await ndRes.json();
  const ring = (rf.rings || []).find((r) => r.id === ringId);
  if (!ring) return jsonResponse(404, { ok: false, message: 'Ring tidak ditemukan.' });
  const downIndex = nd.down_index || {};
  const sites = {};
  for (const member of (ring.members || [])) {
    const sid = String((member && member.site) || '').trim().toUpperCase();
    if (!sid) continue;
    const hit = downIndex[sid];
    sites[sid] = hit ? {
      down: true,
      alarm: hit.alarm || '',
      dur: hit.dur || '',
      power: false,
      power_names: []
    } : { down: false, alarm: '', dur: '', power: false, power_names: [] };
  }
  const ids = Object.keys(sites);
  const downCount = ids.filter((id) => sites[id].down).length;
  return jsonResponse(200, {
    ok: true,
    ring: ringId,
    checked: wibStamp(new Date()) + ' (snapshot)',
    warning: 'Mode statis GitHub Pages: status dihitung dari snapshot Netdrone; alarm power live tidak tersedia.',
    sites: sites,
    down_count: downCount,
    up_count: ids.length - downCount,
    power_count: 0
  });
}

// ---------- Cuaca live (Open-Meteo) ----------

const WX_WMO = {
  0: ['CERAH', 'clear'], 1: ['CERAH BERAWAN', 'partly'], 2: ['BERAWAN', 'cloudy'],
  3: ['MENDUNG', 'overcast'], 45: ['BERKABUT', 'fog'], 48: ['BERKABUT', 'fog'],
  51: ['GERIMIS', 'drizzle'], 53: ['GERIMIS', 'drizzle'], 55: ['GERIMIS', 'drizzle'],
  56: ['GERIMIS', 'drizzle'], 57: ['GERIMIS', 'drizzle'], 61: ['HUJAN', 'rain'],
  63: ['HUJAN', 'rain'], 65: ['HUJAN LEBAT', 'heavy_rain'], 66: ['HUJAN', 'rain'],
  67: ['HUJAN LEBAT', 'heavy_rain'], 71: ['SALJU', 'snow'], 73: ['SALJU', 'snow'],
  75: ['SALJU', 'snow'], 77: ['SALJU', 'snow'], 80: ['HUJAN LOKAL', 'rain'],
  81: ['HUJAN', 'rain'], 82: ['HUJAN LEBAT', 'heavy_rain'], 85: ['HUJAN SALJU', 'snow'],
  86: ['HUJAN SALJU', 'snow'], 95: ['HUJAN PETIR', 'thunder'], 96: ['HUJAN PETIR', 'thunder'],
  99: ['HUJAN PETIR', 'thunder']
};

function wxRound(value, digits) {
  if (value === null || value === undefined || value === '') return null;
  const num = Number(value);
  if (!Number.isFinite(num)) return null;
  const factor = Math.pow(10, digits);
  return Math.round((num + Number.EPSILON) * factor) / factor;
}

function wxParseCurrent(cur) {
  if (!cur || typeof cur !== 'object') return null;
  const temp = wxRound(cur.temperature_2m, 1);
  if (temp === null) return null;
  let code = Number(cur.weather_code);
  if (!Number.isFinite(code)) code = -1;
  code = Math.trunc(code);
  const wm = WX_WMO[code] || ['BERAWAN', 'cloudy'];
  const precip = wxRound(cur.precipitation, 2);
  const rain = wxRound(cur.rain, 2);
  const showers = wxRound(cur.showers, 2);
  let rainMm = (rain || 0) + (showers || 0);
  if (precip !== null) rainMm = Math.max(precip, rainMm);
  return {
    temp_c: temp,
    label: wm[0],
    kind: wm[1],
    weather_code: code >= 0 ? code : null,
    is_day: cur.is_day === undefined ? true : Boolean(cur.is_day),
    cloud_cover: wxRound(cur.cloud_cover, 0),
    humidity: wxRound(cur.relative_humidity_2m, 0),
    wind_kmh: wxRound(cur.wind_speed_10m, 1),
    precip_mm: precip !== null ? Math.round(precip * 100) / 100 : Math.round(rainMm * 100) / 100,
    rain_mm: Math.round(rainMm * 100) / 100,
    time: String(cur.time || '')
  };
}

async function liveWeather(url) {
  const lat = Number(url.searchParams.get('lat'));
  const lon = Number(url.searchParams.get('lon'));
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || lat < -90 || lat > 90 || lon < -180 || lon > 180) {
    return jsonResponse(400, { ok: false, error: 'bad_request', message: 'Koordinat lat/lon tidak valid.' });
  }
  const glat = Math.round(Math.round(lat / 0.25) * 0.25 * 100) / 100;
  const glon = Math.round(Math.round(lon / 0.25) * 0.25 * 100) / 100;
  try {
    const params = new URLSearchParams({
      latitude: glat.toFixed(2),
      longitude: glon.toFixed(2),
      current: 'temperature_2m,precipitation,rain,showers,weather_code,is_day,cloud_cover,relative_humidity_2m,wind_speed_10m',
      timezone: 'Asia/Jakarta',
      temperature_unit: 'celsius',
      wind_speed_unit: 'kmh',
      precipitation_unit: 'mm',
      forecast_days: '1'
    });
    const res = await fetch('https://api.open-meteo.com/v1/forecast?' + params.toString(), { cache: 'no-store' });
    if (res.ok) {
      const data = await res.json();
      const cur = wxParseCurrent(data && data.current);
      if (cur) {
        const dt = new Date();
        return jsonResponse(200, {
          ok: true,
          source: 'Open-Meteo.com',
          grid: { lat: glat, lon: glon },
          current: cur,
          fetched_at: isoUtc(dt),
          fetched_at_wib: wibStamp(dt),
          stale: false
        });
      }
    }
  } catch (_) {}
  const key = glat.toFixed(2) + ',' + glon.toFixed(2);
  const fallback = WEATHER_FALLBACKS[key];
  if (fallback) {
    try {
      const res = await fetch(snapUrl(fallback), { cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        data.stale = true;
        return jsonResponse(200, data);
      }
    } catch (_) {}
  }
  return jsonResponse(502, {
    ok: false,
    error: 'weather_unavailable',
    message: 'Data cuaca sedang tidak tersedia. Coba lagi beberapa saat.'
  });
}

// ---------- Radar hujan live (RainViewer) ----------

async function liveRadarMeta() {
  try {
    const res = await fetch('https://api.rainviewer.com/public/weather-maps.json', { cache: 'no-store' });
    if (res.ok) {
      const data = await res.json();
      const past = (((data || {}).radar || {}).past) || [];
      const frames = [];
      for (const item of past.slice(-8)) {
        const path = String((item && item.path) || '');
        const m = /^\/v2\/radar\/([a-zA-Z0-9_-]{6,32})$/.exec(path);
        const t = item && item.time;
        if (!m || typeof t !== 'number' || !Number.isFinite(t)) continue;
        frames.push({ token: m[1].toLowerCase(), time: Math.trunc(t) });
      }
      if (frames.length) {
        const dt = new Date();
        const last = frames[frames.length - 1];
        return jsonResponse(200, {
          ok: true,
          source: 'RainViewer.com',
          frame: last.token,
          time: last.time,
          frames: frames,
          fetched_at: isoUtc(dt),
          fetched_at_wib: wibStamp(dt),
          stale: false
        });
      }
    }
  } catch (_) {}
  try {
    const res = await fetch(snapUrl('weather-radar.json'), { cache: 'no-store' });
    if (res.ok) {
      const data = await res.json();
      data.stale = true;
      return jsonResponse(200, data);
    }
  } catch (_) {}
  return jsonResponse(502, {
    ok: false,
    error: 'radar_unavailable',
    message: 'Radar hujan sedang tidak tersedia. Coba lagi beberapa saat.'
  });
}

async function liveRadarTile(rest) {
  const m = /^([a-zA-Z0-9_-]{6,32})\/(\d{1,2})\/(\d{1,4})\/(\d{1,4})\.png$/.exec(rest || '');
  if (!m) return new Response(null, { status: 404 });
  const token = m[1].toLowerCase();
  const z = Number(m[2]);
  const x = Number(m[3]);
  const y = Number(m[4]);
  if (z < 1 || z > 7) return new Response(null, { status: 404 });
  const limit = Math.pow(2, z);
  if (x < 0 || y < 0 || x >= limit || y >= limit) return new Response(null, { status: 404 });
  const remote = 'https://tilecache.rainviewer.com/v2/radar/' + encodeURIComponent(token)
    + '/512/' + z + '/' + x + '/' + y + '/4/1_1.png';
  try {
    const res = await fetch(remote, { mode: 'cors', cache: 'force-cache' });
    if (res.ok) {
      const ct = (res.headers.get('content-type') || '').toLowerCase();
      if (!ct || ct.indexOf('png') >= 0 || ct.indexOf('image') >= 0) {
        const body = await res.arrayBuffer();
        return new Response(body, {
          status: 200,
          headers: { 'Content-Type': 'image/png', 'Cache-Control': 'public, max-age=600' }
        });
      }
    }
  } catch (_) {}
  try {
    return await fetch(remote, { mode: 'no-cors', cache: 'force-cache' });
  } catch (_) {}
  return new Response(null, { status: 404 });
}

// ---------- Ubin peta publik Google (hybrid / satellite / map) ----------

const TILE_LYRS = { hyb: 'y', sat: 's', map: 'm' };

async function proxyGoogleTile(rest) {
  const m = /^(?:(hyb|sat|map)\/)?(\d{1,2})\/(\d{1,7})\/(\d{1,7})\.png$/.exec(rest || '');
  if (!m) return new Response(null, { status: 404 });
  const lyrs = TILE_LYRS[m[1] || 'hyb'];
  const z = Number(m[2]);
  const x = Number(m[3]);
  const y = Number(m[4]);
  if (z < 6 || z > 20) return new Response(null, { status: 404 });
  const limit = Math.pow(2, z);
  if (x < 0 || y < 0 || x >= limit || y >= limit) return new Response(null, { status: 404 });
  let remote = '';
  for (let bump = 0; bump < 4; bump += 1) {
    const n = (x + y + bump) % 4;
    remote = 'https://mt' + n + '.google.com/vt/lyrs=' + lyrs + '&x=' + x + '&y=' + y + '&z=' + z;
    try {
      const res = await fetch(remote, { mode: 'cors', cache: 'force-cache' });
      if (res.ok) {
        const ct = (res.headers.get('content-type') || '').toLowerCase();
        if (!ct || ct.indexOf('image/') === 0) {
          const body = await res.arrayBuffer();
          return new Response(body, {
            status: 200,
            headers: {
              'Content-Type': ct || 'image/jpeg',
              'Cache-Control': 'public, max-age=86400'
            }
          });
        }
      }
    } catch (_) {}
  }
  try {
    return await fetch(remote, { mode: 'no-cors', cache: 'force-cache' });
  } catch (_) {}
  return new Response(null, { status: 404 });
}

// ---------- Router API ----------

async function handleGet(path, url) {
  if (path === '/api/me') return jsonResponse(200, { ok: true, static_mode: true });
  if (path === '/api/pensap/status') return snapshotJson('pensap-status.json');
  if (path === '/api/command/state') return snapshotJson('command-state.json');
  if (path === '/api/netdrone/dashboard') return snapshotJson('netdrone-dashboard.json');

  if (path === '/api/event/dashboard') {
    const name = url.searchParams.get('event') || '';
    return snapshotJson(EVENT_DASHBOARDS[name] || 'event-dashboard-default.json');
  }
  if (path === '/api/event/template') {
    return snapshotFile('event-template.xlsx', {
      'Content-Type': XLSX_TYPE,
      'Content-Disposition': 'attachment; filename="contoh_format_event_sites.xlsx"'
    });
  }
  if (path === '/api/event/standby') {
    const name = url.searchParams.get('event') || '';
    const file = EVENT_STANDBY[name];
    if (file) return snapshotJson(file);
    return jsonResponse(200, { ok: true, event: name, sites: {} });
  }

  if (path === '/api/mapping') {
    const region = url.searchParams.get('region') || '';
    return snapshotJson(MAPPING_REGIONS[region] || 'mapping-default.json');
  }
  if (path === '/api/mapping/download') {
    const region = url.searchParams.get('region') || '';
    const file = MAPPING_DOWNLOADS[region] || MAPPING_DOWNLOADS.__default__;
    if (!file) return jsonResponse(404, { ok: false, message: 'File mapping tidak tersedia.' });
    return snapshotFile(file, {
      'Content-Type': XLSX_TYPE,
      'Content-Disposition': 'attachment; filename="mapping_tim.xlsx"'
    });
  }

  if (path === '/api/ringfo/dashboard') return snapshotJson('ringfo-dashboard.json');
  if (path === '/api/ringfo/status') return ringfoStatus(url);

  if (path === '/api/weather') return liveWeather(url);
  if (path === '/api/weather/radar') return liveRadarMeta();
  if (path.indexOf('/api/weather/radar/tile/') === 0) {
    return liveRadarTile(path.slice('/api/weather/radar/tile/'.length));
  }
  if (path.indexOf('/api/netdrone/tile/') === 0) {
    return proxyGoogleTile(path.slice('/api/netdrone/tile/'.length));
  }

  if (path === '/api/wofi/radar') return snapshotJson('wofi-radar.json');
  if (path.indexOf('/api/wofi/radar/frame/') === 0) {
    let name = '';
    try { name = decodeURIComponent(path.slice('/api/wofi/radar/frame/'.length)); } catch (_) {}
    if (!/^[A-Za-z0-9_.-]+\.webp$/.test(name)) return new Response(null, { status: 404 });
    return snapshotFile('wofi/' + name, { 'Content-Type': 'image/webp' });
  }

  if (path.indexOf('/api/command/image/') === 0 || path.indexOf('/api/command/download/') === 0) {
    return jsonResponse(404, { error: 'not_found', message: 'Lampiran command tidak tersedia di mode statis.' });
  }

  return jsonResponse(404, {
    ok: false,
    error: 'not_found',
    message: 'Endpoint tidak tersedia di mode statis GitHub Pages.'
  });
}

async function handleApi(request, url) {
  const method = request.method.toUpperCase();
  try {
    if (method === 'GET') return await handleGet(url.pathname, url);
    if (method === 'POST') return await handlePost(url.pathname);
    return jsonResponse(405, { ok: false, error: 'method_not_allowed', message: 'Metode tidak didukung.' });
  } catch (_) {
    return jsonResponse(502, {
      ok: false,
      error: 'static_proxy_error',
      message: 'Gagal memuat data. Coba muat ulang halaman.'
    });
  }
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  let url;
  try { url = new URL(req.url); } catch (_) { return; }
  if (url.origin !== self.location.origin) return;
  if (url.pathname.indexOf('/api/') !== 0) return;
  event.respondWith(handleApi(req, url));
});
