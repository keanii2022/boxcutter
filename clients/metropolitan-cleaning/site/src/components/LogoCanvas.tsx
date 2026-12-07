import { Canvas, useFrame, useLoader, useThree } from '@react-three/fiber'
import { Suspense, useEffect, useRef, type RefObject } from 'react'
import { PMREMGenerator, type Group } from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'

// The logo with the real San Francisco skyline. ?logo=original spins the owner's first version, for comparing.
const MODEL = new URLSearchParams(location.search).get('logo') === 'original' ? '/models/logo.glb' : '/models/logo-sf.glb'
const TURN_SECONDS = 24
const BASE_SPEED = (Math.PI * 2) / TURN_SECONDS

// The model is Draco-compressed; the decoder is served from this site, not a third-party CDN.
const draco = new DRACOLoader()
draco.setDecoderPath('/draco/')

/** `faceFront` is set by the welcome screen: the next frame turns the logo to face the visitor and lets the spin build up again. */
export type SpinState = { velocity: number; dragging: boolean; faceFront?: boolean }

// Soft studio reflections generated on the device: no HDR file to download.
function StudioLight() {
  const gl = useThree((s) => s.gl)
  const scene = useThree((s) => s.scene)
  useEffect(() => {
    const pmrem = new PMREMGenerator(gl)
    const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
    scene.environment = env
    scene.environmentIntensity = 0.55
    return () => {
      scene.environment = null
      env.dispose()
      pmrem.dispose()
    }
  }, [gl, scene])
  return null
}

function Logo({ spin, still, onReady }: { spin: RefObject<SpinState>; still: boolean; onReady: () => void }) {
  const group = useRef<Group>(null)
  const { scene } = useLoader(GLTFLoader, MODEL, (loader) => loader.setDRACOLoader(draco))
  const invalidate = useThree((s) => s.invalidate)

  useEffect(() => {
    onReady()
    invalidate()
  }, [onReady, invalidate])

  useFrame((_, dt) => {
    const g = group.current
    const s = spin.current
    if (!g || !s) return
    const step = Math.min(dt, 0.05)
    if (s.faceFront) {
      // The welcome's flat logo lands facing forward; start from the same pose so the hand-over has no jump.
      s.faceFront = false
      g.rotation.y = still ? -0.5 : -0.1
      s.velocity = 0
    }
    if (still) {
      // Reduced motion: hold a 3/4 view; a drag still turns it by hand.
      g.rotation.y += s.velocity * step
      s.velocity *= 0.9
      return
    }
    if (!s.dragging) s.velocity += (BASE_SPEED - s.velocity) * Math.min(1, step * 2.2)
    g.rotation.y += s.velocity * step
  })

  return (
    <group ref={group} rotation={[0, still ? -0.5 : -0.35, 0]}>
      <primitive object={scene} />
    </group>
  )
}

type Props = { active: boolean; still: boolean; spin: RefObject<SpinState>; onReady: () => void }

export default function LogoCanvas({ active, still, spin, onReady }: Props) {
  return (
    <Canvas
      dpr={[1, 2]}
      frameloop={active ? 'always' : 'never'}
      camera={{ position: [0, 0.05, 4.3], fov: 30 }}
      gl={{ antialias: true, alpha: true, powerPreference: 'low-power' }}
      style={{ touchAction: 'pan-y' }}
    >
      <StudioLight />
      <directionalLight position={[2, 3, 5]} intensity={1.6} />
      <directionalLight position={[-3, 1, 4]} intensity={0.5} />
      <Suspense fallback={null}>
        <Logo spin={spin} still={still} onReady={onReady} />
      </Suspense>
    </Canvas>
  )
}
