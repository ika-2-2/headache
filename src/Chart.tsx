import { useLayoutEffect, useRef, useState } from 'react'
import { local, levels, level, stamp, type Reading } from './forecast'
import { Weather } from './Weather'

const clamp = (n: number, low: number, high: number) => Math.max(low, Math.min(n, high))
type Props = {
  hours: Reading[]
  now: number
  selected: number
  anchor: number
  select: (hour: number, anchor: number) => void
}

export function Chart({ hours, now, selected, anchor, select }: Props) {
  const box = useRef<HTMLDivElement>(null)
  const drag = useRef<{ x: number; start: number; selected: number; moved: boolean } | null>(null)
  const [width, setWidth] = useState(0)
  useLayoutEffect(() => {
    const observer = new ResizeObserver(([entry]) => setWidth(Math.floor(entry.contentRect.width)))
    observer.observe(box.current!)
    return () => observer.disconnect()
  }, [])

  const first = hours[0].t,
    last = hours.at(-1)!.t
  const span = Math.min(width >= 680 ? 48 : 24, last - first)
  const start = clamp(anchor, Math.max(first, selected - span), Math.min(selected, last - span))
  const visible = hours.slice(start - first, start - first + span + 1)
  const x0 = 47,
    right = width - 19,
    step = (right - x0) / span
  const x = (t: number) => x0 + (t - start) * step
  const interval = step * 3 < 34 ? 6 : 3
  const ticks = visible.filter((h) => local(h.t).hour % interval === 0)
  const dates = visible.filter((h) => h.t === start || local(h.t).hour === 0)
  const bandTop = 108,
    top = 137,
    bottom = width < 500 ? 336 : 383
  const pressures = visible.flatMap((h) => (h.p === null ? [] : [h.p / 10]))
  const lo = Math.min(...pressures),
    hi = Math.max(...pressures)
  const unit = hi - lo <= 8 ? 2 : hi - lo <= 21 ? 5 : Math.ceil((hi - lo) / 50) * 10
  const center = pressures.length ? Math.round((hi + lo) / (2 * unit)) * unit : 1010
  const y = (p: number) => (top + bottom) / 2 - ((p / 10 - center) * (bottom - top)) / (6 * unit)
  const current = hours[selected - first]
  const runs: { key: keyof typeof levels; from: number; to: number }[] = []
  let path = ''
  visible.forEach((h, i) => {
    const key = level(h.delta)
    const prev = runs.at(-1)
    if (prev?.key === key) prev.to = h.t
    else runs.push({ key, from: h.t, to: h.t })
    if (h.p !== null) path += (visible[i - 1]?.p == null ? 'M' : 'L') + x(h.t) + ' ' + y(h.p)
  })

  return (
    <div
      className="chart"
      ref={box}
      role="slider"
      tabIndex={0}
      aria-label="気圧グラフの時刻"
      aria-valuemin={first}
      aria-valuemax={last}
      aria-valuenow={selected}
      aria-valuetext={stamp(selected)}
      onPointerDown={(e) => {
        if (!e.isPrimary || e.button !== 0) return
        e.currentTarget.setPointerCapture(e.pointerId)
        drag.current = { x: e.clientX, start, selected, moved: false }
      }}
      onPointerMove={(e) => {
        const d = drag.current
        if (!d || !e.isPrimary || (Math.abs(d.x - e.clientX) < 5 && !d.moved)) return
        d.moved = true
        const shift = Math.round((d.x - e.clientX) / step)
        select(clamp(d.selected + shift, first, last), clamp(d.start + shift, first, last - span))
      }}
      onPointerUp={(e) => {
        if (!e.isPrimary) return
        if (drag.current && !drag.current.moved) {
          const offset = e.clientX - e.currentTarget.getBoundingClientRect().left - x0
          select(start + clamp(Math.round(offset / step), 0, span), start)
        }
        drag.current = null
      }}
      onPointerCancel={() => (drag.current = null)}
    >
      {width > 100 && (
        <>
          <svg width={width} height={bottom + 15} aria-hidden="true">
            <rect width={width} height={bandTop} fill="#f4f8fb" />
            {dates.map((h, i) => {
              const l = i === 0 ? 0 : x(h.t),
                r = dates[i + 1] ? x(dates[i + 1].t) : width
              const d = local(h.t)
              return (
                <g key={h.t}>
                  <rect
                    x={l}
                    width={r - l}
                    height={28}
                    fill={d.date === local(now).date ? '#e0f4f3' : '#e8eff5'}
                  />
                  {r - l > 43 && (
                    <text x={(l + r) / 2} y={19} className="dateLabel">
                      {d.date}
                      {r - l >= 82 && '（' + d.weekday + '）'}
                    </text>
                  )}
                </g>
              )
            })}
            {runs.map(({ key, from, to }) => {
              if (key === 'normal' || key === 'missing') return null
              const l = Math.max(x0 - 5, x(from) - step / 2),
                r = Math.min(width, x(to) + step / 2)
              const { name, arrow } = levels[key]
              return (
                <g key={from} className={key}>
                  <rect
                    x={l}
                    y={bandTop}
                    width={r - l}
                    height={bottom - bandTop}
                    fill="var(--tint)"
                    opacity=".76"
                  />
                  {r - l >= 15 && (
                    <text x={(l + r) / 2} y={bandTop + 17} className="bandText">
                      {arrow}
                      {r - l >= 70 && name}
                    </text>
                  )}
                </g>
              )
            })}
            {ticks.map((h) => (
              <g key={h.t}>
                <text x={x(h.t)} y="46">
                  {local(h.t).hour}時
                </text>
                <text x={x(h.t)} y="98">
                  {h.temp === null ? '—' : Math.round(h.temp) + '°'}
                </text>
                <line x1={x(h.t)} x2={x(h.t)} y1={top} y2={bottom} className="grid" />
              </g>
            ))}
            {dates.slice(1).map((h) => (
              <line key={h.t} x1={x(h.t)} x2={x(h.t)} y1="0" y2={bottom} stroke="#c1d0dc" />
            ))}
            <text x="20" y={98}>
              hPa
            </text>
            {Array.from({ length: 7 }, (_, i) => center + (i - 3) * unit).map((p) => (
              <g key={p}>
                <text x={20} y={y(p * 10) + 4}>
                  {p}
                </text>
                <line
                  x1={x0 - 5}
                  x2={width}
                  y1={y(p * 10)}
                  y2={y(p * 10)}
                  className="grid"
                  strokeDasharray="3 3"
                />
              </g>
            ))}
            {selected !== now && now >= start && now <= start + span && (
              <g>
                <line
                  x1={x(now)}
                  x2={x(now)}
                  y1={top}
                  y2={bottom}
                  stroke="#087c80"
                  strokeDasharray="5 4"
                />
                <text x={x(now)} y={bottom - 7} className="dateLabel">
                  今
                </text>
              </g>
            )}
            <path
              d={path}
              fill="none"
              stroke="#2780df"
              strokeWidth="3.4"
              strokeLinejoin="round"
              strokeLinecap="round"
            />
            {visible.map(
              (h, i) =>
                h.p !== null &&
                (h.t % 3 === 0 || visible[i - 1]?.p == null || visible[i + 1]?.p == null) && (
                  <circle
                    key={h.t}
                    cx={x(h.t)}
                    cy={y(h.p)}
                    r="2.7"
                    fill="white"
                    stroke="#2780df"
                    strokeWidth="1.7"
                  />
                ),
            )}
            <line
              x1={x(selected)}
              x2={x(selected)}
              y1={top}
              y2={bottom}
              stroke="#20516b"
              strokeWidth="1.6"
            />
            {current.p !== null && (
              <circle
                cx={x(selected)}
                cy={y(current.p)}
                r="6"
                stroke="white"
                strokeWidth="2.5"
                fill="#176acf"
              />
            )}
            <path d={'M' + (x(selected) - 6) + ' ' + top + 'h12l-6 7z'} fill="#20516b" />
          </svg>
          {ticks.map((h) => (
            <span className="weatherTick" key={h.t} style={{ left: x(h.t) }}>
              <Weather reading={h} />
            </span>
          ))}
        </>
      )}
    </div>
  )
}
