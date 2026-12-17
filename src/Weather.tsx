import { Cloud, CloudFog, CloudLightning, CloudRain, CloudSun, Moon, Snowflake, Sun } from 'lucide-react'
import { local, type Reading } from './forecast'

function conditions({ code, t }: Reading) {
  const { hour } = local(t)
  const night = hour < 6 || hour >= 18
  if (code === null) return null
  if (code >= 95) return [CloudLightning, '雷雨', 'rain'] as const
  if (
    (code >= 71 && code <= 77) ||
    code >= 85 ||
    code === 56 ||
    code === 57 ||
    code === 66 ||
    code === 67
  )
    return [Snowflake, '雪・氷', 'snow'] as const
  if (code >= 51) return [CloudRain, '雨', 'rain'] as const
  if (code >= 45) return [CloudFog, '霧', 'cloud'] as const
  if (code === 3 || (night && code === 2)) return [Cloud, 'くもり', 'cloud'] as const
  if (code === 2) return [CloudSun, '晴れ時々くもり', 'partly'] as const
  return night ? ([Moon, '晴れ', 'moon'] as const) : ([Sun, '晴れ', 'sun'] as const)
}

export function Weather({
  reading,
  size = 22,
  label = false,
}: {
  reading: Reading
  size?: number
  label?: boolean
}) {
  const result = conditions(reading)
  if (!result) return <span>—</span>
  const [Icon, name, style] = result
  return (
    <span className={'weather ' + style} title={name}>
      <Icon size={size} strokeWidth={2} role="img" aria-label={name} />
      {label && name}
    </span>
  )
}
