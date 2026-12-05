import { ContactShadows, Environment, Float, Lightformer } from '@react-three/drei'
import { useGSAP } from '@gsap/react'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { useRef } from 'react'
import type { Group } from 'three'

gsap.registerPlugin(ScrollTrigger, useGSAP)

// Placeholder hero. Swap the mesh for a gltfjsx-generated model from public/models/.
export default function Scene() {
  const hero = useRef<Group>(null)

  useGSAP(() => {
    if (!hero.current) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return

    // GSAP writes straight to the Three object so scroll never triggers a React re-render.
    gsap.timeline({
      scrollTrigger: { trigger: document.body, start: 'top top', end: 'bottom bottom', scrub: 1 },
    })
      .to(hero.current.rotation, { y: Math.PI * 2, x: 0.6, ease: 'none' }, 0)
      .to(hero.current.position, { x: 1.6, ease: 'power2.inOut' }, 0)
      .to(hero.current.position, { x: -1.6, ease: 'power2.inOut' }, 0.5)
  })

  return (
    <>
      {/* Built-in light rig: drei's named presets fetch HDRs from a third-party CDN that can hang Suspense. */}
      <Environment resolution={256}>
        <Lightformer intensity={3} position={[0, 4, -6]} scale={[10, 4, 1]} />
        <Lightformer intensity={2} position={[-6, 1, 0]} rotation-y={Math.PI / 2} scale={[8, 3, 1]} />
        <Lightformer intensity={1.5} color="#ff8a5c" position={[6, -1, 0]} rotation-y={-Math.PI / 2} scale={[8, 3, 1]} />
      </Environment>
      <group ref={hero}>
        <Float speed={1.5} rotationIntensity={0.3} floatIntensity={0.6}>
          <mesh>
            <torusKnotGeometry args={[1, 0.32, 220, 32]} />
            <meshStandardMaterial color="#ff5a1f" metalness={0.6} roughness={0.25} />
          </mesh>
        </Float>
      </group>
      <ContactShadows position={[0, -1.8, 0]} opacity={0.5} blur={2.5} scale={10} />
    </>
  )
}
