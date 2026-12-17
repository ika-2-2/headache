export const HOUR = 3600000
export const currentHour = () => Math.floor(Date.now() / HOUR)
const pad = (n: number) => String(n).padStart(2, '0')

// Internal time is an absolute hour. Use UTC getters on the JST-shifted value
// so that changing the device time zone never changes the calendar day.
export function jst(time: number) {
  const d = new Date(time + 9 * HOUR)
  const day = d.getUTCDay()
  return {
    date: d.getUTCMonth() + 1 + '/' + d.getUTCDate(),
    weekday: '日月火水木金土'[day],
    day,
    hour: d.getUTCHours(),
    clock: pad(d.getUTCHours()) + ':' + pad(d.getUTCMinutes()),
  }
}
export const local = (hour: number) => jst(hour * HOUR)
export const stamp = (hour: number) => local(hour).date + ' ' + local(hour).hour + '時'
export const fixed = (value: number) => (value / 10).toFixed(1)
export const change = (n: number) => (n > 0 ? '+' : n < 0 ? '−' : '') + fixed(Math.abs(n))

export const levels = {
  sharp: { name: '急低下', arrow: '⇊', range: '−6.0 以下' },
  fall: { name: '低下', arrow: '↓', range: '−6.0 超 〜 −4.0 以下' },
  mild: { name: 'やや低下', arrow: '↘', range: '−4.0 超 〜 −2.0 以下' },
  normal: { name: '通常', arrow: '→', range: '−2.0 超 〜 ＋4.0 未満' },
  rise: { name: '上昇', arrow: '↑', range: '＋4.0 以上' },
  missing: { name: '比較なし', arrow: '–', range: 'データ不足' },
}
export function level(d: number | null): keyof typeof levels {
  if (d === null) return 'missing'
  if (d <= -60) return 'sharp'
  if (d <= -40) return 'fall'
  if (d <= -20) return 'mild'
  return d >= 40 ? 'rise' : 'normal'
}

export type Reading = {
  t: number
  p: number | null // tenths of a hPa
  temp: number | null
  code: number | null
  delta: number | null
}

type Series = {
  time: string[]
  pressure_msl: unknown[]
  temperature_2m: unknown[]
  weather_code: unknown[]
}
const numberOrNull = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) ? x : null)

export function parseSeries(data: Series, now: number): Reading[] {
  const byTime = new Map<number, number>()
  data.time.forEach((iso, i) => byTime.set(Date.parse(iso + '+09:00') / HOUR, i))
  const pressure = (t: number) => {
    const n = numberOrNull(data.pressure_msl[byTime.get(t) ?? -1])
    return n === null ? null : Math.round(n * 10)
  }
  const hours: Reading[] = []
  for (let t = now - 6; t <= now + 240; t++) {
    const i = byTime.get(t) ?? -1
    const p = pressure(t)
    const before = pressure(t - 6)
    hours.push({
      t,
      p,
      temp: numberOrNull(data.temperature_2m[i]),
      code: numberOrNull(data.weather_code[i]),
      delta: p === null || before === null ? null : p - before,
    })
  }
  while (hours.length && hours.at(-1)?.p === null) hours.pop()
  if (hours.length < 7) throw new Error('気圧の予報データがありません。')
  return hours
}

export function summarize(hours: Reading[], now: number) {
  const groups = new Map<string, Reading[]>()
  for (const h of hours) {
    if (h.t < now || h.t > now + 240) continue
    const key = local(h.t).date
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key)!.push(h)
  }
  return Array.from(groups.values(), (group) => {
    const valid = group.filter((h) => h.delta !== null)
    const best = valid.reduce((a, b) => (b.delta! < Math.min(a.delta!, 0) ? b : a), valid[0])
    return {
      start: group[0].t,
      end: group.at(-1)!.t,
      target: best ?? group[0],
      partial: valid.length !== group.length,
      drop: best ? Math.max(0, -best.delta!) : null,
    }
  })
}
