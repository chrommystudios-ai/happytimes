import { useEffect, useRef, useState } from 'react'
import { gsap } from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { ButtonLink } from '../../components/ui/Button'

gsap.registerPlugin(ScrollTrigger)

interface FrameSet {
  dir: string
  count: number
  ext: string
  width: number
  height: number
}
interface Manifest {
  desktop: FrameSet
  mobile: FrameSet
  mobileMaxWidth: number
  preload: number
  captions: { at: number; text: string }[]
}

const url = (s: FrameSet, i: number) => `${s.dir}/${String(i + 1).padStart(4, '0')}.${s.ext}`

export default function ScrollHero() {
  const section = useRef<HTMLDivElement>(null)
  const stage = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const [manifest, setManifest] = useState<Manifest | null>(null)
  const [progress, setProgress] = useState(0) // 0..1 of all frames loaded
  const [ready, setReady] = useState(false) // first batch loaded
  const [caption, setCaption] = useState(0)
  const reduced =
    typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

  useEffect(() => {
    let alive = true
    fetch('/frames-manifest.json')
      .then((r) => r.json())
      .then((m: Manifest) => alive && setManifest(m))
      .catch(() => alive && setManifest(null))
    return () => {
      alive = false
    }
  }, [])

  useEffect(() => {
    if (!manifest || reduced) return
    const set = window.innerWidth <= manifest.mobileMaxWidth ? manifest.mobile : manifest.desktop
    const cv = canvas.current!
    const ctx = cv.getContext('2d')!
    const images: (HTMLImageElement | undefined)[] = new Array(set.count)
    let loaded = 0
    let cancelled = false
    let target = 0
    let current = 0
    let lastDrawn = -1

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      cv.width = cv.clientWidth * dpr
      cv.height = cv.clientHeight * dpr
      lastDrawn = -1
    }
    const draw = (i: number) => {
      // nearest loaded frame
      let k = i
      for (let d = 0; d < set.count && !images[k]; d++) k = Math.min(set.count - 1, Math.max(0, i + (d % 2 ? d : -d)))
      const img = images[k]
      if (!img || k === lastDrawn) return
      lastDrawn = k
      const s = Math.max(cv.width / img.naturalWidth, cv.height / img.naturalHeight)
      const w = img.naturalWidth * s
      const h = img.naturalHeight * s
      ctx.drawImage(img, (cv.width - w) / 2, (cv.height - h) / 2, w, h)
    }

    const loadOne = (i: number) =>
      new Promise<void>((res) => {
        const img = new Image()
        img.decoding = 'async'
        img.onload = img.onerror = () => {
          if (img.naturalWidth) images[i] = img
          loaded++
          if (!cancelled) {
            setProgress(loaded / set.count)
            if (loaded === manifest.preload) setReady(true)
          }
          res()
        }
        img.src = url(set, i)
      })

    const run = async () => {
      // first batch: spread across the range so scrubbing works immediately
      const first: number[] = []
      for (let n = 0; n < manifest.preload; n++) first.push(Math.round((n * (set.count - 1)) / (manifest.preload - 1)))
      await Promise.all(first.map(loadOne))
      const rest = [...Array(set.count).keys()].filter((i) => !first.includes(i))
      for (let n = 0; n < rest.length && !cancelled; n += 6) {
        await Promise.all(rest.slice(n, n + 6).map(loadOne))
      }
    }
    resize()
    void run()

    const mobile = set === manifest.mobile
    const st = ScrollTrigger.create({
      trigger: section.current,
      start: 'top top',
      end: () => `+=${window.innerHeight * (mobile ? 3 : 4)}`,
      pin: stage.current,
      scrub: true,
      invalidateOnRefresh: true,
      onUpdate: (self) => {
        target = self.progress * (set.count - 1)
        let c = 0
        manifest.captions.forEach((cp, idx) => {
          if (self.progress >= cp.at) c = idx
        })
        setCaption(c)
      },
    })

    const tick = () => {
      current += (target - current) * 0.2
      if (Math.abs(target - current) < 0.01) current = target
      draw(Math.round(current))
    }
    gsap.ticker.add(tick)
    window.addEventListener('resize', resize)

    return () => {
      cancelled = true
      gsap.ticker.remove(tick)
      window.removeEventListener('resize', resize)
      st.kill()
    }
  }, [manifest, reduced])

  const last = manifest?.captions.length ? manifest.captions.length - 1 : 0
  const still = manifest ? url(manifest.desktop, manifest.desktop.count - 1) : ''

  if (reduced) {
    return (
      <section aria-label="Happy Times cakes" className="relative">
        {manifest && <img src={still} alt="A finished chocolate cake decorated with cherries" className="h-[70vh] w-full object-cover" />}
        <div className="absolute inset-x-0 bottom-8 text-center">
          <ButtonLink to="/menu">Order your cake</ButtonLink>
        </div>
      </section>
    )
  }

  return (
    <section ref={section} aria-label="How your cake is made">
      <div ref={stage} className="relative h-screen w-full overflow-hidden bg-pink">
        <canvas ref={canvas} role="img" aria-label="A chocolate cake being made" className="absolute inset-0 h-full w-full" />
        {!ready && (
          <div role="status" className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-pink">
            <p className="font-script text-3xl text-coral">Baking…</p>
            <div className="mt-3 h-2 w-48 overflow-hidden rounded-full bg-cream">
              <div className="h-full bg-berry transition-[width]" style={{ width: `${Math.round(progress * 100)}%` }} />
            </div>
            <p className="mt-2 text-sm">{Math.round(progress * 100)}%</p>
          </div>
        )}
        {ready && progress < 1 && (
          <div aria-hidden="true" className="absolute inset-x-0 top-0 h-1 bg-cream/60">
            <div className="h-full bg-berry" style={{ width: `${progress * 100}%` }} />
          </div>
        )}
        {manifest && (
          <div className="pointer-events-none absolute inset-x-0 bottom-24 flex flex-col items-center gap-4 text-center">
            <p aria-live="polite" className="rounded-full bg-cream/90 px-6 py-2 font-script text-4xl text-berry">
              {manifest.captions[caption].text}
            </p>
            {caption === last && (
              <ButtonLink to="/menu" className="pointer-events-auto">
                See the menu
              </ButtonLink>
            )}
          </div>
        )}
      </div>
    </section>
  )
}

