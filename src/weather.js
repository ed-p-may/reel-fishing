import { lake, skyAt } from './astronomy.js'
import { clamp } from './lake.js'
const zone = 'America/New_York'
const time = new Intl.DateTimeFormat('en-US', { timeZone: zone, hour: 'numeric', minute: '2-digit' })
const day = new Intl.DateTimeFormat('en-US', { timeZone: zone, day: 'numeric' })
const month = new Intl.DateTimeFormat('en-US', { timeZone: zone, month: 'numeric' })
export function clock(date = new Date()) {
  return { month: +month.format(date), day: +day.format(date), time: time.format(date), ...skyAt(date) }
}
const key = 'stockbridge.weather.v1'
const url =
  `https://api.open-meteo.com/v1/forecast?latitude=${lake.latitude}&longitude=${lake.longitude}` +
  '&current=temperature_2m,cloud_cover,wind_speed_10m,wind_direction_10m,weather_code,precipitation&hourly=rain,showers&past_hours=25&forecast_hours=1&daily=temperature_2m_mean,precipitation_sum,wind_speed_10m_max&past_days=7&forecast_days=1&temperature_unit=fahrenheit&wind_speed_unit=mph&precipitation_unit=inch&timezone=America%2FNew_York&timeformat=unixtime'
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
  // Hourly amounts end at the timestamp. Only include completed hours
  // after local midnight. Old cache entries have no hourly series.
  const hourly = json.hourly
  let today = 0
  hourly?.time?.forEach((end, i) => {
    if (end > d.time?.[7] && end <= c.time) {
      today += (hourly.rain?.[i] ?? 0) + (hourly.showers?.[i] ?? 0)
    }
  })
  const fog = code === 45 || code === 48
  return {
    read: c.time * 1000,
    temp: Math.round(c.temperature_2m),
    wind: Math.round(c.wind_speed_10m),
    windFrom: Number.isFinite(c.wind_direction_10m) ? c.wind_direction_10m : null,
    today,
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
    precip,
    winds: d.wind_speed_10m_max?.slice(0, 7).map((v) => Number.isFinite(v) ? v : 0) ?? [],
    rate: snow || hourly?.time?.includes(c.time) ? 0 : c.precipitation,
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
            windFrom: null,
            today: 0,
            cloud: 0.52,
            summary: failed ? 'Weather unavailable' : 'Checking weather',
            mean: null,
            trend: 0,
            temps: [],
            wet: 0,
            precip: [],
            winds: [],
            rate: 0,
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
  // Keep sky motion below a pixel per step without rebuilding the HUD every second.
  let lastTick = Date.now()
  setInterval(() => {
    const now = Date.now()
    if (now - lastTick >= 15000 || now < lastTick) {
      tick()
      lastTick = now
    } else Object.assign(w, skyAt(new Date(now)))
  }, 1000)
}
