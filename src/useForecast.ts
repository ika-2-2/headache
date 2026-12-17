import { useEffect, useState } from 'react'
import { currentHour, HOUR, jst, parseSeries, type Reading } from './forecast'
import { placeKey, type Place } from './places'

type Snapshot = { key: string; time: number; hours: Reading[] }
const CACHE = 'biyori-forecast-v1'
const PLACE = 'biyori-place-v1'
const expired = (s: Snapshot) => Date.now() - s.time >= 6 * HOUR || s.time > Date.now()

export function savedPlace(): Place | null {
  try {
    const p = JSON.parse(localStorage.getItem(PLACE) ?? 'null')
    if (p && !p.gps && typeof p.name === 'string' && Number.isFinite(p.lat) && Number.isFinite(p.lon))
      return p
  } catch {
    /* Storage may be disabled. */
  }
  return null
}

export function savePlace(p: Place | null) {
  try {
    localStorage.removeItem(CACHE)
    if (p && !p.gps) localStorage.setItem(PLACE, JSON.stringify(p))
    else localStorage.removeItem(PLACE)
    return true
  } catch {
    return false
  }
}

function cached(p: Place) {
  if (p.gps) return null
  try {
    const s: Snapshot = JSON.parse(localStorage.getItem(CACHE) ?? 'null')
    if (
      s &&
      s.key === placeKey(p) &&
      Number.isFinite(s.time) &&
      !expired(s) &&
      Array.isArray(s.hours) &&
      s.hours.length >= 7 &&
      s.hours.every(
        (h, i) =>
          Number.isInteger(h.t) &&
          h.t === s.hours[0].t + i &&
          [h.p, h.temp, h.code, h.delta].every((v) => v === null || Number.isFinite(v)),
      )
    )
      return s
    localStorage.removeItem(CACHE)
  } catch {
    /* Continue in memory. */
  }
  return null
}

async function request(p: Place, signal: AbortSignal): Promise<Snapshot> {
  const params = new URLSearchParams({
    latitude: String(p.lat),
    longitude: String(p.lon),
    timezone: 'Asia/Tokyo',
    hourly: 'pressure_msl,temperature_2m,weather_code',
    past_hours: '12',
    forecast_hours: '241',
  })
  const res = await fetch('https://api.open-meteo.com/v1/forecast?' + params, {
    signal: AbortSignal.any([signal, AbortSignal.timeout(10000)]),
    cache: 'no-store',
  })
  if (res.status === 429) {
    const retry = res.headers.get('Retry-After')
    const ms = retry && (/^\d+$/.test(retry) ? Date.now() + Number(retry) * 1000 : Date.parse(retry))
    throw new Error(
      '取得回数の上限に達しました。' +
        (ms && Number.isFinite(ms)
          ? jst(ms).date + ' ' + jst(ms).clock + ' 以降に再試行してください。'
          : 'しばらくお待ちください。'),
    )
  }
  if (!res.ok) throw new Error('予報サービスに接続できません。')
  const hours = parseSeries((await res.json()).hourly, currentHour())
  return { key: placeKey(p), time: Date.now(), hours }
}

// The caller remounts this hook when the selected place changes.
export function useForecast(place: Place, persist: boolean) {
  const [snapshot, setSnapshot] = useState<Snapshot | null>(() => (persist ? cached(place) : null))
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [now, setNow] = useState(currentHour)
  const [revision, setRevision] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    let active = false
    let data = snapshot
    let timer: number
    async function check(force = false) {
      const hour = currentHour()
      setNow(hour)
      if (data && expired(data)) {
        data = null
        setSnapshot(null)
        if (persist) cached(place)
      }
      clearTimeout(timer)
      const due = Math.min((hour + 1) * HOUR, data ? data.time + 6 * HOUR : Infinity)
      timer = window.setTimeout(() => check(), due - Date.now() + 50)
      if (
        active ||
        (!force && data && Date.now() - data.time < HOUR && data.hours.at(-1)!.t >= hour + 240)
      )
        return
      active = true
      setLoading(true)
      setError('')
      try {
        const result = await request(place, signal)
        if (signal.aborted) return
        data = result
        setSnapshot(result)
        setNow(currentHour())
        if (persist && !place.gps) {
          try {
            localStorage.setItem(CACHE, JSON.stringify(result))
          } catch {
            /* Use memory only. */
          }
        }
      } catch (e) {
        if (!signal.aborted)
          setError(
            e instanceof Error && e.name === 'Error'
              ? e.message
              : '予報を取得できませんでした。通信環境をご確認ください。',
          )
      } finally {
        active = false
        if (!signal.aborted) setLoading(false)
      }
    }
    const resume = () => {
      if (!document.hidden) void check()
    }
    void check(revision > 0)
    document.addEventListener('visibilitychange', resume)
    window.addEventListener('online', resume)
    return () => {
      clearTimeout(timer)
      controller.abort()
      document.removeEventListener('visibilitychange', resume)
      window.removeEventListener('online', resume)
    }
  }, [place, persist, revision])
  return { snapshot, now, loading, error, refresh: () => setRevision((r) => r + 1) }
}
