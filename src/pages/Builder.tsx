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
import type { BuilderCategory, Option } from '../features/menu/menuData'
import { basePrice, inr, weightLabel, weightsFor, type Weight } from '../features/menu/pricing'
import { useMenu } from '../features/menu/useMenu'

type FixedStepKey = 'flavour' | 'weight' | 'egg' | 'colour' | 'message' | 'photo' | 'notes' | 'review'
type StepKey = FixedStepKey | `opt:${string}`

const FIXED_TITLES: Record<FixedStepKey, string> = {
  flavour: 'Flavour',
  weight: 'Weight',
  egg: 'Egg or eggless',
  colour: 'Colour',
  message: 'Message & icing colour',
  photo: 'Reference photo',
  notes: 'Notes & allergies',
  review: 'Review',
}

export default function Builder() {
  const { categories, products, options, builderCategories, settings } = useMenu()
  const { items, add, updateItem } = useCart()
  const [params] = useSearchParams()
  const nav = useNavigate()

  const editId = params.get('edit')
  const editing = editId ? items.find((i) => i.id === editId) : undefined

  const [step, setStep] = useState(0)
  const [flavourCat, setFlavourCat] = useState<string>('all')
  const [productId, setProductId] = useState(() => editing?.cakeId ?? 'black-forest')
  const [weight, setWeight] = useState<Weight>(() => {
    const w = editing?.weightKg
    return w === 0.5 || w === 1 || w === 1.5 || w === 2 ? w : 1
  })
  const [pick, setPick] = useState<Record<string, string>>(() => {
    if (!editing?.options) return {}
    const init: Record<string, string> = {}
    for (const o of options) {
      const saved = editing.options[o.type]
      if (typeof saved === 'string' && saved === o.name) init[o.type] = o.id
    }
    return init
  })
  const [multiPick, setMultiPick] = useState<Record<string, string[]>>(() => {
    if (!editing) return {}
    const init: Record<string, string[]> = {}
    for (const id of editing.optionIds ?? []) {
      const opt = options.find((o) => o.id === id)
      if (!opt) continue
      const bc = builderCategories.find((c) => c.slug === opt.type)
      if (bc?.multiSelect || opt.type === 'topping') {
        init[opt.type] = [...(init[opt.type] ?? []), id]
      }
    }
    return init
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
  const byType = (t: string) => options.filter((o) => o.type === t)

  const activeBuilderCategories = useMemo(
    () =>
      builderCategories.filter(
        (bc) => bc.appliesToKinds.includes(product.kind) && options.some((o) => o.type === bc.slug),
      ),
    [builderCategories, product.kind, options],
  )

  // default selections: the first (free) option of each single-select type
  const sel = (t: string): Option | undefined => {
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
    const optSteps: StepKey[] = activeBuilderCategories.map((bc) => `opt:${bc.slug}` as StepKey)
    const list: StepKey[] = ['flavour', 'weight', 'egg', ...optSteps]
    if (!brownie) list.push('colour')
    list.push('message', 'photo', 'notes', 'review')
    return list
  }, [activeBuilderCategories, brownie])
  const safeStepIdx = Math.min(step, steps.length - 1)
  const key = steps[safeStepIdx]

  function goToStep(nextIdx: number) {
    setStep(nextIdx)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const stepTitle = (s: StepKey): string => {
    if (s === 'weight' && product.kind === 'cupcake') return 'Box size'
    if (s.startsWith('opt:')) {
      const slug = s.slice(4)
      return builderCategories.find((bc) => bc.slug === slug)?.name ?? slug
    }
    return FIXED_TITLES[s as FixedStepKey]
  }

  const categoryLabelForType = (typeSlug: string) =>
    builderCategories.find((bc) => bc.slug === typeSlug)?.name ?? typeSlug

  const chosen: Option[] = activeBuilderCategories.flatMap((bc: BuilderCategory) => {
    if (bc.multiSelect) {
      const ids = multiPick[bc.slug] ?? []
      return ids
        .map((id) => options.find((o) => o.id === id && o.type === bc.slug))
        .filter((o): o is Option => !!o)
    }
    const single = sel(bc.slug)
    return single ? [single] : []
  })

  const unit = basePrice(product, activeWeight) + chosen.reduce((n, o) => n + o.price, 0) + (egg === 'eggless' ? settings.egglessSurcharge : 0)
  const tiers = product.kind === 'cake' ? Number((sel('tier')?.name ?? '1').charAt(0)) || 1 : 1

  const radio = (active: boolean) =>
    `flex min-h-[46px] w-full items-center justify-between rounded-2xl border-2 px-4 py-2 text-left text-sm transition ${
      active ? 'border-berry bg-pink/75 font-black text-berry shadow-soft' : 'border-ink/15 bg-white font-bold text-ink hover:border-berry/35 hover:bg-pink/25'
    }`

  const renderOptionStep = (bc: BuilderCategory) => {
    if (bc.multiSelect) {
      const selectedIds = multiPick[bc.slug] ?? []
      return (
        <div className="grid gap-2" role="group" aria-label={bc.name}>
          {byType(bc.slug).map((o) => {
            const on = selectedIds.includes(o.id)
            return (
              <button
                key={o.id}
                type="button"
                aria-pressed={on}
                className={radio(on)}
                onClick={() =>
                  setMultiPick((prev) => ({
                    ...prev,
                    [bc.slug]: on ? selectedIds.filter((x) => x !== o.id) : [...selectedIds, o.id],
                  }))
                }
              >
                <span>{o.name}</span>
                <span>{o.price ? `+${inr(o.price)}` : 'Included'}</span>
              </button>
            )
          })}
        </div>
      )
    }
    return (
      <div className="grid gap-2" role="radiogroup" aria-label={bc.name}>
        {byType(bc.slug).map((o) => (
          <button
            key={o.id}
            type="button"
            role="radio"
            aria-checked={sel(bc.slug)?.id === o.id}
            className={radio(sel(bc.slug)?.id === o.id)}
            onClick={() => setPick((prev) => ({ ...prev, [bc.slug]: o.id }))}
          >
            <span>{o.name}</span>
            <span>{o.price ? `+${inr(o.price)}` : 'Included'}</span>
          </button>
        ))}
      </div>
    )
  }

  function onPhoto(f?: File) {
    setPhotoErr('')
    if (!f) return
    const allowed = ['image/jpeg', 'image/png', 'image/webp', 'image/heic']
    if (!allowed.includes(f.type)) {
      return setPhotoErr('Please choose a JPG, PNG, WebP, or HEIC image.')
    }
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

  const shownProducts = flavourCat === 'all' ? products : products.filter((p) => p.category === flavourCat)
  const toppingNames = (multiPick['topping'] ?? []).map((id) => options.find((o) => o.id === id)?.name ?? '').filter(Boolean)

  let body: React.ReactNode
  if (key.startsWith('opt:')) {
    const slug = key.slice(4)
    const bc = activeBuilderCategories.find((c) => c.slug === slug)
    body = bc ? renderOptionStep(bc) : null
  } else {
    switch (key) {
      case 'flavour':
        body = (
          <div className="grid gap-3">
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter flavours by category">
              {[{ slug: 'all', name: 'All' }, ...categories].map((c) => {
                const active = flavourCat === c.slug
                return (
                  <button
                    key={c.slug}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setFlavourCat(c.slug)}
                    className={`min-h-[34px] rounded-full px-3 text-xs font-bold transition ${
                      active ? 'bg-berry text-white shadow-soft' : 'bg-pink/40 text-berry hover:bg-pink'
                    }`}
                  >
                    {c.name}
                  </button>
                )
              })}
            </div>
            <div className="grid gap-2 lg:grid-cols-2" role="radiogroup" aria-label="Flavour">
              {shownProducts.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  role="radio"
                  aria-checked={p.id === product.id}
                  className={radio(p.id === product.id)}
                  onClick={() => setProductId(p.id)}
                >
                  <span className="pr-2 leading-snug">{p.name}</span>
                  <span className="shrink-0 text-xs">{inr(p.p05)}+</span>
                </button>
              ))}
            </div>
          </div>
        )
        break
      case 'weight':
        body = (
          <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label={product.kind === 'cupcake' ? 'Box size' : 'Weight'}>
            {weightsFor(product).map((w) => (
              <button key={w} type="button" role="radio" aria-checked={w === activeWeight} className={radio(w === activeWeight)} onClick={() => setWeight(w)}>
                <span>{weightLabel(w, product.kind)}</span><span>{inr(basePrice(product, w))}</span>
              </button>
            ))}
          </div>
        )
        break
      case 'egg':
        body = (
          <div className="grid gap-2" role="radiogroup" aria-label="Egg or eggless">
            <button type="button" role="radio" aria-checked={egg === 'egg'} className={radio(egg === 'egg')} onClick={() => setEgg('egg')}><span>With egg</span><span>Included</span></button>
            <button type="button" role="radio" aria-checked={egg === 'eggless'} className={radio(egg === 'eggless')} onClick={() => setEgg('eggless')}><span>Eggless</span><span>{settings.egglessSurcharge ? `+${inr(settings.egglessSurcharge)}` : 'Included'}</span></button>
          </div>
        )
        break
      case 'colour':
        body = (
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Cake colour">
            {colourNames.map((c) => (
              <button key={c} type="button" role="radio" aria-checked={c === colour} className={radio(c === colour) + ' !w-auto'} onClick={() => setColour(c)}>{c}</button>
            ))}
          </div>
        )
        break
      case 'message':
        body = (
          <div className="grid gap-3">
            <label className="grid gap-1">Message ({message.length}/30)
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
            {photoUrl && (
              <img
                src={photoUrl}
                alt={photo ? `Uploaded reference photo preview: ${photo.name}` : 'Uploaded custom cake reference photo'}
                className="max-h-48 rounded-xl object-contain"
              />
            )}
            <p className="text-sm">Your photo stays safely stored in this browser (IndexedDB) and uploads automatically after you sign in. Orders with a reference photo need 72 hours&apos; notice.</p>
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
            <dt className="font-bold">{product.kind === 'cupcake' ? 'Cupcakes' : product.kind === 'brownie' ? 'Brownie' : 'Cake'}</dt>
            <dd>{product.name}, {weightLabel(activeWeight, product.kind)}</dd>
            {chosen.map((o) => (
              <Fragment key={o.id}>
                <dt className="font-bold capitalize">{categoryLabelForType(o.type)}</dt>
                <dd>{o.name}</dd>
              </Fragment>
            ))}
            <dt className="font-bold">Egg</dt><dd>{egg === 'egg' ? 'With egg' : 'Eggless'}</dd>
            {message && <><dt className="font-bold">Message</dt><dd>{message}</dd></>}
            {(photo || editing?.photoName) && <><dt className="font-bold">Photo</dt><dd>{photo?.name ?? editing?.photoName}</dd></>}
          </dl>
        )
    }
  }

  const last = safeStepIdx >= steps.length - 1
  return (
    <StripedSection className="flex-1 px-4 py-8">
      <div className="mx-auto w-full min-w-0 max-w-4xl">
        <SectionTitle as="h1">{editing ? 'Edit custom order' : 'Custom builder'}</SectionTitle>

        <div className="mt-3 flex items-center justify-center gap-2 text-xs font-bold text-ink/75 sm:text-sm">
          <span className="rounded-full bg-cream px-3 py-1 text-berry shadow-soft">
            Step {safeStepIdx + 1} of {steps.length}
          </span>
          <span>{stepTitle(key)}</span>
        </div>

        <div className="mx-auto mt-3 h-2 max-w-xs overflow-hidden rounded-full bg-cream shadow-inner">
          <motion.div
            className="h-full rounded-full bg-berry"
            initial={false}
            animate={{ width: `${((safeStepIdx + 1) / steps.length) * 100}%` }}
            transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
          />
        </div>

        {/* Clickable step rail */}
        <LayoutGroup id="builder-steps">
          <div className="no-scrollbar mt-4 flex w-full max-w-full min-w-0 gap-1.5 overflow-x-auto pb-1.5" role="tablist" aria-label="Custom builder steps">
            {steps.map((s, idx) => {
              const active = idx === safeStepIdx
              return (
                <button
                  key={s}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => goToStep(idx)}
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
                    {idx + 1}. {stepTitle(s)}
                  </span>
                </button>
              )
            })}
          </div>
        </LayoutGroup>

        <div className="mt-5 grid items-start gap-6 md:grid-cols-[0.85fr_1.15fr]">
          <div className="rounded-[24px] border border-berry/10 bg-cream p-5 shadow-soft md:sticky md:top-24">
            {product.kind === 'cake' ? (
              <CakePreview
                shape={sel('shape')?.name ?? 'Round'}
                tiers={tiers}
                colour={colour}
                chocolate={/choc|forest|truffle|brownie|cloud|nutella/i.test(product.name)}
                toppings={toppingNames}
                message={message}
                candles={Boolean(sel('candle')?.name)}
              />
            ) : (
              <div className="py-6 text-center sm:py-8">
                <p className="text-xs font-extrabold uppercase tracking-wider text-berry">
                  {product.kind === 'cupcake' ? 'Fresh Cupcakes Box' : 'Fresh Brownie Batch'}
                </p>
                <p className="mt-1 font-script text-3xl text-coral">{product.name}</p>
                <p className="mt-2 text-xs font-bold text-ink/75">{weightLabel(activeWeight, product.kind)}</p>
              </div>
            )}
            <div className="mt-4 rounded-2xl bg-pink/35 p-3 text-center">
              <p className="text-xs font-bold uppercase tracking-wider text-ink/75">Item price</p>
              <p aria-live="polite" className="mt-0.5 text-3xl font-black text-berry">{inr(unit)}</p>
              <p className="mt-0.5 text-[11px] font-medium text-ink/75">
                Cash on Delivery · Delivery fee {inr(settings.deliveryFee)} added at cart &amp; checkout
              </p>
            </div>
          </div>

          <div className="rounded-[24px] border border-berry/10 bg-cream p-5 shadow-soft sm:p-6">
            <h2 className="mb-4 flex items-center gap-2 text-xl font-black text-coral">
              <Sparkles size={18} className="text-berry" aria-hidden="true" />
              {stepTitle(key)}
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
              <Button variant="ghost" disabled={safeStepIdx === 0} onClick={() => goToStep(safeStepIdx - 1)}>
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
                <Button onClick={() => goToStep(safeStepIdx + 1)}>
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
