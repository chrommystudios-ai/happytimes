// Supabase Edge Function: sends owner & customer order emails via Resend.
// Supports `event: 'placed' | 'status_changed'`. Secrets live on the server only:
// RESEND_API_KEY, OWNER_EMAIL, optional RESEND_FROM_EMAIL, optional SITE_URL.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const SITE_URL = Deno.env.get('SITE_URL')?.replace(/\/+$/, '')
const ALLOWED_ORIGINS = new Set<string>([
  'https://happytimes.vercel.app',
  'http://localhost:5173',
  'http://localhost:4173',
  ...(SITE_URL ? [SITE_URL] : []),
])

function corsFor(req: Request): { headers: Record<string, string>; blocked: boolean } {
  const origin = req.headers.get('origin')?.replace(/\/+$/, '') ?? ''
  if (!origin) {
    return {
      headers: {
        'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
        'Access-Control-Allow-Methods': 'POST, OPTIONS',
      },
      blocked: false,
    }
  }
  if (!ALLOWED_ORIGINS.has(origin)) {
    return { headers: { Vary: 'Origin' }, blocked: true }
  }
  return {
    headers: {
      'Access-Control-Allow-Origin': origin,
      'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      Vary: 'Origin',
    },
    blocked: false,
  }
}

const STATUS_LABELS: Record<string, string> = {
  placed: 'Order Placed',
  confirmed: 'Confirmed by Bakery',
  baking: 'Baking Fresh',
  decorating: 'Frosting & Decorating',
  out_for_delivery: 'Out for Delivery',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
}

function statusLabelForEmail(status: string, isPickup: boolean): string {
  if (isPickup) {
    if (status === 'out_for_delivery') return 'Ready for Pickup'
    if (status === 'delivered') return 'Picked Up'
  }
  return STATUS_LABELS[status] ?? status
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

const esc = (s: unknown) =>
  String(s ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')

async function sendResendEmail(
  resendKey: string,
  from: string,
  to: string,
  subject: string,
  html: string,
  headers?: Record<string, string>,
): Promise<{ ok: boolean; error?: string }> {
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${resendKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ from, to: [to], subject, html, ...(headers ? { headers } : {}) }),
  })
  if (!res.ok) {
    console.error(`Resend delivery error (${res.status})`)
    return { ok: false }
  }
  return { ok: true }
}

