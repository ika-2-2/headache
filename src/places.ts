export type Place = { name: string; lat: number; lon: number; gps?: boolean }

// Approximate city centers. Keep local choices available without geocoding.
const cities: [string, number, number][] = [
  ['北海道 札幌市', 43.06, 141.35],
  ['青森県 青森市', 40.82, 140.74],
  ['岩手県 盛岡市', 39.7, 141.15],
  ['宮城県 仙台市', 38.27, 140.87],
  ['秋田県 秋田市', 39.72, 140.1],
  ['山形県 山形市', 38.25, 140.34],
  ['福島県 福島市', 37.76, 140.47],
  ['茨城県 水戸市', 36.37, 140.47],
  ['栃木県 宇都宮市', 36.56, 139.88],
  ['群馬県 前橋市', 36.39, 139.06],
  ['埼玉県 さいたま市', 35.86, 139.65],
  ['千葉県 千葉市', 35.61, 140.11],
  ['東京都 千代田区', 35.68, 139.76],
  ['神奈川県 横浜市', 35.45, 139.64],
  ['新潟県 新潟市', 37.92, 139.04],
  ['富山県 富山市', 36.7, 137.21],
  ['石川県 金沢市', 36.56, 136.66],
  ['福井県 福井市', 36.06, 136.22],
  ['山梨県 甲府市', 35.66, 138.57],
  ['長野県 長野市', 36.65, 138.19],
  ['岐阜県 岐阜市', 35.42, 136.76],
  ['静岡県 静岡市', 34.98, 138.38],
  ['愛知県 名古屋市', 35.18, 136.91],
  ['三重県 津市', 34.72, 136.51],
  ['滋賀県 大津市', 35.02, 135.85],
  ['京都府 京都市', 35.01, 135.77],
  ['大阪府 大阪市', 34.69, 135.5],
  ['兵庫県 神戸市', 34.69, 135.2],
  ['奈良県 奈良市', 34.68, 135.8],
  ['和歌山県 和歌山市', 34.23, 135.17],
  ['鳥取県 鳥取市', 35.5, 134.24],
  ['島根県 松江市', 35.47, 133.05],
  ['岡山県 岡山市', 34.66, 133.92],
  ['広島県 広島市', 34.39, 132.46],
  ['山口県 山口市', 34.18, 131.47],
  ['徳島県 徳島市', 34.07, 134.56],
  ['香川県 高松市', 34.34, 134.05],
  ['愛媛県 松山市', 33.84, 132.77],
  ['高知県 高知市', 33.56, 133.53],
  ['福岡県 福岡市', 33.59, 130.4],
  ['佐賀県 佐賀市', 33.26, 130.3],
  ['長崎県 長崎市', 32.75, 129.88],
  ['熊本県 熊本市', 32.8, 130.71],
  ['大分県 大分市', 33.24, 131.61],
  ['宮崎県 宮崎市', 31.91, 131.42],
  ['鹿児島県 鹿児島市', 31.6, 130.56],
  ['沖縄県 那覇市', 26.21, 127.68],
]
export const places: Place[] = cities.map(([name, lat, lon]) => ({ name, lat, lon }))
export const tokyo = places[12]
export const placeKey = (p: Place) => [p.name, p.lat, p.lon, !!p.gps].join('/')

type GeoResult = { name: string; admin1?: string; latitude: number; longitude: number }
export async function search(query: string, signal: AbortSignal): Promise<Place[]> {
  const params = new URLSearchParams({ name: query, language: 'ja', countryCode: 'JP', count: '10' })
  const res = await fetch('https://geocoding-api.open-meteo.com/v1/search?' + params, {
    signal: AbortSignal.any([signal, AbortSignal.timeout(10000)]),
  })
  if (!res.ok) throw new Error()
  const data: { results?: GeoResult[] } = await res.json()
  return (data.results ?? []).map((r) => ({
    name: [r.admin1, r.name].filter(Boolean).join(' '),
    lat: r.latitude,
    lon: r.longitude,
  }))
}
