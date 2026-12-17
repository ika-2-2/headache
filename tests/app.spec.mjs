import { test, expect } from '@playwright/test'

const start = Date.parse('2026-12-17T10:35:00+09:00')
function forecast(now = start, base = 1015) {
  const time = Array.from(
    { length: 253 },
    (_, i) => new Date(now + (i - 12 + 9) * 3600000).toISOString().slice(0, 14) + '00',
  )
  return {
    hourly: {
      time,
      pressure_msl: time.map((_, i) => base - (i % 24) * 0.5),
      temperature_2m: time.map(() => 7),
      weather_code: time.map(() => 1),
    },
  }
}

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(start)
  await page.route('https://geocoding-api.open-meteo.com/**', (route) => route.fulfill({ json: {} }))
  await page.route('https://api.open-meteo.com/**', (route) => route.fulfill({ json: forecast() }))
})

test('PCで日付・時刻を選択し、取得済み範囲は通信しない', async ({ page }) => {
  let calls = 0
  page.on('request', (r) => {
    if (r.url().includes('/v1/forecast')) calls++
  })
  await page.goto('/')
  const chart = page.getByRole('slider')
  await expect(chart).toHaveAttribute('aria-valuetext', '12/17 10時')
  await expect(page.locator('.days button')).toHaveCount(11)
  await page.locator('.days button').nth(7).click()
  await expect(chart).toHaveAttribute('aria-valuetext', /^12\/24 /)
  await page.keyboard.press('End')
  await expect(chart).toHaveAttribute('aria-valuetext', '12/27 10時')
  await expect(page.getByText('1時間後')).toBeDisabled()
  await page.keyboard.press('ArrowLeft')
  await expect(chart).toHaveAttribute('aria-valuetext', '12/27 9時')
  await page.getByText('今へ').click()
  await expect(chart).toHaveAttribute('aria-valuetext', '12/17 10時')
  expect(calls).toBe(1)
  await page.clock.setFixedTime(start + 3600000)
  await page.route('https://api.open-meteo.com/**', (r) =>
    r.fulfill({ json: forecast(start + 3600000) }),
  )
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
  await expect(chart).toHaveAttribute('aria-valuetext', '12/17 11時')
  await expect(page.locator('.refresh')).toHaveText('11:35 取得')
  await page.keyboard.press('End')
  await expect(chart).toHaveAttribute('aria-valuetext', '12/27 11時')
})

test('位置情報拒否、検索0件、保存・復元・失敗時のキャッシュ・削除', async ({ page }) => {
  await page.addInitScript(() =>
    Object.defineProperty(navigator, 'geolocation', {
      value: { getCurrentPosition: (_, fail) => fail() },
    }),
  )
  await page.goto('/')
  await page.locator('.place').click()
  await page.locator('.locate').click()
  await expect(page.getByRole('alert')).toContainText('現在地を取得できません')
  await page.getByRole('searchbox').fill('見つからない場所')
  await expect(page.getByRole('status')).toContainText('候補がありません')
  await page.getByText('北海道 札幌市').click()
  await expect(page.getByRole('slider')).toBeVisible()
  await page.route('https://api.open-meteo.com/**', (r) =>
    r.fulfill({
      status: 429,
      headers: { 'Retry-After': '120', 'Access-Control-Expose-Headers': 'Retry-After' },
    }),
  )
  await page.reload()
  await expect(page.locator('.place')).toContainText('札幌市')
  await page.locator('.refresh').click()
  await expect(page.getByRole('alert')).toContainText('10:37')
  await expect(page.getByRole('slider')).toBeVisible()
  await page.locator('.place').click()
  await page.locator('.clear').click()
  await expect(page.getByRole('slider')).toHaveCount(0)
  expect(await page.evaluate(() => localStorage.length)).toBe(0)
})

test('地点を切り替えたら前の応答を破棄する', async ({ page }) => {
  let finish
  const wait = new Promise((resolve) => (finish = resolve))
  await page.route('https://api.open-meteo.com/**', async (r) => {
    if (r.request().url().includes('35.68')) {
      await wait
      await r.fulfill({ json: forecast() })
    } else await r.fulfill({ json: forecast(start, 1000) })
  })
  await page.goto('/')
  await page.locator('.place').click()
  await page.getByText('大阪府 大阪市').click()
  await expect(page.locator('.pressure')).toContainText('994.0')
  finish()
  await page.waitForTimeout(100)
  await expect(page.locator('.pressure')).toContainText('994.0')
})

