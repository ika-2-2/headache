import { test } from 'node:test'
import assert from 'node:assert/strict'
import { level, local, parseSeries, summarize, HOUR } from '../src/forecast.ts'

function sample(start) {
  const now = Date.parse(start + '+09:00') / HOUR
  const time = Array.from({ length: 253 }, (_, i) =>
    new Date((now + i - 12 + 9) * HOUR).toISOString().slice(0, 16),
  )
  return {
    now,
    data: {
      time,
      pressure_msl: time.map(() => 1012.3),
      temperature_2m: time.map(() => 12),
      weather_code: time.map(() => 3),
    },
  }
}

test('正時を含めて241点を取り、年越し・月末・閏日を日本時間で処理する', () => {
  for (const [start, end] of [
    ['2026-12-17T10:00', '12/27'],
    ['2026-12-31T23:00', '1/10'],
    ['2028-02-19T00:00', '2/29'],
  ]) {
    const { now, data } = sample(start)
    const hours = parseSeries(data, now)
    const days = summarize(hours, now)
    assert.equal(hours.length, 247)
    assert.equal(hours.at(-1).t, now + 240)
    assert.equal(local(hours.at(-1).t).date, end)
    assert.equal(days.length, 11)
    assert.equal(days[0].start, now)
    assert.equal(days[0].target.t, now)
    assert.equal(days.at(-1).end, now + 240)
    assert.equal(local(now).hour, Number(start.slice(-5, -3)))
  }
})

test('各境界値とその前後の0.1 hPaを区別する', () => {
  for (const [n, expected] of [
    [-60, ['sharp', 'sharp', 'fall']],
    [-40, ['fall', 'fall', 'mild']],
    [-20, ['mild', 'mild', 'normal']],
    [40, ['normal', 'rise', 'rise']],
  ])
    assert.deepEqual([n - 1, n, n + 1].map(level), expected)
  assert.equal(level(null), 'missing')
})

test('前日21時からの低下を翌3時に集計し、同値なら早い方を選ぶ', () => {
  const { now, data } = sample('2026-12-17T21:00')
  data.pressure_msl[18] = 1007.1
  data.pressure_msl[19] = 1007.1
  const days = summarize(parseSeries(data, now), now)
  assert.equal(days[0].drop, 0)
  assert.equal(days[1].drop, 52)
  assert.equal(days[1].target.t, now + 6)
})

test('欠測をゼロとして扱わず、末尾が欠けた場合は最終取得時刻までに制限する', () => {
  const { now, data } = sample('2026-12-17T10:00')
  data.pressure_msl[12] = null
  data.pressure_msl.fill(null, 26, 50)
  data.time.pop()
  const hours = parseSeries(data, now)
  assert.equal(hours[6].p, null)
  assert.equal(hours[12].delta, null)
  assert.equal(hours.at(-1).t, now + 239)
  const days = summarize(hours, now)
  assert.equal(days[0].partial, true)
  assert.equal(days[1].drop, null)
  data.pressure_msl.fill(null)
  assert.throws(() => parseSeries(data, now))
})
