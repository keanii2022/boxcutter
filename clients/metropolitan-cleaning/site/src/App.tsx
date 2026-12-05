import { Canvas } from '@react-three/fiber'
import { Suspense } from 'react'
import Scene from './Scene'

const sections = [
  { kicker: '01', title: 'Make it real.' },
  { kicker: '02', title: 'Make it move.' },
  { kicker: '03', title: 'Make it yours.' },
]

export default function App() {
  return (
    <>
      <div className="fixed inset-0 -z-0">
        <Canvas dpr={[1, 2]} camera={{ position: [0, 0, 6], fov: 40 }}>
          <Suspense fallback={null}>
            <Scene />
          </Suspense>
        </Canvas>
      </div>

      <main className="relative z-10">
        {sections.map((s) => (
          <section key={s.kicker} className="scroll-section flex h-screen items-end px-6 pb-16 md:px-16">
            <div>
              <p className="font-mono text-sm text-ember">{s.kicker}</p>
              <h2 className="font-display text-[clamp(3rem,10vw,9rem)] leading-[0.9] font-bold tracking-tight">
                {s.title}
              </h2>
            </div>
          </section>
        ))}
      </main>
    </>
  )
}
