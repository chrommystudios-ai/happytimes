import { useEffect, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import Button from '../../components/ui/Button'
import { useAuth } from '../auth/AuthContext'
import { inr, weightLabel } from '../menu/pricing'
import { useCart } from './CartContext'

export default function MiniCartDrawer() {
  const { items, count, subtotal, drawerOpen, closeDrawer, remove, setQuantity } = useCart()
  const { user, needsProfile, openLogin } = useAuth()
  const drawerRef = useRef<HTMLDivElement>(null)
  const nav = useNavigate()

  useEffect(() => {
    if (!drawerOpen) return
    const prevFocused = document.activeElement as HTMLElement | null
    const container = drawerRef.current
    const timer = window.setTimeout(() => {
      const first = container?.querySelector<HTMLElement>(
        'button:not(:disabled), [href], [tabindex]:not([tabindex="-1"])',
      )
      first?.focus()
    }, 20)

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        closeDrawer()
        return
      }
      if (e.key === 'Tab' && container) {
        const focusables = [...container.querySelectorAll<HTMLElement>(
          'button:not(:disabled), [href], [tabindex]:not([tabindex="-1"])',
        )]
        if (!focusables.length) return
        const first = focusables[0]
        const last = focusables[focusables.length - 1]
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault()
          last.focus()
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault()
          first.focus()
        }
      }
    }

    document.addEventListener('keydown', onKeyDown)
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener('keydown', onKeyDown)
      prevFocused?.focus()
    }
  }, [drawerOpen, closeDrawer])

  if (!drawerOpen) return null

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-ink/45 backdrop-blur-xs"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) closeDrawer()
      }}
    >
      <div
        ref={drawerRef}
        role="dialog"
        aria-modal="true"
        aria-label="Your cart"
        className="flex h-full w-full max-w-sm flex-col bg-cream p-5 shadow-soft"
      >
        <div className="flex items-center justify-between border-b border-ink/15 pb-3">
          <h2 className="text-xl font-black text-coral">Added to cart ({count})</h2>
          <button
            type="button"
            aria-label="Close cart drawer"
            onClick={closeDrawer}
            className="flex h-9 w-9 items-center justify-center rounded-full text-lg font-bold text-berry hover:bg-pink"
          >
            ×
          </button>
        </div>

        <div className="flex-1 overflow-y-auto py-3">
          {items.length === 0 ? (
            <p className="py-6 text-center text-sm text-ink/75">Your cart is empty.</p>
          ) : (
            <ul className="divide-y divide-ink/15">
              {items.map((item) => (
                <li key={item.id} className="grid gap-1.5 py-3 text-sm">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-bold">
                        {item.name} · {weightLabel(item.weightKg)}
                      </p>
                      <p className="text-xs text-ink/75">
                        {item.egg === 'eggless' ? 'Eggless' : 'With egg'}
                        {item.message ? ` · “${item.message}”` : ''}
                      </p>
                    </div>
                    <span className="font-bold text-berry">{inr(item.unitPrice * item.quantity)}</span>
                  </div>

                  <div className="flex items-center justify-between">
                    <div className="inline-flex items-center gap-2 rounded-full border border-ink/20 bg-white px-2">
                      <button
                        type="button"
                        aria-label={`Decrease ${item.name} quantity`}
                        className="min-h-[32px] min-w-[24px] font-bold text-berry"
                        onClick={() => (item.quantity <= 1 ? remove(item.id) : setQuantity(item.id, item.quantity - 1))}
                      >
                        −
                      </button>
                      <span className="text-xs font-bold">{item.quantity}</span>
                      <button
                        type="button"
                        aria-label={`Increase ${item.name} quantity`}
                        className="min-h-[32px] min-w-[24px] font-bold text-berry"
                        onClick={() => setQuantity(item.id, item.quantity + 1)}
                      >
                        +
                      </button>
                    </div>

                    <button
                      type="button"
                      className="text-xs font-bold text-berry underline"
                      onClick={() => remove(item.id)}
                    >
                      Remove
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="border-t border-ink/15 pt-4">
          <div className="mb-4 flex items-center justify-between font-black">
            <span>Subtotal</span>
            <span className="text-lg text-berry">{inr(subtotal)}</span>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                closeDrawer()
                nav('/cart')
              }}
            >
              View cart
            </Button>
            <Button
              type="button"
              disabled={items.length === 0}
              onClick={() => {
                closeDrawer()
                if (!user || needsProfile) openLogin('/checkout')
                else nav('/checkout')
              }}
            >
              Checkout
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}
