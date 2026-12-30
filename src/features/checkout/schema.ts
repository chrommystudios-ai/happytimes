import { z } from 'zod'

export const COIMBATORE_PIN_RE = /^641[0-9]{3}$/

export function normalizeIndianPhone(raw: string): string {
  const stripped = raw.replace(/[\s-]/g, '')
  return stripped.replace(/^(\+91|91|0)(?=[0-9]{10}$)/, '')
}

export const checkoutSchema = z
  .object({
    fulfillment_type: z.enum(['delivery', 'pickup']).default('delivery'),
    selected_address_id: z.string().optional().default('new'),
    customer_name: z.string().trim().min(2, 'Please enter your name (at least 2 characters).'),
    phone: z
      .string()
      .trim()
      .refine((v) => /^[6-9][0-9]{9}$/.test(normalizeIndianPhone(v)), {
        message: 'Enter a valid 10-digit Indian mobile number.',
      }),
    address: z.string().trim().optional().default(''),
    landmark: z.string().trim().max(200, 'Landmark is too long.').optional().default(''),
    pincode: z.string().trim().optional().default(''),
    save_address: z.boolean().optional().default(false),
    delivery_date: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'Please choose an available date.'),
    time_slot: z.string().min(1, 'Please select a time slot.'),
    occasion: z.string().trim().max(80).optional().default(''),
    occasion_date: z
      .string()
      .refine((v) => v === '' || /^\d{4}-\d{2}-\d{2}$/.test(v), 'Invalid occasion date.')
      .optional()
      .default(''),
    person_name: z.string().trim().max(80).optional().default(''),
    notes: z.string().trim().max(1000).optional().default(''),
    accept_terms: z.boolean().refine((v) => v === true, {
      message: 'Please confirm age (18+ / guardian permission) and accept the Terms, Privacy Policy & Refund Policy.',
    }),
  })
  .superRefine((data, ctx) => {
    if (data.fulfillment_type === 'delivery') {
      if (data.address.trim().length < 6) {
        ctx.addIssue({
          code: 'custom',
          path: ['address'],
          message: 'Please enter your full delivery address.',
        })
      } else if (data.address.trim().length > 500) {
        ctx.addIssue({
          code: 'custom',
          path: ['address'],
          message: 'Delivery address must be 500 characters or fewer.',
        })
      }
      if (!/^[0-9]{6}$/.test(data.pincode.trim())) {
        ctx.addIssue({
          code: 'custom',
          path: ['pincode'],
          message: 'Enter a 6-digit Coimbatore pincode.',
        })
      } else if (!COIMBATORE_PIN_RE.test(data.pincode.trim())) {
        ctx.addIssue({
          code: 'custom',
          path: ['pincode'],
          message: 'Home delivery is available in Coimbatore only (641xxx pincodes).',
        })
      }
    }
  })

export type CheckoutFormValues = z.infer<typeof checkoutSchema>

export const DELIVERY_STEP_FIELDS = [
  'fulfillment_type',
  'customer_name',
  'phone',
  'address',
  'landmark',
  'pincode',
] as const satisfies readonly (keyof CheckoutFormValues)[]

export const SCHEDULE_STEP_FIELDS = [
  'delivery_date',
  'time_slot',
  'occasion',
  'occasion_date',
  'person_name',
  'notes',
] as const satisfies readonly (keyof CheckoutFormValues)[]
