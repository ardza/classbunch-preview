/* Today's weather for the dashboard. One of the outside requests this site can make:
     GET https://api.open-meteo.com/v1/forecast?...   (free, no account, no API key, no cookies, no tracking)
   It sends only El Cajon's fixed coordinates, nothing about Mrs. Ardagna or her students.
   The answer is cached in localStorage for 30 minutes; offline or on error the widget says "Weather unavailable"
   (or shows the last answer, marked with when it was updated). To change the place, edit PLACE below. */
(function (root) {
  'use strict';
  var PLACE = { name: 'El Cajon, CA', lat: 32.79, lon: -116.96 };
  var HOST = 'api.open-meteo.com';
  var TTL = 30 * 60 * 1000;
  var KEY = 'ma:weather:v1';
  var URL = 'https://' + HOST + '/v1/forecast?latitude=' + PLACE.lat + '&longitude=' + PLACE.lon +
    '&current=temperature_2m,weather_code,is_day&daily=temperature_2m_max&temperature_unit=fahrenheit' +
    '&timezone=America%2FLos_Angeles&forecast_days=1';

  /* WMO weather codes (what Open-Meteo returns) -> icon + words */
  function describe(code, isDay) {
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

  function read() { try { var s = JSON.parse(localStorage.getItem(KEY) || 'null'); return s && typeof s.at === 'number' && s.data ? s : null; } catch (e) { return null; } }
  function write(s) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) { /* storage blocked */ } }
  function valid(j) {
    return j && j.current && typeof j.current.temperature_2m === 'number' && typeof j.current.weather_code === 'number' &&
      j.daily && Array.isArray(j.daily.temperature_2m_max) && typeof j.daily.temperature_2m_max[0] === 'number';
  }

  var inflight = null;
  /* resolves {ok, stale, at, temp, high, code, isDay} or {ok:false}; never rejects */
  function get(opts) {
    var force = opts && opts.force, cached = read();
    if (!force && cached && Date.now() - cached.at < TTL) return Promise.resolve(shape(cached, false));
    if (inflight) return inflight;
    inflight = new Promise(function (resolve) {
      var ctl = typeof AbortController !== 'undefined' ? new AbortController() : null, t = setTimeout(function () { if (ctl) ctl.abort(); }, 10000);
      function fail() { clearTimeout(t); inflight = null; resolve(cached ? shape(cached, true) : { ok: false }); }
      try {
        fetch(URL, { method: 'GET', credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store', signal: ctl ? ctl.signal : undefined })
          .then(function (r) { if (!r.ok) throw new Error('http ' + r.status); return r.json(); })
          .then(function (j) {
            clearTimeout(t); inflight = null;
            if (!valid(j)) { resolve(cached ? shape(cached, true) : { ok: false }); return; }
            var s = { at: Date.now(), data: { temp: j.current.temperature_2m, code: j.current.weather_code, isDay: j.current.is_day, high: j.daily.temperature_2m_max[0] } };
            write(s); resolve(shape(s, false));
          }).catch(fail);
      } catch (e) { fail(); }
    });
    return inflight;
  }
  function shape(s, stale) { var d = s.data; return { ok: true, stale: stale, at: s.at, temp: d.temp, high: d.high, code: d.code, isDay: d.isDay }; }
  function cachedAge() { var c = read(); return c ? Date.now() - c.at : Infinity; }

  root.MAWeather = { PLACE: PLACE, HOST: HOST, URL: URL, TTL: TTL, KEY: KEY, describe: describe, svg: svg, ICONS: Object.keys(ICONS), get: get, cachedAge: cachedAge };
})(window);
