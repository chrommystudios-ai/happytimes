import { Fragment, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { AnimatePresence, LayoutGroup, motion } from 'framer-motion'
import { ArrowLeft, ArrowRight, Check, Sparkles } from 'lucide-react'
import Button from '../components/ui/Button'
import Select from '../components/ui/Select'
import SectionTitle from '../components/ui/SectionTitle'
import StripedSection from '../components/ui/StripedSection'
import CakePreview from '../features/builder/CakePreview'
import { colourNames } from '../features/builder/colours'
import { useCart } from '../features/cart/CartContext'
import { getPendingPhoto, setPendingPhoto } from '../features/cart/photoStore'
import type { Option, OptionType } from '../features/menu/menuData'
import { basePrice, inr, weightLabel, weightsFor, type Weight } from '../features/menu/pricing'
import { useMenu } from '../features/menu/useMenu'

const EGGLESS_SURCHARGE = 0 // placeholder until the owner confirms

type StepKey =
  | 'flavour' | 'weight' | 'shape' | 'tier' | 'egg' | 'filling' | 'frosting'
  | 'colour' | 'toppings' | 'message' | 'candles' | 'photo' | 'notes' | 'review'

const TITLES: Record<StepKey, string> = {
  flavour: 'Flavour', weight: 'Weight', shape: 'Shape', tier: 'Tiers', egg: 'Egg or eggless',
  filling: 'Filling', frosting: 'Frosting', colour: 'Colour', toppings: 'Toppings',
  message: 'Message & icing colour', candles: 'Candles', photo: 'Reference photo',
  notes: 'Notes & allergies', review: 'Review',
}

export default function Builder() {
  const { products, options } = useMenu()
  const { items, add, updateItem } = useCart()
  const [params] = useSearchParams()
  const nav = useNavigate()

  const editId = params.get('edit')
  const editing = editId ? items.find((i) => i.id === editId) : undefined

  const [step, setStep] = useState(0)
  const [productId, setProductId] = useState(() => editing?.cakeId ?? 'black-forest')
  const [weight, setWeight] = useState<Weight>(() => {
    const w = editing?.weightKg
    return w === 0.5 || w === 1 || w === 1.5 || w === 2 ? w : 1
  })
  const [pick, setPick] = useState<Partial<Record<OptionType, string>>>(() => {
    if (!editing?.options) return {}
    const init: Partial<Record<OptionType, string>> = {}
    for (const o of options) {
      const saved = editing.options[o.type]
      if (typeof saved === 'string' && saved === o.name) init[o.type] = o.id
    }
    return init
  })
  const [toppingIds, setToppingIds] = useState<string[]>(() => {
    if (!editing) return []
    return (editing.optionIds ?? []).filter((id) => options.some((o) => o.id === id && o.type === 'topping'))
  })
  const [egg, setEgg] = useState<'egg' | 'eggless'>(() => editing?.egg ?? 'egg')
  const [colour, setColour] = useState(() => editing?.colour ?? 'White')
  const [message, setMessage] = useState(() => editing?.message ?? '')
  const [msgColour, setMsgColour] = useState(() => editing?.messageColour ?? '')
  const [notes, setNotes] = useState(() => editing?.rawNotes ?? '')
  const [photo, setPhoto] = useState<File | null>(() => (editing ? getPendingPhoto(editing.id) ?? null : null))
  const [photoErr, setPhotoErr] = useState('')
  const [justAdded, setJustAdded] = useState(false)
  const addTimerRef = useRef<number | null>(null)

  const photoUrl = useMemo(() => (photo ? URL.createObjectURL(photo) : ''), [photo])
  useEffect(() => () => { if (photoUrl) URL.revokeObjectURL(photoUrl) }, [photoUrl])

  const product =
    products.find((p) => p.id === productId) ??
    (editing ? products.find((p) => p.name.toLowerCase() === editing.name.toLowerCase()) : undefined) ??
    products[0]
  const activeWeight: Weight = weightsFor(product).includes(weight) ? weight : 1
  const brownie = product.kind === 'brownie'
  const byType = (t: OptionType) => options.filter((o) => o.type === t)

  // default selections: the first (free) option of each type (resolving by id or saved name when live UUIDs load)
  const sel = (t: OptionType): Option | undefined => {
    const picked = options.find((o) => o.id === pick[t])
    if (picked) return picked
    const savedName = editing?.options?.[t]
    if (typeof savedName === 'string') {
      const byName = options.find((o) => o.type === t && o.name === savedName)
      if (byName) return byName
    }
    return byType(t)[0]
  }

  const steps: StepKey[] = useMemo(() => {
    const all: StepKey[] = ['flavour', 'weight', 'shape', 'tier', 'egg', 'filling', 'frosting', 'colour', 'toppings', 'message', 'candles', 'photo', 'notes', 'review']
    // brownies skip cake-only steps
    return brownie ? all.filter((s) => !['shape', 'tier', 'frosting', 'colour'].includes(s)) : all
  }, [brownie])
  const key = steps[Math.min(step, steps.length - 1)]

  const chosen: Option[] = [
    ...(brownie ? [] : [sel('shape'), sel('tier'), sel('frosting')]),
    sel('filling'), sel('candle'),
    ...toppingIds.map((id) => options.find((o) => o.id === id)),
  ].filter((o): o is Option => !!o)
  const unit = basePrice(product, activeWeight) + chosen.reduce((n, o) => n + o.price, 0) + (egg === 'eggless' ? EGGLESS_SURCHARGE : 0)
  const tiers = brownie ? 1 : Number((sel('tier')?.name ?? '1').charAt(0)) || 1

  const radio = (active: boolean) =>
    `flex min-h-[46px] w-full items-center justify-between rounded-2xl border-2 px-4 py-2 text-left text-sm transition ${
      active ? 'border-berry bg-pink/75 font-black text-berry shadow-soft' : 'border-ink/15 bg-white font-bold text-ink hover:border-berry/35 hover:bg-pink/25'
    }`

  const optionList = (t: OptionType) => (
    <div className="grid gap-2" role="radiogroup" aria-label={TITLES[key]}>
      {byType(t).map((o) => (
        <button key={o.id} role="radio" aria-checked={sel(t)?.id === o.id} className={radio(sel(t)?.id === o.id)} onClick={() => setPick({ ...pick, [t]: o.id })}>
          <span>{o.name}</span>
          <span>{o.price ? `+${inr(o.price)}` : 'Included'}</span>
        </button>
      ))}
    </div>
  )

  function onPhoto(f?: File) {
    setPhotoErr('')
    if (!f) return
    if (!f.type.startsWith('image/')) return setPhotoErr('Please choose an image file.')
    if (f.size > 5 * 1024 * 1024) return setPhotoErr('Image must be 5 MB or smaller.')
    setPhoto(f)
  }

  function saveToCart() {
    const extra = [!brownie && `Colour: ${colour}`, notes.trim()].filter(Boolean).join(' | ')
    const optionMap: Record<string, string | string[]> = {}
    for (const o of chosen) {
      const prev = optionMap[o.type]
      if (prev) optionMap[o.type] = Array.isArray(prev) ? [...prev, o.name] : [prev, o.name]
      else optionMap[o.type] = o.name
    }

    const payload = {
      cakeId: product.id,
      name: product.name,
      weightKg: activeWeight,
      unitPrice: unit,
      quantity: editing?.quantity ?? 1,
      message: message.trim() || undefined,
      messageColour: msgColour || undefined,
      egg,
      optionIds: chosen.map((o) => o.id),
      notes: extra || undefined,
      colour: brownie ? undefined : colour,
      rawNotes: notes.trim() || undefined,
      photoName: photo?.name ?? editing?.photoName,
      photoPath: photo && photo !== (editing ? getPendingPhoto(editing.id) : undefined) ? undefined : editing?.photoPath,
      needs72h: Boolean(photo || editing?.photoName) || chosen.some((o) => o.needs72h),
      options: optionMap,
    }

    if (editing) {
      updateItem(editing.id, payload)
      if (photo) setPendingPhoto(editing.id, photo)
      nav('/cart')
      return
    }

    const itemId = add(payload)
    if (photo) setPendingPhoto(itemId, photo)
    setJustAdded(true)
    if (addTimerRef.current) window.clearTimeout(addTimerRef.current)
    addTimerRef.current = window.setTimeout(() => setJustAdded(false), 1200)
  }

  let body: React.ReactNode
  switch (key) {
    case 'flavour':
      body = (
        <div className="grid gap-2 lg:grid-cols-2" role="radiogroup" aria-label="Flavour">
          {products.map((p) => (
            <button key={p.id} role="radio" aria-checked={p.id === product.id} className={radio(p.id === product.id)} onClick={() => setProductId(p.id)}>
              <span className="pr-2 leading-snug">{p.name}</span><span className="shrink-0 text-xs">{inr(p.p05)}+</span>
            </button>
          ))}
        </div>
      )
      break
    case 'weight':
      body = (
        <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Weight">
          {weightsFor(product).map((w) => (
            <button key={w} role="radio" aria-checked={w === activeWeight} className={radio(w === activeWeight)} onClick={() => setWeight(w)}>
              <span>{weightLabel(w)}</span><span>{inr(basePrice(product, w))}</span>
            </button>
          ))}
        </div>
      )
      break
    case 'shape': body = optionList('shape'); break
    case 'tier': body = optionList('tier'); break
    case 'filling': body = optionList('filling'); break
    case 'frosting': body = optionList('frosting'); break
    case 'candles': body = optionList('candle'); break
    case 'egg':
      body = (
        <div className="grid gap-2" role="radiogroup" aria-label="Egg or eggless">
          <button role="radio" aria-checked={egg === 'egg'} className={radio(egg === 'egg')} onClick={() => setEgg('egg')}><span>With egg</span><span>Included</span></button>
          <button role="radio" aria-checked={egg === 'eggless'} className={radio(egg === 'eggless')} onClick={() => setEgg('eggless')}><span>Eggless</span><span>{EGGLESS_SURCHARGE ? `+${inr(EGGLESS_SURCHARGE)}` : 'Included'}</span></button>
        </div>
      )
      break
    case 'colour':
      body = (
        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Cake colour">
          {colourNames.map((c) => (
            <button key={c} role="radio" aria-checked={c === colour} className={radio(c === colour) + ' !w-auto'} onClick={() => setColour(c)}>{c}</button>
          ))}
        </div>
      )
      break
    case 'toppings':
      body = (
        <div className="grid gap-2">
          {byType('topping').map((o) => {
            const on = toppingIds.includes(o.id)
            return (
              <button key={o.id} aria-pressed={on} className={radio(on)} onClick={() => setToppingIds(on ? toppingIds.filter((x) => x !== o.id) : [...toppingIds, o.id])}>
                <span>{o.name}</span><span>+{inr(o.price)}</span>
              </button>
            )
          })}
        </div>
      )
      break
    case 'message':
      body = (
        <div className="grid gap-3">
          <label className="grid gap-1">Message on the cake ({message.length}/30)
            <input maxLength={30} value={message} onChange={(e) => setMessage(e.target.value)} className="min-h-[44px] rounded-xl border border-ink/30 px-3" />
          </label>
          <div className="grid gap-1">
            <span>Icing colour for the message</span>
            <Select
              ariaLabel="Icing colour for the message"
              value={msgColour}
              onChange={setMsgColour}
              options={[
                { value: '', label: 'No preference' },
                ...['White', 'Pink', 'Red', 'Chocolate', 'Blue', 'Gold'].map((c) => ({ value: c, label: c })),
              ]}
            />
          </div>
        </div>
      )
      break
    case 'photo':
      body = (
        <div className="grid gap-3">
          <label className="grid gap-1">Upload a design you like (image, max 5 MB)
            <input type="file" accept="image/jpeg,image/png,image/webp,image/heic" onChange={(e) => onPhoto(e.target.files?.[0])} />
          </label>
          {photoErr && <p role="alert" className="font-bold text-berry">{photoErr}</p>}
          {photoUrl && <img src={photoUrl} alt="Your reference" className="max-h-48 rounded-xl object-contain" />}
          <p className="text-sm">Your photo stays safely stored in this browser (IndexedDB) and uploads automatically after you sign in. Cakes with a reference photo need 72 hours&apos; notice.</p>
        </div>
      )
      break
    case 'notes':
      body = (
        <label className="grid gap-1">Notes and allergies
          <textarea rows={4} value={notes} onChange={(e) => setNotes(e.target.value)} className="rounded-xl border border-ink/30 p-3" />
        </label>
      )
      break
    default:
      body = (
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
          <dt className="font-bold">Cake</dt><dd>{product.name}, {weightLabel(activeWeight)}</dd>
          {chosen.map((o) => (<Fragment key={o.id}><dt className="font-bold capitalize">{o.type}</dt><dd>{o.name}</dd></Fragment>))}
          <dt className="font-bold">Egg</dt><dd>{egg === 'egg' ? 'With egg' : 'Eggless'}</dd>
          {message && <><dt className="font-bold">Message</dt><dd>{message}</dd></>}
          {(photo || editing?.photoName) && <><dt className="font-bold">Photo</dt><dd>{photo?.name ?? editing?.photoName}</dd></>}
        </dl>
      )
  }

  const last = step >= steps.length - 1
  return (
    <StripedSection className="flex-1 px-4 py-8">
      <div className="mx-auto w-full min-w-0 max-w-4xl">
        <SectionTitle as="h1">{editing ? 'Edit custom cake' : 'Cake builder'}</SectionTitle>

        <div className="mt-3 flex items-center justify-center gap-2 text-xs font-bold text-ink/75 sm:text-sm">
          <span className="rounded-full bg-cream px-3 py-1 text-berry shadow-soft">
            Step {Math.min(step + 1, steps.length)} of {steps.length}
          </span>
          <span>{TITLES[key]}</span>
        </div>

        <div className="mx-auto mt-3 h-2 max-w-xs overflow-hidden rounded-full bg-cream shadow-inner">
          <motion.div
            className="h-full rounded-full bg-berry"
            initial={false}
            animate={{ width: `${((step + 1) / steps.length) * 100}%` }}
            transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
          />
        </div>

        {/* Clickable step rail */}
        <LayoutGroup id="builder-steps">
          <div className="no-scrollbar mt-4 flex w-full max-w-full min-w-0 gap-1.5 overflow-x-auto pb-1.5" role="tablist" aria-label="Cake builder steps">
            {steps.map((s, idx) => {
              const active = idx === step
              return (
                <button
                  key={s}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setStep(idx)}
                  className={`relative min-h-[36px] shrink-0 rounded-full px-3.5 text-xs font-bold transition-colors ${
                    active ? 'text-white' : 'bg-cream/90 text-berry hover:bg-pink'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="builder-step-pill"
                      transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
                      className="absolute inset-0 rounded-full bg-berry shadow-soft"
                      aria-hidden="true"
                    />
                  )}
                  <span className="relative z-10">
                    {idx + 1}. {TITLES[s]}
                  </span>
                </button>
              )
            })}
          </div>
        </LayoutGroup>

        <div className="mt-5 grid items-start gap-6 md:grid-cols-[0.85fr_1.15fr]">
          <div className="rounded-[24px] border border-berry/10 bg-cream p-5 shadow-soft md:sticky md:top-24">
            {!brownie && (
              <CakePreview
                shape={sel('shape')?.name ?? 'Round'}
                tiers={tiers}
                colour={colour}
                chocolate={/choc|forest|truffle|brownie|cloud|nutella/i.test(product.name)}
                toppings={toppingIds.map((id) => options.find((o) => o.id === id)?.name ?? '')}
                message={message}
                candles={sel('candle')?.name !== undefined}
              />
            )}
            {brownie && <p className="py-6 text-center font-script text-3xl text-coral sm:py-10">{product.name}</p>}
            <div className="mt-4 rounded-2xl bg-pink/35 p-3 text-center">
              <p className="text-xs font-bold uppercase tracking-wider text-ink/60">Estimated price</p>
              <p aria-live="polite" className="mt-0.5 text-3xl font-black text-berry">{inr(unit)}</p>
              <p className="mt-0.5 text-[11px] text-ink/65">Final price confirmed at checkout.</p>
            </div>
          </div>

          <div className="rounded-[24px] border border-berry/10 bg-cream p-5 shadow-soft sm:p-6">
            <h2 className="mb-4 flex items-center gap-2 text-xl font-black text-coral">
              <Sparkles size={18} className="text-berry" aria-hidden="true" />
              {TITLES[key]}
            </h2>

            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={key}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
              >
                {body}
              </motion.div>
            </AnimatePresence>

            <div className="mt-6 flex justify-between gap-3 border-t border-ink/10 pt-4">
              <Button variant="ghost" disabled={step === 0} onClick={() => setStep(step - 1)}>
                <ArrowLeft size={15} className="mr-1.5" aria-hidden="true" />
                Back
              </Button>
              {last ? (
                <motion.div whileTap={{ scale: 0.96 }}>
                  <Button onClick={saveToCart}>
                    {editing ? (
                      `Save changes · ${inr(unit)}`
                    ) : justAdded ? (
                      <>
                        <Check size={16} className="mr-1.5" aria-hidden="true" />
                        Added to cart!
                      </>
                    ) : (
                      `Add to cart · ${inr(unit)}`
                    )}
                  </Button>
                </motion.div>
              ) : (
                <Button onClick={() => setStep(step + 1)}>
                  Next
                  <ArrowRight size={15} className="ml-1.5" aria-hidden="true" />
                </Button>
              )}
            </div>
          </div>
        </div>
      </div>
    </StripedSection>
  )
}
