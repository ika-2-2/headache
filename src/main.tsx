import { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleHelp,
  Clock3,
  MapPin,
  RefreshCw,
  TrendingDown,
  X,
} from 'lucide-react'
import { change, fixed, jst, level, levels, local, stamp, summarize, type Reading } from './forecast'
import { placeKey, tokyo, type Place } from './places'
import { savedPlace, savePlace, useForecast } from './useForecast'
import { PlaceDialog } from './PlaceDialog'
import { Weather } from './Weather'
import { Chart } from './Chart'
import './style.css'

function App() {
  const [chosen, setChosen] = useState<Place | null>(savedPlace)
  const [picker, setPicker] = useState(false)
  const [storageOK, setStorageOK] = useState(true)
  const place = chosen ?? tokyo
  function choose(p: Place | null) {
    if (p && chosen && placeKey(p) === placeKey(chosen) && !p.gps) {
      setPicker(false)
      return
    }
    if (!p?.gps) setStorageOK(savePlace(p))
    setChosen(p)
    setPicker(false)
  }
  return (
    <>
      <Dashboard
        key={placeKey(place) + !!chosen}
        place={place}
        initial={!chosen}
        open={() => setPicker(true)}
        storageOK={storageOK}
      />
      {picker && <PlaceDialog choose={choose} close={() => setPicker(false)} canClear={!!chosen} />}
    </>
  )
}

function Dashboard({
  place,
  initial,
  open,
  storageOK,
}: {
  place: Place
  initial: boolean
  open: () => void
  storageOK: boolean
}) {
  const { snapshot, now, loading, error, refresh } = useForecast(place, !initial && !place.gps)
  const updated = snapshot && jst(snapshot.time)
  const hours = snapshot?.hours
  const end = hours?.at(-1)?.t
  return (
    <>
      <header>
        <div className="wrap row">
          <div className="brand">
            <img src="./mark.svg" width="40" height="40" alt="" />
            気圧日和
          </div>
          <button className="place" onClick={open} aria-label={'地点を変更 ' + place.name}>
            <MapPin size={18} />
            <span>{place.name}</span>
            <ChevronDown size={17} />
          </button>
        </div>
      </header>
      <main className="wrap">
        <div className="row title">
          <h1>気圧グラフ</h1>
          <button onClick={refresh} className="refresh" disabled={loading} aria-label="予報を更新">
            {loading
              ? '取得中…'
              : updated
                ? (updated.date === local(now).date ? '' : updated.date + ' ') + updated.clock + ' 取得'
                : '更新'}{' '}
            <RefreshCw className={loading ? 'spin' : ''} size={16} />
          </button>
        </div>
        {!storageOK && <p role="alert">保存領域を利用できません。Chromeの設定をご確認ください。</p>}
        {error && (
          <div className="notice" role="alert">
            <span>
              {error} {updated && '保存済みの予報を表示中です。'}
            </span>
            <button onClick={refresh}>再試行</button>
          </div>
        )}
        {hours && end !== undefined && (
          <>
            {(end < now + 240 ||
              hours.some(
                (h) => h.p === null || h.code === null || h.temp === null || h.delta === null,
              )) && <p className="notice">一部の予報が未取得です。表示範囲は {stamp(end)} までです。</p>}
            <Forecast hours={hours} now={now} />
          </>
        )}
        {!hours && !error && (
          <div className="panel waiting" role="status">
            <RefreshCw className="spin" />
            気圧の予報を取得中…
          </div>
        )}
        {initial && (
          <button onClick={open} className="hint">
            <MapPin size={16} />
            初期表示は東京です。地点を選んで保存
            <ChevronRight size={16} />
          </button>
        )}
        <footer>
          <span>日本時間・海面更正気圧の予報値です。先の日付ほど予報が変わることがあります。</span>
          <span>
            気象データ <a href="https://open-meteo.com/">Open-Meteo</a>（
            <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>）／
            変化量・日別集計・色分けは独自に加工
          </span>
        </footer>
      </main>
    </>
  )
}

