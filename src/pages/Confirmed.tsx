import { useEffect, useState } from 'react'
import { useLocation, useParams } from 'react-router-dom'
import { ButtonLink } from '../components/ui/Button'
import Card from '../components/ui/Card'
import SectionTitle from '../components/ui/SectionTitle'
import StripedSection from '../components/ui/StripedSection'
import { formatDisplayDate, formatSlot } from '../features/checkout/dates'
import { inr } from '../features/menu/pricing'
import OrderCelebration from '../features/order/OrderCelebration'
import { supabase } from '../lib/supabase'

interface OrderSummary {
  id: string
  order_number: string
  delivery_date: string
  time_slot: string
  total: number
  customer_name?: string
}

const CELEBRATED_PREFIX = 'happytimes.celebrated.'

export default function Confirmed() {
  const { id } = useParams<{ id: string }>()
  const loc = useLocation()
  const stateOrder = (loc.state as { order?: OrderSummary } | null)?.order ?? null
  const [order, setOrder] = useState<OrderSummary | null>(stateOrder)
  const [loading, setLoading] = useState(!stateOrder && Boolean(supabase && id))
  const [error, setError] = useState('')

  // Play the cake/confetti celebration once per order ID so page refreshes stay calm
  const [playAnimation] = useState(() => {
    if (!id) return true
    try {
      return !sessionStorage.getItem(`${CELEBRATED_PREFIX}${id}`)
    } catch {
      return true
    }
  })

  useEffect(() => {
    if (!id || !playAnimation) return
    const timer = window.setTimeout(() => {
      try {
        sessionStorage.setItem(`${CELEBRATED_PREFIX}${id}`, '1')
      } catch {
        /* ignore */
      }
    }, 1800)
    return () => window.clearTimeout(timer)
  }, [id, playAnimation])

  useEffect(() => {
    if (order || !supabase || !id) return
    let alive = true
    void (async () => {
      const { data, error: qErr } = await supabase
        .from('orders')
        .select('id,order_number,delivery_date,time_slot,total,customer_name')
        .eq('id', id)
        .maybeSingle()
      if (!alive) return
      if (qErr) setError(qErr.message)
      else if (data) setOrder(data as OrderSummary)
      setLoading(false)
    })()
    return () => {
      alive = false
    }
  }, [id, order])

  return (
    <StripedSection className="flex-1 px-4 py-10">
      <div className="mx-auto max-w-xl">
        <SectionTitle as="h1">Order confirmed</SectionTitle>

        <Card className="mt-6 text-center">
          <OrderCelebration play={playAnimation} />

          {loading ? (
            <p role="status" className="mt-6">Loading your order…</p>
          ) : error ? (
            <div className="mt-6">
              <p role="alert" className="font-bold text-berry">{error}</p>
              <div className="mt-5 flex flex-wrap justify-center gap-3">
                <ButtonLink to="/account/orders">My orders</ButtonLink>
              </div>
            </div>
          ) : order ? (
            <>
              <p className="mt-5 text-sm uppercase tracking-wider text-ink/70">Order number</p>
              <p className="text-3xl font-black text-berry">{order.order_number}</p>

              <dl className="mx-auto mt-5 grid max-w-sm grid-cols-2 gap-y-2 rounded-xl bg-pink/50 p-4 text-left text-sm">
                <dt className="font-bold">Delivery date</dt>
                <dd>{formatDisplayDate(order.delivery_date)}</dd>
                <dt className="font-bold">Time slot</dt>
                <dd>{formatSlot(order.time_slot)}</dd>
                <dt className="font-bold">Payment</dt>
                <dd>Cash on Delivery ({inr(Number(order.total))})</dd>
              </dl>

              <div className="mt-6 flex flex-wrap justify-center gap-3">
                <ButtonLink to={`/track/${order.id}`}>Track order</ButtonLink>
                <ButtonLink to="/account/orders" variant="ghost">My orders</ButtonLink>
              </div>
            </>
          ) : (
            <div className="mt-6">
              <p>Your order has been placed.</p>
              <div className="mt-5 flex flex-wrap justify-center gap-3">
                {id && <ButtonLink to={`/track/${id}`}>Track order</ButtonLink>}
                <ButtonLink to="/account/orders" variant="ghost">My orders</ButtonLink>
              </div>
            </div>
          )}
        </Card>
      </div>
    </StripedSection>
  )
}
