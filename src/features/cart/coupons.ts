import { supabase } from '../../lib/supabase'

export type DiscountType = 'percent' | 'fixed'

export interface AppliedCoupon {
  code: string
  discountType: DiscountType
  discountValue: number
  discountAmount: number
  description?: string
}

export interface CouponRecord {
  id: string
  code: string
  description: string
  discount_type: DiscountType
  discount_value: number
  min_order_amount: number
  max_discount_amount: number | null
  max_uses: number | null
  used_count: number
  one_per_user: boolean
  expires_at: string | null
  active: boolean
  created_at: string
}

export type ValidateCouponResult =
  | { valid: true; coupon: AppliedCoupon }
  | { valid: false; message: string }

interface ValidateRpcResponse {
  valid?: boolean
  code?: string
  discount_type?: DiscountType
  discount_value?: number
  discount_amount?: number
  description?: string
  message?: string
}

export async function validateCouponCode(
  code: string,
  subtotal: number,
): Promise<ValidateCouponResult> {
  const clean = code.trim().toUpperCase()
  if (!clean) return { valid: false, message: 'Enter a coupon code.' }
  if (!supabase) return { valid: false, message: 'Coupon service is currently unavailable.' }

  const { data, error } = await supabase.rpc('validate_coupon', {
    p_code: clean,
    p_subtotal: Math.max(0, subtotal),
  })

  if (error) {
    return { valid: false, message: error.message || 'Could not verify coupon.' }
  }

  const res = (data ?? {}) as ValidateRpcResponse
  if (!res.valid || !res.code || !res.discount_type) {
    return { valid: false, message: res.message || 'Invalid coupon code.' }
  }

  return {
    valid: true,
    coupon: {
      code: res.code,
      discountType: res.discount_type,
      discountValue: Number(res.discount_value ?? 0),
      discountAmount: Number(res.discount_amount ?? 0),
      description: res.description || undefined,
    },
  }
}
