import { z } from 'zod'

export function normalizeIndianPhone(raw: string): string {
  const stripped = raw.replace(/[\s-]/g, '')
  return stripped.replace(/^(\+91|91|0)(?=[0-9]{10}$)/, '')
}

export const checkoutSchema = z.object({
  selected_address_id: z.string().optional().default('new'),
  customer_name: z.string().trim().min(2, 'Please enter your name (at least 2 characters).'),
  phone: z
    .string()
    .trim()
    .refine((v) => /^[6-9][0-9]{9}$/.test(normalizeIndianPhone(v)), {
      message: 'Enter a valid 10-digit Indian mobile number.',
    }),
  address: z.string().trim().min(6, 'Please enter your full delivery address.'),
  landmark: z.string().trim().max(200, 'Landmark is too long.').optional().default(''),
  pincode: z
    .string()
    .trim()
    .regex(/^[0-9]{6}$/, 'Enter a 6-digit pincode.'),
  save_address: z.boolean().optional().default(false),
  delivery_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Please choose an available delivery date.'),
  time_slot: z.string().min(1, 'Please select a delivery slot.'),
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

export type CheckoutFormValues = z.infer<typeof checkoutSchema>

export const DELIVERY_STEP_FIELDS = [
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
