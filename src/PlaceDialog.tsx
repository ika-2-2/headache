import { useEffect, useRef, useState } from 'react'
import { LocateFixed, Search, X } from 'lucide-react'
import { places, search, type Place } from './places'

type Props = { choose: (p: Place | null) => void; close: () => void; canClear: boolean }
export function PlaceDialog({ choose, close, canClear }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [text, setText] = useState('')
  const [remote, setRemote] = useState<Place[]>([])
  const [message, setMessage] = useState('')
  const [gps, setGps] = useState(false)
  const [gpsMessage, setGpsMessage] = useState('')
  const query = text.trim().replaceAll(/\s/g, '')
  const nearby = places.filter((p) => p.name.replace(' ', '').includes(query))
  const results = [...nearby, ...remote.filter((p) => !nearby.some((o) => o.name === p.name))]
  useEffect(() => {
    dialog.current?.showModal()
  }, [])
  useEffect(() => {
    setRemote([])
    setMessage('')
    if (!query) return
    if (query.length < 2) {
      setMessage('2文字以上で検索できます。')
      return
    }
    const controller = new AbortController()
    const timer = setTimeout(async () => {
      setMessage('検索中…')
      try {
        const list = await search(query, controller.signal)
        if (controller.signal.aborted) return
        setRemote(list)
        setMessage(
          list.length || nearby.length ? '' : '候補がありません。市・区まで入力してみてください。',
        )
      } catch {
        if (!controller.signal.aborted)
          setMessage('地名検索に接続できません。主要都市からお選びください。')
      }
    }, 350)
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [query])

  function locate() {
    if (!navigator.geolocation)
      return setGpsMessage('現在地を利用できません。主要都市からお選びください。')
    setGps(true)
    setGpsMessage('')
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        if (dialog.current?.open)
          choose({
            name: '現在地',
            gps: true,
            lat: Number(pos.coords.latitude.toFixed(2)),
            lon: Number(pos.coords.longitude.toFixed(2)),
          })
      },
      () => {
        setGps(false)
        setGpsMessage('現在地を取得できません。Chromeの権限を確認するか、地名からお選びください。')
      },
      { timeout: 10000 },
    )
  }

  return (
    <dialog
      ref={dialog}
      aria-labelledby="placeTitle"
      onCancel={close}
      onClick={(e) => {
        if (e.target === dialog.current) close()
      }}
    >
      <div className="picker">
        <div className="row">
          <h2 id="placeTitle">地点を選択</h2>
          <button onClick={close} aria-label="閉じる">
            <X />
          </button>
        </div>
        <p>
          地名と予報地点の座標を Open-Meteo に送信します。現在地は小数第2位に丸め、端末に保存しません。
        </p>
        <button className="locate" disabled={gps} onClick={locate}>
          <LocateFixed size={19} />
          {gps ? '取得中…' : '現在地を使う'}
        </button>
        {gpsMessage && <p role="alert">{gpsMessage}</p>}
        <label className="search">
          <Search size={18} />
          <input
            type="search"
            aria-label="地名検索"
            placeholder="市区町村名で検索"
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
        </label>
        {message && <p role="status">{message}</p>}
        <h3>{query && results.length ? '検索結果' : '主要都市'}</h3>
        <div className="cities">
          {(results.length ? results : places).map((p, i) => (
            <button key={i} onClick={() => choose(p)}>
              {p.name}
            </button>
          ))}
        </div>
        <div className="row">
          <small>
            地名データ <a href="https://www.geonames.org/">GeoNames</a>
          </small>
          {canClear && (
            <button className="clear" onClick={() => choose(null)}>
              保存地点と予報を削除
            </button>
          )}
        </div>
      </div>
    </dialog>
  )
}
