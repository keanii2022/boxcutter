// Switch for hearing the background sound. Only on the page when the address has ?air.
import { useSyncExternalStore } from 'react'
import { airs, currentAir, onAirChange, playAir } from '../ambience'
import './air.css'

export default function AirPicker() {
  const playing = useSyncExternalStore(onAirChange, currentAir, () => null)
  return (
    <div className="air" role="group" aria-label="Background sound">
      {airs.map((a, i) => (
        <button key={a.id} type="button" data-sound="none" aria-pressed={playing === a.id} onClick={() => playAir(playing === a.id ? null : a.id)}>
          {airs.length > 1 && <b>{i + 1}</b>} {a.name}
        </button>
      ))}
      <button type="button" data-sound="none" aria-pressed={playing === null} onClick={() => playAir(null)}>
        Off
      </button>
    </div>
  )
}
