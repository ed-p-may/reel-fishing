import { clamp } from './lake.js'
const zone = 'America/New_York'
const time = new Intl.DateTimeFormat('en-US', { timeZone: zone, hour: 'numeric', minute: '2-digit' })
const month = new Intl.DateTimeFormat('en-US', { timeZone: zone, month: 'numeric' })
export function clock(date = new Date()) {
  const rad = Math.PI / 180,
    lat = 42.335 * rad
  const n = date / 86400000 - 10957.5,
    g = rad * (357.529 + 0.98560028 * n)
  const lon = rad * (280.459 + 0.98564736 * n + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g))
  const dec = Math.asin(Math.sin(23.439 * rad) * Math.sin(lon))
  const ra = Math.atan2(Math.cos(23.439 * rad) * Math.sin(lon), Math.cos(lon))
  const H = rad * (280.46 + 360.985647 * n - 73.318) - ra
  const altitude = Math.asin(Math.sin(lat) * Math.sin(dec) + Math.cos(lat) * Math.cos(dec) * Math.cos(H))
  const azimuth =
    Math.atan2(Math.sin(H), Math.cos(H) * Math.sin(lat) - Math.tan(dec) * Math.cos(lat)) + Math.PI
  return { month: +month.format(date), time: time.format(date), altitude, azimuth }
}
const key = 'stockbridge.weather.v1'
const url =
  'https://api.open-meteo.com/v1/forecast?latitude=42.335&longitude=-73.318&current=temperature_2m,cloud_cover,wind_speed_10m,weather_code,precipitation&daily=temperature_2m_mean,precipitation_sum&past_days=7&forecast_days=1&temperature_unit=fahrenheit&wind_speed_unit=mph&precipitation_unit=inch&timezone=America%2FNew_York&timeformat=unixtime'
export function decode(json) {
  const { current: c, daily: d } = json
  const temps = d.temperature_2m_mean.slice(0, 7),
    precip = d.precipitation_sum.slice(0, 7),
    code = c.weather_code
  if (
    temps.length !== 7 ||
    precip.length !== 7 ||
    ![
      ...temps,
      ...precip,
      c.precipitation,
      c.temperature_2m,
      c.wind_speed_10m,
      c.cloud_cover,
      c.time,
      code,
    ].every(Number.isFinite)
  )
    throw Error('Missing observations')
  const snow = (code >= 71 && code <= 77) || code === 85 || code === 86
  const rain = !snow && (code >= 51 || c.precipitation > 0)
  const fog = code === 45 || code === 48
  return {
    read: c.time * 1000,
    temp: Math.round(c.temperature_2m),
    wind: Math.round(c.wind_speed_10m),
    cloud: clamp(c.cloud_cover / 100),
    snow,
    rain,
    fog,
    summary: snow
      ? 'Snow'
      : rain
        ? 'Rain'
        : fog
          ? 'Fog'
          : c.cloud_cover > 80
            ? 'Overcast'
            : c.cloud_cover > 25
              ? 'Partly cloudy'
              : 'Clear',
    trend: Math.round((temps[4] + temps[5] + temps[6] - temps[0] - temps[1] - temps[2]) / 3),
    mean: temps.reduce((a, b) => a + b, 0) / 7,
    temps,
    wet: precip.reduce((a, b) => a + b, 0),
  }
}
export function observe(w, refresh) {
  let last
  try {
    last = decode(JSON.parse(localStorage.getItem(key)))
  } catch {}
  let failed = false
  function tick() {
    const age = last ? Math.max(0, Math.floor((Date.now() - last.read) / 60000)) : Infinity
    const valid = age < 1440
    Object.assign(
      w,
      clock(),
      valid
        ? last
        : {
            temp: null,
            wind: 0,
            cloud: 0.52,
            summary: failed ? 'Weather unavailable' : 'Checking weather',
            mean: null,
            trend: 0,
            temps: [],
            rain: false,
            snow: false,
            fog: false,
          },
      { status: !valid ? 'Offline' : failed || age > 40 ? 'Cached · ' + age + 'm ago' : 'Live' },
    )
    refresh()
  }
  async function fetchWeather() {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(9500) })
      if (!r.ok) throw Error()
      const json = await r.json()
      last = decode(json)
      failed = false
      try {
        localStorage.setItem(key, JSON.stringify(json))
      } catch {}
    } catch {
      failed = true
    }
    tick()
  }
  tick()
  fetchWeather()
  setInterval(fetchWeather, 900000)
  setInterval(tick, 15000)
}