test.describe('スマホ幅', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } })
  test('タップ・スワイプ・日付移動', async ({ page }) => {
    await page.goto('/')
    const chart = page.getByRole('slider')
    await expect(chart).toBeVisible()
    const box = await chart.boundingBox()
    await page.touchscreen.tap(box.x + box.width * 0.7, box.y + 150)
    const before = Number(await chart.getAttribute('aria-valuenow'))
    const cdp = await page.context().newCDPSession(page)
    for (const [type, x] of [
      ['touchStart', 285],
      ['touchMove', 245],
      ['touchMove', 130],
      ['touchEnd', 130],
    ]) {
      await cdp.send('Input.dispatchTouchEvent', {
        type,
        touchPoints: type === 'touchEnd' ? [] : [{ x, y: box.y + 150 }],
      })
    }
    await expect
      .poll(async () => Number(await chart.getAttribute('aria-valuenow')))
      .toBeGreaterThan(before)
    await page.locator('.days button').last().tap()
    await expect(chart).toHaveAttribute('aria-valuetext', /^12\/27 /)
    await page.getByText('今へ').tap()
    await expect(chart).toHaveAttribute('aria-valuetext', '12/17 10時')
    for (const width of [320, 390, 768, 1280]) {
      await page.setViewportSize({ width, height: 850 })
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
    }
  })
})

test('現在地は丸めて送信し、端末に記録しない', async ({ page }) => {
  await page.addInitScript(() =>
    Object.defineProperty(navigator, 'geolocation', {
      value: {
        getCurrentPosition: (ok) => ok({ coords: { latitude: 35.123456, longitude: 139.567898 } }),
      },
    }),
  )
  await page.goto('/')
  await page.locator('.place').click()
  const nextRequest = page.waitForRequest((r) => r.url().includes('latitude=35.12'))
  await page.locator('.locate').click()
  const params = new URL((await nextRequest).url()).searchParams
  expect(params.get('latitude')).toBe('35.12')
  expect(params.get('longitude')).toBe('139.57')
  await expect(page.getByRole('slider')).toBeVisible()
  expect(await page.evaluate(() => localStorage.length)).toBe(0)
})

test('欠測時の案内、保存期限を過ぎた後の通信失敗', async ({ page }) => {
  const json = forecast()
  json.hourly.pressure_msl[12] = null
  json.hourly.pressure_msl.pop()
  await page.route('https://api.open-meteo.com/**', (r) => r.fulfill({ json }))
  await page.goto('/')
  await page.locator('.place').click()
  await page.getByText('北海道 札幌市').click()
  await expect(page.locator('.pressure')).toContainText('—')
  await expect(page.locator('.notice')).toContainText('12/27 9時')
  await page.clock.setFixedTime(start + 6 * 3600000)
  await page.route('https://api.open-meteo.com/**', (r) => r.abort())
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
  await expect(page.getByRole('alert')).toContainText('通信環境')
  await expect(page.getByRole('slider')).toHaveCount(0)
  expect(await page.evaluate(() => localStorage.getItem('biyori-forecast-v1'))).toBeNull()
})

test('保存地点での初期表示と時刻移動の応答時間', async ({ page }) => {
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Network.enable')
  await cdp.send('Network.emulateNetworkConditions', {
    offline: false,
    latency: 100,
    downloadThroughput: 1250000,
    uploadThroughput: 1250000,
  })
  await page.addInitScript(() => {
    localStorage.setItem('biyori-place-v1', JSON.stringify({ name: '東京都 千代田区', lat: 35.68, lon: 139.76 }))
    localStorage.removeItem('biyori-forecast-v1')
  })
  await page.route('https://api.open-meteo.com/**', async (r) => {
    await new Promise((resolve) => setTimeout(resolve, 900))
    await r.fulfill({ json: forecast() })
  })
  const times = []
  for (let i = 0; i < 5; i++) {
    // Use the runner clock, independent of the page's fixed forecast date.
    const started = performance.now()
    await page.goto('/')
    await page.locator('.chart > svg').waitFor()
    times.push(Math.round(performance.now() - started))
  }
  const response = await page.evaluate(async () => {
    const started = performance.now()
    const current = document.querySelector('.time').innerText
    document.querySelector('nav button:last-child').click()
    await new Promise(requestAnimationFrame)
    if (document.querySelector('.time').innerText === current) throw new Error('時刻が更新されていません')
    return Math.round(performance.now() - started)
  })
  console.log('初期表示 (ms)', times, '時刻変更 (ms)', response)
  expect(times.sort((a, b) => a - b)[2]).toBeLessThan(3000)
  expect(response).toBeLessThan(100)
})