Deno.serve(async (req) => {
  const { headers: corsHeaders, blocked } = corsFor(req)

  if (req.method === 'OPTIONS') {
    if (blocked) return new Response('Origin not allowed', { status: 403, headers: corsHeaders })
    return new Response('ok', { headers: corsHeaders })
  }

  if (blocked) {
    return new Response(JSON.stringify({ error: 'Origin not allowed' }), {
      status: 403,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }

  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), {
      status: 405,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }

  try {
    const authHeader = req.headers.get('Authorization')
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return new Response(JSON.stringify({ error: 'Missing Authorization header' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    const body = await req.json().catch(() => null)
    const order_id = body?.order_id
    const event: 'placed' | 'status_changed' = body?.event === 'status_changed' ? 'status_changed' : 'placed'

    if (!order_id || typeof order_id !== 'string' || !UUID_RE.test(order_id)) {
      return new Response(JSON.stringify({ error: 'Valid order_id required' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!
    const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY')!
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
    const supabase = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
    })

    // Explicitly verify JWT signature & user session
    const {
      data: { user: authUser },
      error: authErr,
    } = await supabase.auth.getUser()
    if (authErr || !authUser) {
      return new Response(JSON.stringify({ error: 'Invalid or expired session' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    // Caller's JWT + RLS verifies ownership (order owner or admin)
    const { data: order, error: orderErr } = await supabase
      .from('orders')
      .select('*, order_items(*)')
      .eq('id', order_id)
      .single()

    if (orderErr || !order) {
      return new Response(JSON.stringify({ error: 'Order not found' }), {
        status: 404,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    if (event === 'status_changed') {
      const { data: isAdmin } = await supabase.rpc('is_admin')
      if (!isAdmin) {
        return new Response(JSON.stringify({ error: 'Admin access required' }), {
          status: 403,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        })
      }
    }

    const adminClient = supabaseServiceKey ? createClient(supabaseUrl, supabaseServiceKey) : null

    // Anti-spam / replay protection:
    // - 'placed' email can only be claimed once per order
    // - 'status_changed' enforces a 5-second per-order cooldown
    if (adminClient) {
      if (event === 'placed') {
        const { data: claimed } = await adminClient
          .from('orders')
          .update({ placed_notified_at: new Date().toISOString() })
          .eq('id', order_id)
          .is('placed_notified_at', null)
          .select('id')
          .maybeSingle()

        if (!claimed) {
          return new Response(JSON.stringify({ ok: true, skipped: true, reason: 'already_notified' }), {
            status: 200,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          })
        }
      } else {
        const fiveSecAgo = new Date(Date.now() - 5000).toISOString()
        const { data: claimed } = await adminClient
          .from('orders')
          .update({ last_status_notified_at: new Date().toISOString() })
          .eq('id', order_id)
          .or(`last_status_notified_at.is.null,last_status_notified_at.lt.${fiveSecAgo}`)
          .select('id')
          .maybeSingle()

        if (!claimed) {
          return new Response(JSON.stringify({ ok: true, skipped: true, reason: 'rate_limited' }), {
            status: 200,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          })
        }
      }
    }

    const resendKey = Deno.env.get('RESEND_API_KEY')
    const ownerEmail = Deno.env.get('OWNER_EMAIL')
    const fromEmail = Deno.env.get('RESEND_FROM_EMAIL') ?? 'Happy Times Bakes <onboarding@resend.dev>'

    if (!resendKey) {
      return new Response(JSON.stringify({ ok: false, skipped: true }), {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    // Look up customer email & notification preference server-side using service role key
    let customerEmail: string | null = null
    let allowCustomerEmails = true
    let unsubscribeToken: string | null = null
    if (adminClient && order.user_id) {
      const { data: prof } = await adminClient
        .from('profiles')
        .select('email,email_notifications,unsubscribe_token')
        .eq('id', order.user_id)
        .maybeSingle()
      const candidate = prof?.email ? String(prof.email).trim() : ''
      if (candidate.includes('@') && !candidate.endsWith('@deleted.invalid')) {
        customerEmail = candidate
      }
      allowCustomerEmails = prof?.email_notifications !== false
      unsubscribeToken = prof?.unsubscribe_token ? String(prof.unsubscribe_token) : null
    }

    const baseSiteUrl = SITE_URL || 'https://happytimes.vercel.app'
    const unsubscribeUrl = unsubscribeToken
      ? `${baseSiteUrl}/unsubscribe?token=${encodeURIComponent(unsubscribeToken)}`
      : `${baseSiteUrl}/unsubscribe`
    const prefsUrl = `${baseSiteUrl}/account/profile`
    const customerHeaders: Record<string, string> = {
      'List-Unsubscribe': `<${unsubscribeUrl}>`,
      'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
    }
    const emailFooter = `
      <hr style="margin-top:24px;border:none;border-top:1px solid #eadad6;" />
      <p style="font-size:12px;color:#555;line-height:1.5;">
        Sent by Happy Times Bakes · Cash on Delivery.<br/>
        Don&apos;t want order email updates?
        <a href="${esc(unsubscribeUrl)}" style="color:#AD2A41;font-weight:bold;">Unsubscribe</a>
        or <a href="${esc(prefsUrl)}" style="color:#AD2A41;">manage notification preferences</a>.
      </p>
    `

    const items = (order.order_items ?? []) as Array<{
      product_name: string
      weight_kg: number
      quantity: number
      unit_price: number
      egg: string
      message?: string
      message_colour?: string
      item_notes?: string
      options?: Array<{ type: string; name: string }>
    }>

    const itemRows = items
      .map((i) => {
        const opts = Array.isArray(i.options) ? i.options.map((o) => o.name).join(', ') : ''
        const extras = [
          i.egg === 'eggless' ? 'Eggless' : 'With egg',
          opts,
          i.message ? `Message: "${i.message}"${i.message_colour ? ` (${i.message_colour})` : ''}` : '',
          i.item_notes ? `Notes: ${i.item_notes}` : '',
        ]
          .filter(Boolean)
          .join(' · ')
        return `<li><strong>${esc(i.quantity)} × ${esc(i.product_name)} (${
          Number(i.weight_kg) === 0.5 && /cupcake|reward/i.test(i.product_name)
            ? 'Box of 6'
            : `${esc(i.weight_kg)} kg`
        })</strong> — ${
          Number(i.unit_price) === 0 ? 'Free (Reward)' : `₹${esc(Number(i.unit_price) * i.quantity)}`
        }<br/><small>${esc(extras)}</small></li>`
      })
      .join('')

    const isPickup = order.fulfillment_type === 'pickup'
    const paymentLabel = isPickup ? 'Pay at Pickup' : 'Cash on Delivery'
    const tasks: Array<Promise<{ target: string; ok: boolean }>> = []

    if (event === 'placed' && ownerEmail) {
      const ownerHtml = `
        <h2>New Happy Times Bakes Order: ${esc(order.order_number)} (${isPickup ? 'Self-Pickup' : 'Home Delivery'})</h2>
        <p><strong>${isPickup ? 'Pickup' : 'Delivery'}:</strong> ${esc(order.delivery_date)} (${esc(order.time_slot)})</p>
        <p><strong>Customer:</strong> ${esc(order.customer_name)} · ${esc(order.phone)}${
          customerEmail ? ` · ${esc(customerEmail)}` : ''
        }</p>
        <p><strong>${isPickup ? 'Pickup location' : 'Address'}:</strong> ${esc(order.address)}${
          order.landmark ? ` (${isPickup ? 'Note' : 'Landmark'}: ${esc(order.landmark)})` : ''
        } — ${esc(order.pincode)}</p>
        ${
          order.occasion || order.person_name
            ? `<p><strong>Occasion:</strong> ${esc(order.occasion)} ${
                order.occasion_date ? `on ${esc(order.occasion_date)}` : ''
              } ${order.person_name ? `for ${esc(order.person_name)}` : ''}</p>`
            : ''
        }
        ${order.notes ? `<p><strong>Notes:</strong> ${esc(order.notes)}</p>` : ''}
        <h3>Items</h3>
        <ul>${itemRows}</ul>
        <p><strong>Subtotal:</strong> ₹${esc(order.subtotal)} · <strong>${
          isPickup ? 'Pickup fee' : 'Delivery'
        }:</strong> ${isPickup ? 'Free (₹0)' : `₹${esc(order.delivery_fee)}`}</p>
        <p><strong>Total (${paymentLabel}):</strong> ₹${esc(order.total)}</p>
      `
      tasks.push(
        sendResendEmail(
          resendKey,
          fromEmail,
          ownerEmail,
          `New ${isPickup ? 'pickup ' : ''}order ${order.order_number} for ${order.delivery_date} (₹${order.total} ${isPickup ? 'Pickup' : 'COD'})`,
          ownerHtml,
        ).then((r) => ({ target: 'owner', ok: r.ok })),
      )
    }

    if (customerEmail && allowCustomerEmails) {
      if (event === 'placed') {
        const customerHtml = `
          <h2>Thanks for your order, ${esc(order.customer_name)}!</h2>
          <p>We received your Happy Times Bakes ${isPickup ? 'self-pickup ' : ''}order <strong>${esc(order.order_number)}</strong>.</p>
          <p><strong>${isPickup ? 'Pickup schedule' : 'Delivery'}:</strong> ${esc(order.delivery_date)} (${esc(order.time_slot)})</p>
          <p><strong>${isPickup ? 'Pickup from' : 'Deliver to'}:</strong> ${esc(order.address)} — ${esc(order.pincode)}</p>
          ${isPickup && order.landmark ? `<p><strong>Pickup note:</strong> ${esc(order.landmark)}</p>` : ''}
          <h3>Your items</h3>
          <ul>${itemRows}</ul>
          <p><strong>Subtotal:</strong> ₹${esc(order.subtotal)} · <strong>${
            isPickup ? 'Pickup fee' : 'Delivery'
          }:</strong> ${isPickup ? 'Free (₹0)' : `₹${esc(order.delivery_fee)}`}</p>
          <p><strong>Total (${paymentLabel}):</strong> ₹${esc(order.total)}</p>
          <p>${
            isPickup
              ? 'Pay cash or UPI when collecting your order from our Podanur kitchen. Thank you for ordering with Happy Times Bakes!'
              : 'Pay cash or UPI when your order arrives. Thank you for ordering with Happy Times Bakes!'
          }</p>
          ${emailFooter}
        `
        tasks.push(
          sendResendEmail(
            resendKey,
            fromEmail,
            customerEmail,
            `Order received: ${order.order_number} · Happy Times Bakes`,
            customerHtml,
            customerHeaders,
          ).then((r) => ({ target: 'customer', ok: r.ok })),
        )
      } else {
        const label = statusLabelForEmail(String(order.status), isPickup)
        const statusHtml = `
          <h2>Order update: ${esc(order.order_number)}</h2>
          <p>Hi ${esc(order.customer_name)},</p>
          <p>Your Happy Times Bakes ${isPickup ? 'self-pickup ' : ''}order status is now: <strong>${esc(label)}</strong>.</p>
          <p><strong>${isPickup ? 'Scheduled pickup' : 'Scheduled delivery'}:</strong> ${esc(order.delivery_date)} (${esc(order.time_slot)})</p>
          ${isPickup ? `<p><strong>Pickup address:</strong> ${esc(order.address)}</p>` : ''}
          <p><strong>Total (${paymentLabel}):</strong> ₹${esc(order.total)}</p>
          ${emailFooter}
        `
        tasks.push(
          sendResendEmail(
            resendKey,
            fromEmail,
            customerEmail,
            `${order.order_number} is now ${label} · Happy Times Bakes`,
            statusHtml,
            customerHeaders,
          ).then((r) => ({ target: 'customer_status', ok: r.ok })),
        )
      }
    }

    if (tasks.length === 0) {
      return new Response(JSON.stringify({ ok: false, skipped: true }), {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    const results = await Promise.all(tasks)
    return new Response(JSON.stringify({ ok: results.some((r) => r.ok), results }), {
      status: 200,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  } catch {
    return new Response(JSON.stringify({ error: 'Unexpected error' }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }
})
