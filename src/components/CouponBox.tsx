import { useState, type FormEvent } from 'react'
import { useCart } from '../features/cart/CartContext'
import { validateCouponCode } from '../features/cart/coupons'
import { inr } from '../features/menu/pricing'
import Button from './ui/Button'

export default function CouponBox({ subtotal }: { subtotal: number }) {
  const { coupon, setCoupon } = useCart()
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function handleApply(e: FormEvent) {
    e.preventDefault()
    if (busy) return
    setError('')
    setBusy(true)
    const res = await validateCouponCode(code, subtotal)
    setBusy(false)
    if (!res.valid) {
      setError(res.message)
      return
    }
    setCoupon(res.coupon)
    setCode('')
  }

  if (coupon) {
    return (
      <div className="rounded-xl border border-berry/25 bg-pink/45 px-3 py-2.5 text-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <span className="inline-block rounded-full bg-berry px-2.5 py-0.5 text-xs font-black tracking-wide text-white">
              {coupon.code}
            </span>
            <span className="ml-2 font-bold text-berry">
              -{inr(Math.min(subtotal, coupon.discountAmount))} off
            </span>
            {coupon.description && (
              <p className="mt-1 text-xs text-ink/75">{coupon.description}</p>
            )}
          </div>
          <button
            type="button"
            onClick={() => {
              setCoupon(null)
              setError('')
            }}
            className="text-xs font-bold text-berry underline"
          >
            Remove
          </button>
        </div>
      </div>
    )
  }

  return (
    <form onSubmit={(e) => void handleApply(e)} className="grid gap-1.5">
      <label className="text-xs font-bold text-ink/80" htmlFor="coupon-input">
        Have a coupon code?
      </label>
      <div className="flex gap-2">
        <input
          id="coupon-input"
          type="text"
          value={code}
          onChange={(e) => {
            setCode(e.target.value.toUpperCase())
            if (error) setError('')
          }}
          placeholder="Enter code (e.g. SWEET20)"
          className="min-h-[42px] min-w-0 flex-1 rounded-xl border border-ink/25 bg-white px-3 text-sm font-bold uppercase tracking-wide placeholder:font-normal placeholder:normal-case placeholder:tracking-normal"
        />
        <Button type="submit" variant="ghost" disabled={busy || !code.trim()} className="min-h-[42px] px-4">
          {busy ? 'Checking…' : 'Apply'}
        </Button>
      </div>
      {error && (
        <p role="alert" className="text-xs font-bold text-berry">
          {error}
        </p>
      )}
    </form>
  )
}
