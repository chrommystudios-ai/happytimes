import { useEffect, useState } from 'react'
import { useLocation, useParams } from 'react-router-dom'
import { motion } from 'framer-motion'
import { CheckCircle2 } from 'lucide-react'
import { ButtonLink } from '../components/ui/Button'
import Card from '../components/ui/Card'
import { ReceiptPrinter, type ReceiptItem } from '../components/ui/receipt-printer'
import SectionTitle from '../components/ui/SectionTitle'
import { Skeleton } from '../components/ui/Skeleton'
import StripedSection from '../components/ui/StripedSection'
import { formatDisplayDate, formatSlot } from '../features/checkout/dates'
import OrderCelebration from '../features/order/OrderCelebration'
import { orderItemWeightLabel, type FulfillmentType, type OrderItemRecord } from '../features/order/orderTypes'
import { useBusinessDetails } from '../lib/siteConfig'
import { supabase } from '../lib/supabase'

interface OrderSummary {
  id: string
  order_number: string
  fulfillment_type?: FulfillmentType
  delivery_date: string
  time_slot: string
  subtotal?: number
  discount_amount?: number
  coupon_code?: string | null
  delivery_fee?: number
  total: number
  customer_name?: string
  order_items?: OrderItemRecord[]
}

export default function Confirmed() {
  const { id } = useParams<{ id: string }>()
  const business = useBusinessDetails()
  const loc = useLocation()
  const navState = loc.state as { order?: OrderSummary; receiptItems?: ReceiptItem[] } | null
  const stateOrder = navState?.order ?? null
  const [order, setOrder] = useState<OrderSummary | null>(stateOrder)
  const [receiptItems, setReceiptItems] = useState<ReceiptItem[]>(navState?.receiptItems ?? [])
  const [loading, setLoading] = useState(!stateOrder && Boolean(supabase && id))
  const [error, setError] = useState('')

  useEffect(() => {
    if (!supabase || !id) return
    if (order && receiptItems.length > 0) return
    let alive = true
    void (async () => {
      const { data, error: qErr } = await supabase
        .from('orders')
        .select('id,order_number,fulfillment_type,delivery_date,time_slot,subtotal,discount_amount,coupon_code,delivery_fee,total,customer_name,order_items(*)')
        .eq('id', id)
        .maybeSingle()
      if (!alive) return
      if (qErr) {
        if (!order) setError(qErr.message)
      } else if (data) {
        const rec = data as OrderSummary
        setOrder(rec)
        if (rec.order_items && rec.order_items.length > 0) {
          setReceiptItems(
            rec.order_items.map((i) => ({
              name: `${i.product_name} (${orderItemWeightLabel(Number(i.weight_kg), i.product_name)})`,
              quantity: i.quantity,
              price: Number(i.unit_price),
              detail: i.egg === 'eggless' ? 'Eggless' : undefined,
            })),
          )
        }
      }
      setLoading(false)
    })()
    return () => {
      alive = false
    }
  }, [id, order, receiptItems.length])

  return (
    <StripedSection className="flex-1 px-4 py-10">
      <div className="mx-auto max-w-4xl">
        <SectionTitle as="h1">Order confirmed</SectionTitle>

        {loading ? (
          <Card className="mx-auto mt-6 max-w-xl">
            <div role="status" aria-label="Loading order" className="mx-auto grid max-w-sm gap-3 py-4">
              <Skeleton className="mx-auto h-6 w-32" />
              <Skeleton className="h-44 w-full rounded-2xl" />
            </div>
          </Card>
        ) : error ? (
          <Card className="mx-auto mt-6 max-w-xl text-center">
            <OrderCelebration play />
            <p role="alert" className="mt-4 font-bold text-berry">{error}</p>
            <div className="mt-5 flex flex-wrap justify-center gap-3">
              <ButtonLink to="/account/orders">My orders</ButtonLink>
            </div>
          </Card>
        ) : order ? (
          <div className="mt-6 grid items-start gap-6 md:grid-cols-[minmax(0,1fr)_340px] md:gap-8">
            <Card className="text-center">
              <OrderCelebration play />
              <motion.div
                initial={{ opacity: 0, scale: 0.85, y: 8 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                transition={{ delay: 0.2, type: 'spring', stiffness: 320, damping: 20 }}
                className="mx-auto mt-4 inline-flex items-center gap-1.5 rounded-full bg-[#DFF2E6] px-4 py-1.5 text-xs font-black text-[#1D6B4A]"
              >
                <CheckCircle2 size={15} aria-hidden="true" />
                Order Confirmed!
              </motion.div>
              <p className="mt-3 text-2xl font-black text-berry">{order.order_number}</p>
              <p className="mt-1.5 inline-block rounded-full bg-pink/70 px-3 py-0.5 text-[11px] font-bold text-berry">
                {order.fulfillment_type === 'pickup' ? 'Self-Pickup · Podanur Kitchen' : 'Home Delivery · COD'}
              </p>
              <p className="mt-1.5 text-xs text-ink/70">
                Your receipt is ready. Pull to tear or tap <strong>Export</strong> to save a copy.
              </p>

              <div className="mt-5 flex flex-wrap justify-center gap-3">
                <ButtonLink to={`/track/${order.id}`}>Track order</ButtonLink>
                <ButtonLink to="/account/orders" variant="ghost">My orders</ButtonLink>
              </div>
            </Card>

            <ReceiptPrinter
              store={business.name}
              address={[
                business.phone,
                order.fulfillment_type === 'pickup' ? 'Self-Pickup · Pay at Kitchen' : 'Coimbatore · COD',
              ]
                .filter(Boolean)
                .join(' · ')}
              orderNumber={order.order_number}
              slotLabel={formatSlot(order.time_slot)}
              date={formatDisplayDate(order.delivery_date)}
              customerName={order.customer_name}
              fulfillmentType={order.fulfillment_type}
              items={receiptItems}
              subtotal={order.subtotal !== undefined ? Number(order.subtotal) : undefined}
              discountAmount={Number(order.discount_amount ?? 0)}
              couponCode={order.coupon_code}
              deliveryFee={Number(order.delivery_fee ?? 0)}
              total={Number(order.total)}
              autoPrint
            />
          </div>
        ) : (
          <Card className="mx-auto mt-6 max-w-xl text-center">
            <OrderCelebration play />
            <p className="mt-4">Your order has been placed.</p>
            <div className="mt-5 flex flex-wrap justify-center gap-3">
              {id && <ButtonLink to={`/track/${id}`}>Track order</ButtonLink>}
              <ButtonLink to="/account/orders" variant="ghost">My orders</ButtonLink>
            </div>
          </Card>
        )}
      </div>
    </StripedSection>
  )
}
