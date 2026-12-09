/* Today's weather for the dashboard. One of the outside requests this site can make:
     1. GET https://api.weather.gov/points/{lat},{lon}          -> the forecast and hourly forecast links for El Cajon
     2. GET .../forecast/hourly   (first hour: temperature now and conditions)
     3. GET .../forecast          (the daytime period: today's high)
   Source: the US National Weather Service (a free public service, no account, no API key).
   It sends only El Cajon's fixed coordinates, nothing about the teacher or the students, and it never asks
   for the browser's location. The links from step 1 are kept in localStorage long-term (they rarely change);
   the reading is kept for 30 minutes. Offline or on error the widget says "Weather unavailable"
   (or shows the last reading, marked with when it was updated). To change the place, edit PLACE below. */
(function (root) {
  'use strict';
  var PLACE = { name: 'El Cajon, CA', lat: 32.79, lon: -116.96 };
  var HOST = 'api.weather.gov';
  var TTL = 30 * 60 * 1000;
  var KEY = 'ma:weather:v1';
  var POINTS_KEY = 'ma:weather:v1:points';   // starts with ma:weather:v1, so account sync skips it like the reading
  var TZ = 'America/Los_Angeles';
  /* NWS asks for coordinates rounded to 4 decimal places */
  function coord(n) { return (Math.round(n * 1e4) / 1e4).toFixed(4); }
  var POINTS_URL = 'https://' + HOST + '/points/' + coord(PLACE.lat) + ',' + coord(PLACE.lon);
  var URL = POINTS_URL;   // kept for callers that read MAWeather.URL (the first request)

  /* Older readings saved before the National Weather Service switch used numeric (WMO) weather codes -> icon + words */
  function describeWmo(code, isDay) {
    var day = isDay !== 0 && isDay !== false;
    if (code === 0) return day ? { icon: 'sun', label: 'Sunny' } : { icon: 'moon', label: 'Clear' };
    if (code === 1) return day ? { icon: 'sun', label: 'Mostly sunny' } : { icon: 'moon', label: 'Mostly clear' };
    if (code === 2) return day ? { icon: 'partly', label: 'Partly cloudy' } : { icon: 'partly-night', label: 'Partly cloudy' };
    if (code === 3) return { icon: 'cloud', label: 'Cloudy' };
    if (code === 45 || code === 48) return { icon: 'fog', label: 'Foggy' };
    if (code >= 51 && code <= 57) return { icon: 'drizzle', label: 'Drizzle' };
    if (code === 61 || code === 63 || code === 65 || code === 66 || code === 67) return { icon: 'rain', label: code === 61 || code === 66 ? 'Light rain' : 'Rain' };
    if (code >= 80 && code <= 82) return { icon: 'rain', label: 'Rain showers' };
    if ((code >= 71 && code <= 77) || code === 85 || code === 86) return { icon: 'snow', label: 'Snow' };
    if (code >= 95 && code <= 99) return { icon: 'storm', label: 'Thunderstorms' };
    return { icon: 'cloud', label: 'Weather' };
  }

  /* NWS icon codes (from the icon link, e.g. https://api.weather.gov/icons/land/night/sct?size=small)
     -> a sky/weather group. wind_x is the same sky as x but breezy. */
  var ICON_GROUP = {
    skc: 'clear', hot: 'clear', cold: 'clear',
    few: 'mostly',
    sct: 'partly',
    bkn: 'mostlycloudy',
    ovc: 'cloudy',
    fog: 'fog', haze: 'fog', smoke: 'fog', dust: 'fog',
    drizzle: 'drizzle',
    rain: 'rain', rain_showers: 'showers', rain_showers_hi: 'showers', fzra: 'rain', rain_fzra: 'rain', sleet: 'rain', rain_sleet: 'rain',
    snow: 'snow', blizzard: 'snow', rain_snow: 'snow', snow_sleet: 'snow', snow_fzra: 'snow',
    tsra: 'storm', tsra_sct: 'storm', tsra_hi: 'storm', hurricane: 'storm', tropical_storm: 'storm', tornado: 'storm'
  };
  var RANK = { clear: 0, mostly: 1, partly: 2, mostlycloudy: 3, cloudy: 4, fog: 5, drizzle: 6, rain: 7, showers: 7, snow: 8, storm: 9 };
  /* NWS shortForecast words -> group (checked most serious first) */
  var TEXT_RULES = [
    ['storm', /thunder|t-storm/i],
    ['snow', /\bsnow|blizzard|flurr|sleet|wintry/i],
    ['drizzle', /drizzle/i],
    ['showers', /shower/i],
    ['rain', /\brain/i],
    ['fog', /\bfog|mist|haze|smoke/i],
    ['cloudy', /overcast|cloudy/i],          /* "Mostly Cloudy" and "Partly Cloudy" are sorted out below */
    ['partly', /partly (sunny|clear)/i],
    ['mostly', /mostly (sunny|clear)|mostly sunny/i],
    ['clear', /\bsunny|\bclear|fair/i]
  ];
  function iconCodes(icon) {
    /* /icons/land/{day|night}/{code}[,percent][/{code}[,percent]] ; older links use /icons/land/{code} */
    var m = /\/icons\/land\/(?:(day|night)\/)?([^?#]+)/i.exec(String(icon || ''));
    if (!m) return { codes: [], night: null };
    var part = m[2];
    try { part = decodeURIComponent(part); } catch (e) { /* a stray % : use it as it is */ }   /* some links encode the comma or slash: rain%2C40%2Ftsra%2C30 */
    var codes = part.split('/').map(function (c) { return c.split(',')[0].toLowerCase().replace(/^wind_/, ''); }).filter(Boolean);
    return { codes: codes, night: m[1] ? m[1].toLowerCase() === 'night' : null };
  }
  function textGroup(text) {
    var t = String(text || '');
    if (/partly cloudy/i.test(t)) return 'partly';
    if (/mostly cloudy/i.test(t)) return 'mostlycloudy';
    for (var i = 0; i < TEXT_RULES.length; i++) if (TEXT_RULES[i][1].test(t)) return TEXT_RULES[i][0];
    return null;
  }
  /* NWS hourly period (shortForecast + icon link + isDaytime) -> icon + words, using our existing icons */
  function describeNws(shortForecast, icon, isDaytime) {
    var ic = iconCodes(icon), group = null, fromIcon = null;
    ic.codes.forEach(function (c) { var g = ICON_GROUP[c]; if (g && (fromIcon === null || RANK[g] > RANK[fromIcon])) fromIcon = g; });
    var fromText = textGroup(shortForecast);
    /* the shortForecast words decide whenever we recognise them (so skc + "Rain" reads as rain);
       the icon link is the fallback when the words are empty or unknown */
    group = fromText !== null ? fromText : fromIcon;
    var day = typeof isDaytime === 'boolean' ? isDaytime : (ic.night === null ? true : !ic.night);
    var lightRain = /\b(light|slight)\b/i.test(String(shortForecast || ''));
    switch (group) {
      case 'clear': return day ? { icon: 'sun', label: 'Sunny' } : { icon: 'moon', label: 'Clear' };
      case 'mostly': return day ? { icon: 'sun', label: 'Mostly sunny' } : { icon: 'moon', label: 'Mostly clear' };
      case 'partly': return day ? { icon: 'partly', label: 'Partly cloudy' } : { icon: 'partly-night', label: 'Partly cloudy' };
      case 'mostlycloudy': return { icon: 'cloud', label: 'Mostly cloudy' };
      case 'cloudy': return { icon: 'cloud', label: 'Cloudy' };
      case 'fog': return { icon: 'fog', label: 'Foggy' };
      case 'drizzle': return { icon: 'drizzle', label: 'Drizzle' };
      case 'rain': return { icon: 'rain', label: lightRain ? 'Light rain' : 'Rain' };
      case 'showers': return { icon: 'rain', label: 'Rain showers' };
      case 'snow': return { icon: 'snow', label: 'Snow' };
      case 'storm': return { icon: 'storm', label: 'Thunderstorms' };
      default: return { icon: 'cloud', label: 'Weather' };
    }
  }
  /* dashboard calls describe(res.code, res.isDay): new readings store {shortForecast, icon}; older ones a WMO number */
  function describe(code, isDay) {
    if (code && typeof code === 'object') return describeNws(code.shortForecast, code.icon, typeof code.isDaytime === 'boolean' ? code.isDaytime : isDay);
    if (typeof code === 'string') return describeNws(code, '', isDay);
    return describeWmo(code, isDay);
  }

  var CLOUD = '<path d="M20 46h26a9 9 0 0 0 1-17.9A13 13 0 0 0 22 31a8 8 0 0 0-2 15z" fill="#fff" stroke="#6B7C93" stroke-width="2.5" stroke-linejoin="round"/>';
  var SUN = '<g stroke="#E58A00" stroke-width="3.5" stroke-linecap="round"><path d="M32 6v7M32 51v7M6 32h7M51 32h7M13.6 13.6l5 5M45.4 45.4l5 5M13.6 50.4l5-5M45.4 18.6l5-5"/></g><circle cx="32" cy="32" r="12" fill="#FFC21A" stroke="#E58A00" stroke-width="2.5"/>';
  var ICONS = {
    sun: SUN,
    moon: '<path d="M40 8a24 24 0 1 0 16 38A20 20 0 0 1 40 8z" fill="#FFE08A" stroke="#C99A1A" stroke-width="2.5" stroke-linejoin="round"/>',
    partly: '<g transform="translate(-6 -8) scale(.8)">' + SUN + '</g><g transform="translate(6 6) scale(.85)">' + CLOUD + '</g>',
    'partly-night': '<g transform="translate(-4 -6) scale(.7)"><path d="M40 8a24 24 0 1 0 16 38A20 20 0 0 1 40 8z" fill="#FFE08A" stroke="#C99A1A" stroke-width="3" stroke-linejoin="round"/></g><g transform="translate(6 6) scale(.85)">' + CLOUD + '</g>',
    cloud: '<g transform="translate(0 2)">' + CLOUD + '</g>',
    fog: CLOUD + '<g stroke="#6B7C93" stroke-width="3" stroke-linecap="round"><path d="M14 52h36M20 58h28"/></g>',
    drizzle: CLOUD + '<g stroke="#2B8FD0" stroke-width="3" stroke-linecap="round"><path d="M24 52l-2 4M34 52l-2 4M44 52l-2 4"/></g>',
    rain: CLOUD + '<g stroke="#1F7FC4" stroke-width="3.5" stroke-linecap="round"><path d="M22 50l-3 8M32 50l-3 8M42 50l-3 8"/></g>',
    snow: CLOUD + '<g fill="#7FB6E6"><circle cx="22" cy="54" r="2.6"/><circle cx="32" cy="57" r="2.6"/><circle cx="42" cy="54" r="2.6"/></g>',
    storm: CLOUD + '<path d="M34 46l-7 11h6l-3 8 11-13h-6l3-6z" fill="#FFC21A" stroke="#E58A00" stroke-width="1.5" stroke-linejoin="round"/>'
  };
  function svg(icon) { return '<svg viewBox="0 0 64 64" focusable="false" aria-hidden="true" data-icon="' + icon + '">' + (ICONS[icon] || ICONS.cloud) + '</svg>'; }

  function readKey(k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } }
  function writeKey(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* storage blocked */ } }
  function read() { var s = readKey(KEY); return s && typeof s.at === 'number' && s.data ? s : null; }
  function nwsLink(u) { try { var x = new root.URL(u); return x.protocol === 'https:' && x.hostname === HOST ? x.href : null; } catch (e) { return null; } }
  function readPoints() { var p = readKey(POINTS_KEY); if (!p || typeof p !== 'object') return null; var f = nwsLink(p.forecast), h = nwsLink(p.hourly); return f && h && p.place === POINTS_URL ? { forecast: f, hourly: h } : null; }

  function toF(p) {
    var t = p && p.temperature;
    if (typeof t !== 'number' || !isFinite(t)) return null;
    return String(p.temperatureUnit || 'F').toUpperCase() === 'C' ? t * 9 / 5 + 32 : t;
  }
  function dayKey(ms) { return new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ms)); }
  /* -> {high, highDay}: highDay 'today' when the daytime period used falls today (Pacific date), 'tomorrow' when
     today's daytime period has dropped off the list (from about 6 PM) and the next one, tomorrow's, is used.
     A period with no usable startTime is treated as today's. */
  function todayHigh(periods) {
    var today = dayKey(Date.now()), first = null;
    for (var i = 0; i < periods.length; i++) {
      var p = periods[i];
      if (!p || p.isDaytime !== true || toF(p) === null) continue;
      if (first === null) first = p;
      var s = Date.parse(p.startTime);
      if (isNaN(s) || dayKey(s) === today) return { high: toF(p), highDay: 'today', highDate: isNaN(s) ? today : dayKey(s) };
    }
    if (!first) return null;
    var fs = Date.parse(first.startTime);
    return { high: toF(first), highDay: !isNaN(fs) && dayKey(fs) > today ? 'tomorrow' : 'today', highDate: isNaN(fs) ? today : dayKey(fs) };
  }
  /* the Pacific day after a YYYY-MM-DD key (calendar arithmetic, so daylight-saving changes do not matter) */
  function nextDayKey(k) { var a = k.split('-'); return new Date(Date.UTC(+a[0], +a[1] - 1, +a[2] + 1)).toISOString().slice(0, 10); }
  /* label for the high line: "Today's high" or "Tomorrow's high" (curly apostrophe, as on the card).
     Worked out when the line is shown, not when the reading was fetched: if the reading stores highDate (the Pacific date
     the high belongs to), the same date as today's Pacific date gives "Today's high" and the next day gives "Tomorrow's high";
     an older date (or a later one) falls back to "Today's high". So a reading saved in the evening and shown after midnight
     says "Today's high" for what is now today's high. Readings saved before highDate existed use the stored highDay;
     readings saved before that count as today's. */
  function highLabel(r) {
    if (r && typeof r.highDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(r.highDate)) return r.highDate === nextDayKey(dayKey(Date.now())) ? 'Tomorrow\u2019s high' : 'Today\u2019s high';
    return r && r.highDay === 'tomorrow' ? 'Tomorrow\u2019s high' : 'Today\u2019s high';
  }
  function periodsOf(j) { return j && j.properties && Array.isArray(j.properties.periods) ? j.properties.periods : null; }

  function getJson(url, signal) {
    return root.fetch(url, { method: 'GET', credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store', headers: { 'Accept': 'application/geo+json' }, signal: signal })
      .then(function (r) { if (!r.ok) { var e = new Error('http ' + r.status); e.status = r.status; throw e; } return r.json(); });
  }

  var inflight = null;
  /* resolves {ok, stale, at, temp, high, code, isDay} or {ok:false}; never rejects */
  function get(opts) {
    var force = opts && opts.force, cached = read();
    if (!force && cached && Date.now() - cached.at < TTL) return Promise.resolve(shape(cached, false));
    if (inflight) return inflight;
    inflight = new Promise(function (resolve) {
      var ctl = typeof AbortController !== 'undefined' ? new AbortController() : null, t = setTimeout(function () { if (ctl) ctl.abort(); }, 10000);
      var sig = ctl ? ctl.signal : undefined;
      function done() { clearTimeout(t); inflight = null; }
      function fail() { done(); resolve(cached ? shape(cached, true) : { ok: false }); }
      function links() {
        var p = readPoints();
        if (p) return Promise.resolve(p);
        return getJson(POINTS_URL, sig).then(function (j) {
          var props = j && j.properties, f = nwsLink(props && props.forecast), h = nwsLink(props && props.forecastHourly);
          if (!f || !h) throw new Error('no forecast links');
          writeKey(POINTS_KEY, { place: POINTS_URL, forecast: f, hourly: h, at: Date.now() });
          return { forecast: f, hourly: h };
        });
      }
      function forecasts(p) { return Promise.all([getJson(p.hourly, sig), getJson(p.forecast, sig)]); }
      try {
        var hadPoints = !!readPoints();
        links().then(function (p) {
          return forecasts(p).catch(function (e) {
            /* saved links no longer work (e.g. the grid moved): look them up again once */
            if (hadPoints && e.status === 404) { try { localStorage.removeItem(POINTS_KEY); } catch (x) { /* ignore */ } return links().then(forecasts); }
            throw e;
          });
        }).then(function (pair) {
          var hourly = periodsOf(pair[0]), daily = periodsOf(pair[1]);
          var now = hourly && hourly[0], temp = now ? toF(now) : null, hi = daily ? todayHigh(daily) : null;
          if (temp === null || hi === null) { fail(); return; }
          var d = { temp: temp, high: hi.high, highDay: hi.highDay, highDate: hi.highDate, code: { shortForecast: String(now.shortForecast || ''), icon: String(now.icon || '') }, isDay: now.isDaytime !== false };
          done();
          var s = { at: Date.now(), data: d };
          writeKey(KEY, s); resolve(shape(s, false));
        }).catch(fail);
      } catch (e) { fail(); }
    });
    return inflight;
  }
  function shape(s, stale) { var d = s.data; return { ok: true, stale: stale, at: s.at, temp: d.temp, high: d.high, highDay: d.highDay === 'tomorrow' ? 'tomorrow' : 'today', highDate: d.highDate, code: d.code, isDay: d.isDay }; }
  function cachedAge() { var c = read(); return c ? Date.now() - c.at : Infinity; }

  root.MAWeather = { PLACE: PLACE, HOST: HOST, URL: URL, POINTS_URL: POINTS_URL, TTL: TTL, KEY: KEY, POINTS_KEY: POINTS_KEY, describe: describe, describeNws: describeNws, highLabel: highLabel, svg: svg, ICONS: Object.keys(ICONS), get: get, cachedAge: cachedAge };
})(window);
