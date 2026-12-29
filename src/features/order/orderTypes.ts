import type { CartItem } from '../cart/CartContext'
import type { MenuData } from '../menu/menuData'
import { basePrice, type Weight } from '../menu/pricing'

export type FulfillmentType = 'delivery' | 'pickup'

export type OrderStatus =
  | 'placed'
  | 'confirmed'
  | 'baking'
  | 'decorating'
  | 'out_for_delivery'
  | 'delivered'
  | 'cancelled'

export interface OrderItemOption {
  id: string
  type: string
  name: string
  price: number
}

export interface OrderItemRecord {
  id: string
  order_id: string
  product_id: string | null
  product_name: string
  weight_kg: number
  quantity: number
  unit_price: number
  egg: 'egg' | 'eggless'
  options: OrderItemOption[]
  message: string | null
  message_colour: string | null
  reference_photo_path: string | null
  item_notes: string | null
}

export interface OrderStatusHistoryRecord {
  id: number
  order_id: string
  status: OrderStatus
  changed_by: string | null
  changed_at: string
}

export interface OrderRecord {
  id: string
  order_number: string
  user_id: string
  status: OrderStatus
  fulfillment_type?: FulfillmentType
  customer_name: string
  phone: string
  address: string
  landmark: string | null
  pincode: string
  delivery_date: string
  time_slot: string
  occasion: string | null
  occasion_date: string | null
  person_name: string | null
  notes: string | null
  is_custom: boolean
  payment_method: string
  coupon_code?: string | null
  discount_amount?: number
  subtotal: number
  delivery_fee: number
  total: number
  created_at: string
  order_items?: OrderItemRecord[]
  order_status_history?: OrderStatusHistoryRecord[]
  counts_toward_loyalty?: boolean
  loyalty_reward_applied?: boolean
  loyalty_stamps_cost?: number
}

export function orderItemWeightLabel(w: number, productName?: string): string {
  if (w === 0.5 && productName && /cupcake|reward/i.test(productName)) return 'Box of 6'
  if (w === 1 && productName && /cupcake/i.test(productName)) return 'Box of 12'
  return w === 0.5 ? '½ kg' : `${w} kg`
}

export const STATUS_STEPS: { key: Exclude<OrderStatus, 'cancelled'>; label: string; hint: string }[] = [
  { key: 'placed', label: 'Placed', hint: 'Order received' },
  { key: 'confirmed', label: 'Confirmed', hint: 'Accepted by our kitchen' },
  { key: 'baking', label: 'Baking', hint: 'Fresh sponge in the oven' },
  { key: 'decorating', label: 'Decorating', hint: 'Frosting and finishing touches' },
  { key: 'out_for_delivery', label: 'Out for delivery', hint: 'On the way to your door' },
  { key: 'delivered', label: 'Delivered', hint: 'Enjoy your celebration!' },
]

export const STATUS_LABEL: Record<OrderStatus, string> = {
  placed: 'Placed',
  confirmed: 'Confirmed',
  baking: 'Baking',
  decorating: 'Decorating',
  out_for_delivery: 'Out for delivery',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
}

export const isPickupOrder = (order?: Pick<OrderRecord, 'fulfillment_type'> | null): boolean =>
  order?.fulfillment_type === 'pickup'

export function statusLabelFor(status: OrderStatus, fulfillment?: FulfillmentType): string {
  if (fulfillment === 'pickup') {
    if (status === 'out_for_delivery') return 'Ready for pickup'
    if (status === 'delivered') return 'Picked up'
  }
  return STATUS_LABEL[status]
}

export function statusStepsFor(
  fulfillment?: FulfillmentType,
): { key: Exclude<OrderStatus, 'cancelled'>; label: string; hint: string }[] {
  if (fulfillment !== 'pickup') return STATUS_STEPS
  return STATUS_STEPS.map((s) => {
    if (s.key === 'out_for_delivery') {
      return { ...s, label: 'Ready for pickup', hint: 'Packed and waiting at our Podanur kitchen' }
    }
    if (s.key === 'delivered') {
      return { ...s, label: 'Picked up', hint: 'Collected — enjoy your celebration!' }
    }
    return s
  })
}

export function displayOrderAddress(order: Pick<OrderRecord, 'address' | 'fulfillment_type'>): string {
  if (order.fulfillment_type === 'pickup') {
    return order.address.replace(/^Self-Pickup:\s*/i, '')
  }
  return order.address
}

export function formatDateTimeIST(iso: string): string {
  const dt = new Date(iso)
  if (Number.isNaN(dt.getTime())) return iso
  return new Intl.DateTimeFormat('en-IN', {
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
    timeZone: 'Asia/Kolkata',
  }).format(dt)
}

export function reorderAtCurrentPrices(
  orderItems: OrderItemRecord[],
  menu: MenuData,
  egglessSurcharge: number,
  add: (item: Omit<CartItem, 'id'>) => string,
): { added: number; skipped: string[] } {
  let added = 0
  const skipped: string[] = []

  for (const item of orderItems) {
    if (Number(item.unit_price) === 0 || /\(Free Reward\)/i.test(item.product_name)) {
      continue
    }
    const product =
      (item.product_id ? menu.products.find((p) => p.id === item.product_id) : undefined) ??
      menu.products.find((p) => p.name.toLowerCase() === item.product_name.toLowerCase())

    if (!product) {
      skipped.push(item.product_name)
      continue
    }

    const rawW = Number(item.weight_kg)
    const weight: Weight = rawW === 0.5 || rawW === 1 || rawW === 1.5 || rawW === 2 ? rawW : 1
    const matchedOpts = (Array.isArray(item.options) ? item.options : [])
      .map(
        (saved) =>
          menu.options.find((o) => o.id === saved.id) ??
          menu.options.find((o) => o.type === saved.type && o.name === saved.name),
      )
      .filter((o): o is NonNullable<typeof o> => Boolean(o))

    const unitPrice =
      basePrice(product, weight) +
      matchedOpts.reduce((sum, o) => sum + o.price, 0) +
      (item.egg === 'eggless' ? egglessSurcharge : 0)

    const optionMap: Record<string, string | string[]> = {}
    for (const o of matchedOpts) {
      const existing = optionMap[o.type]
      if (existing) {
        optionMap[o.type] = Array.isArray(existing) ? [...existing, o.name] : [existing, o.name]
      } else {
        optionMap[o.type] = o.name
      }
    }

    add({
      cakeId: product.id,
      name: product.name,
      weightKg: weight,
      unitPrice,
      quantity: Math.max(1, Math.min(10, item.quantity)),
      egg: item.egg,
      optionIds: matchedOpts.map((o) => o.id),
      options: optionMap,
      message: item.message ?? undefined,
      messageColour: item.message_colour ?? undefined,
      notes: item.item_notes ?? undefined,
      needs72h: matchedOpts.some((o) => o.needs72h),
    })
    added++
  }

  return { added, skipped }
}
