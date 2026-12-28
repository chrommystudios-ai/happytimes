// Supabase Edge Function: sends owner & customer order emails via Resend.
// Supports `event: 'placed' | 'status_changed'`. Secrets live on the server only:
// RESEND_API_KEY, OWNER_EMAIL, optional RESEND_FROM_EMAIL.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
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

const esc = (s: unknown) =>
  String(s ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')

async function sendResendEmail(
  resendKey: string,
  from: string,
  to: string,
  subject: string,
  html: string,
): Promise<{ ok: boolean; error?: string }> {
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${resendKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ from, to: [to], subject, html }),
  })
  if (!res.ok) {
    const detail = await res.text()
    console.error(`Resend error (${to}):`, detail)
    return { ok: false, error: detail }
  }
  return { ok: true }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const authHeader = req.headers.get('Authorization')
    if (!authHeader) {
      return new Response(JSON.stringify({ error: 'Missing Authorization header' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    const body = await req.json()
    const order_id = body?.order_id
    const event: 'placed' | 'status_changed' = body?.event === 'status_changed' ? 'status_changed' : 'placed'

    if (!order_id || typeof order_id !== 'string') {
      return new Response(JSON.stringify({ error: 'order_id required' }), {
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

    // Caller's JWT + RLS verifies access (owner of order or admin)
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

    const resendKey = Deno.env.get('RESEND_API_KEY')
    const ownerEmail = Deno.env.get('OWNER_EMAIL')
    const fromEmail = Deno.env.get('RESEND_FROM_EMAIL') ?? 'Happy Times <onboarding@resend.dev>'

    if (!resendKey) {
      console.warn('RESEND_API_KEY not configured; skipping email notifications.')
      return new Response(JSON.stringify({ ok: false, skipped: true }), {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    // Look up customer email server-side using service role key
    let customerEmail: string | null = null
    if (supabaseServiceKey && order.user_id) {
      const adminClient = createClient(supabaseUrl, supabaseServiceKey)
      const { data: prof } = await adminClient
        .from('profiles')
        .select('email')
        .eq('id', order.user_id)
        .maybeSingle()
      const candidate = prof?.email ? String(prof.email).trim() : ''
      if (candidate.includes('@')) customerEmail = candidate
    }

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
        return `<li><strong>${esc(i.quantity)} × ${esc(i.product_name)} (${esc(i.weight_kg)} kg)</strong> — ₹${esc(
          Number(i.unit_price) * i.quantity,
        )}<br/><small>${esc(extras)}</small></li>`
      })
      .join('')

    const tasks: Array<Promise<{ target: string; ok: boolean }>> = []

    if (event === 'placed' && ownerEmail) {
      const ownerHtml = `
        <h2>New Happy Times Order: ${esc(order.order_number)}</h2>
        <p><strong>Delivery:</strong> ${esc(order.delivery_date)} (${esc(order.time_slot)})</p>
        <p><strong>Customer:</strong> ${esc(order.customer_name)} · ${esc(order.phone)}${
          customerEmail ? ` · ${esc(customerEmail)}` : ''
        }</p>
        <p><strong>Address:</strong> ${esc(order.address)}${
          order.landmark ? ` (Landmark: ${esc(order.landmark)})` : ''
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
        <p><strong>Subtotal:</strong> ₹${esc(order.subtotal)} · <strong>Delivery:</strong> ₹${esc(order.delivery_fee)}</p>
        <p><strong>Total (Cash on Delivery):</strong> ₹${esc(order.total)}</p>
      `
      tasks.push(
        sendResendEmail(
          resendKey,
          fromEmail,
          ownerEmail,
          `New order ${order.order_number} for ${order.delivery_date} (₹${order.total} COD)`,
          ownerHtml,
        ).then((r) => ({ target: 'owner', ok: r.ok })),
      )
    }

    if (customerEmail) {
      if (event === 'placed') {
        const customerHtml = `
          <h2>Thanks for your order, ${esc(order.customer_name)}!</h2>
          <p>We received your Happy Times order <strong>${esc(order.order_number)}</strong>.</p>
          <p><strong>Delivery:</strong> ${esc(order.delivery_date)} (${esc(order.time_slot)})</p>
          <p><strong>Deliver to:</strong> ${esc(order.address)} — ${esc(order.pincode)}</p>
          <h3>Your items</h3>
          <ul>${itemRows}</ul>
          <p><strong>Total (Cash on Delivery):</strong> ₹${esc(order.total)}</p>
          <p>Pay cash or UPI when your order arrives. Thank you for ordering with Happy Times!</p>
        `
        tasks.push(
          sendResendEmail(
            resendKey,
            fromEmail,
            customerEmail,
            `Order received: ${order.order_number} · Happy Times`,
            customerHtml,
          ).then((r) => ({ target: 'customer', ok: r.ok })),
        )
      } else {
        const label = STATUS_LABELS[String(order.status)] ?? String(order.status)
        const statusHtml = `
          <h2>Order update: ${esc(order.order_number)}</h2>
          <p>Hi ${esc(order.customer_name)},</p>
          <p>Your Happy Times order status is now: <strong>${esc(label)}</strong>.</p>
          <p><strong>Scheduled delivery:</strong> ${esc(order.delivery_date)} (${esc(order.time_slot)})</p>
          <p><strong>Total (Cash on Delivery):</strong> ₹${esc(order.total)}</p>
        `
        tasks.push(
          sendResendEmail(
            resendKey,
            fromEmail,
            customerEmail,
            `${order.order_number} is now ${label} · Happy Times`,
            statusHtml,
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
  } catch (err) {
    console.error(err)
    return new Response(JSON.stringify({ error: 'Unexpected error' }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }
})
