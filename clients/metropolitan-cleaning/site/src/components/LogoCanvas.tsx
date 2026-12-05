import { Environment, Lightformer, useGLTF } from '@react-three/drei'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Suspense, useEffect, useRef, type RefObject } from 'react'
import type { Group } from 'three'

const MODEL = '/models/logo.glb'
// The model is Draco-compressed; the decoder is served from this site, not Google's CDN.
useGLTF.setDecoderPath('/draco/')
const TURN_SECONDS = 24
const BASE_SPEED = (Math.PI * 2) / TURN_SECONDS

export type SpinState = { velocity: number; dragging: boolean }

function Logo({ spin, still, onReady }: { spin: RefObject<SpinState>; still: boolean; onReady: () => void }) {
  const group = useRef<Group>(null)
  const { scene } = useGLTF(MODEL)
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
      camera={{ position: [0, 0.1, 5.4], fov: 30 }}
      gl={{ antialias: true, alpha: true, powerPreference: 'low-power' }}
      style={{ touchAction: 'pan-y' }}
    >
      <Suspense fallback={null}>
        {/* Lightformer rig, no remote HDR: named drei presets fetch from a third-party CDN. */}
        <Environment resolution={256}>
          <Lightformer intensity={3.2} position={[0, 4, 4]} scale={[10, 3, 1]} />
          <Lightformer intensity={2.2} position={[-5, 1, 3]} rotation-y={Math.PI / 3} scale={[6, 4, 1]} />
          <Lightformer intensity={1.6} position={[5, 0, 3]} rotation-y={-Math.PI / 3} scale={[6, 4, 1]} />
          <Lightformer intensity={1.2} position={[0, -4, 2]} scale={[10, 2, 1]} />
          <Lightformer intensity={1.5} position={[0, 2, -5]} scale={[10, 4, 1]} />
        </Environment>
        <ambientLight intensity={0.35} />
        <directionalLight position={[2, 3, 5]} intensity={1.1} />
        <Logo spin={spin} still={still} onReady={onReady} />
      </Suspense>
    </Canvas>
  )
}

useGLTF.preload(MODEL)