function Forecast({ hours, now }: { hours: Reading[]; now: number }) {
  const [cursor, setCursor] = useState<{ t: number; anchor: number } | null>(null)
  const first = hours[0].t,
    last = hours.at(-1)!.t
  const t = Math.max(first, Math.min(cursor?.t ?? now, last))
  const selected = hours[t - first]
  const when = local(t)
  const kind = level(selected.delta)
  const status = levels[kind]
  const days = summarize(hours, now)
  function select(hour: number, anchor = hour - 6) {
    setCursor({ t: Math.min(last, Math.max(first, hour)), anchor })
  }
  useEffect(() => {
    function move(e: KeyboardEvent) {
      if (document.querySelector('dialog[open]') || e.altKey || e.metaKey || e.ctrlKey) return
      if (['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) {
        e.preventDefault()
        if (e.key === 'Home') setCursor(null)
        else if (e.key === 'End') {
          // Keep the requested horizon even while the new hour is loading.
          setCursor({ t: now + 240, anchor: now + 234 })
        } else select(t + (e.key === 'ArrowLeft' ? -1 : 1))
      }
    }
    window.addEventListener('keydown', move)
    return () => window.removeEventListener('keydown', move)
  }, [t, first, last, now])
  const strip = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const list = strip.current
    const active = list?.querySelector<HTMLElement>('[aria-pressed=true]')
    if (list && active && list.scrollWidth > list.clientWidth)
      list.scrollLeft = active.offsetLeft - (list.clientWidth - active.offsetWidth) / 2
  }, [when.date])

  return (
    <div className="layout">
      <section className="panel overview" aria-label="時間ごとの予報">
        <div className="reading" aria-live="polite">
          <div className="time">
            <small>
              {when.date}（{when.weekday}）
            </small>
            <strong>
              {when.hour}
              <em>時</em>
              {t === now && <b>今</b>}
            </strong>
          </div>
          <div className="pressure">
            <small>気圧</small>
            <strong>
              {selected.p === null ? '—' : fixed(selected.p)} <em>hPa</em>
            </strong>
          </div>
          <div className="change">
            <small>
              {local(t - 6).hour}〜{when.hour}時の変化
            </small>
            <strong>
              {selected.delta === null ? '—' : change(selected.delta)} <em>hPa</em>
            </strong>
          </div>
          <span className={'badge ' + kind}>
            {status.arrow} {status.name}
          </span>
          <div className="conditions">
            <Weather reading={selected} label size={26} />
            <strong>
              {selected.temp?.toFixed(1) ?? '—'}
              <em> ℃</em>
            </strong>
          </div>
        </div>
        <Chart hours={hours} selected={t} now={now} anchor={cursor?.anchor ?? now - 6} select={select} />
        <nav aria-label="時刻の移動">
          <button disabled={t === first} onClick={() => select(t - 1)}>
            <ChevronLeft size={17} />
            1時間前
          </button>
          <button className="now" onClick={() => setCursor(null)}>
            <Clock3 size={17} />
            今へ
          </button>
          <button disabled={t === last} onClick={() => select(t + 1)}>
            1時間後
            <ChevronRight size={17} />
          </button>
        </nav>
        <Legend />
      </section>
      <aside className="panel">
        <h2>
          <CalendarDays size={19} />
          10日先までの予報
        </h2>
        <div className="columns">
          <span>日付</span>
          <span>天気</span>
          <span>
            最大低下量 <small>hPa</small>
          </span>
        </div>
        <div className="days" ref={strip}>
          {days.map(({ start, end, target, drop, partial }) => {
            const d = local(start),
              e = local(end)
            const range =
              d.hour !== 0 || e.hour !== 23
                ? d.hour === e.hour
                  ? d.hour + '時'
                  : d.hour + '〜' + e.hour + '時'
                : ''
            return (
              <button
                key={start}
                aria-pressed={when.date === d.date}
                title={stamp(target.t) + 'へ移動'}
                onClick={() => select(target.t)}
              >
                <span className="day">
                  <span>
                    {d.date} <span className={'weekday w' + d.day}>{d.weekday}</span>
                  </span>
                  {(range || partial) && <small>{partial ? '一部欠測' : range}</small>}
                </span>
                <Weather reading={target} size={20} />
                <span className={'drop ' + level(drop === null ? null : -drop)}>
                  {drop === null ? (
                    '不明'
                  ) : (
                    <>
                      {drop > 0 && <TrendingDown size={15} />}
                      {fixed(drop)}
                    </>
                  )}
                </span>
              </button>
            )
          })}
        </div>
      </aside>
    </div>
  )
}

function Legend() {
  const ref = useRef<HTMLDialogElement>(null)
  return (
    <>
      <button
        className="legend"
        onClick={() => ref.current?.showModal()}
        aria-label="気圧変化の目安と計算方法"
      >
        {(['mild', 'fall', 'sharp', 'rise'] as const).map((key) => (
          <span key={key} className={key}>
            <b>{levels[key].arrow}</b>
            {levels[key].name}
          </span>
        ))}
        <CircleHelp size={17} />
      </button>
      <dialog
        ref={ref}
        onClick={(e) => {
          if (e.target === ref.current) ref.current?.close()
        }}
      >
        <div className="guide">
          <div className="row">
            <h2>気圧変化の目安</h2>
            <button aria-label="閉じる" onClick={() => ref.current?.close()}>
              <X />
            </button>
          </div>
          <p>選択した時刻の気圧から6時間前の気圧を引いた値です。単位は hPa です。</p>
          {Object.entries(levels).map(([key, l]) => (
            <div className="row rule" key={key}>
              <span className={'badge ' + key}>
                {l.arrow} {l.name}
              </span>
              {l.range}
            </div>
          ))}
          <p>
            最大低下量はその日の各時刻で比べた下がり幅の最大値です。日付を選ぶとその時刻に移ります。低下しない日は最初の時刻を表示します。
          </p>
          <p>色分けはこのアプリ独自の目安です。体調や頭痛の発生を予測するものではありません。</p>
        </div>
      </dialog>
    </>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
