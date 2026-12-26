// Env vars:
//   RAZORPAY_WEBHOOK_SECRET   required - same secret as in Razorpay > Webhooks
//   AUTO_INVOICE_WEBHOOK_URL  optional - receives the auto-invoice JSON by POST
import { createHmac, timingSafeEqual } from "node:crypto";
import { BUSINESS_WHATSAPP, makeRefId } from "../../public/doc-core.js";

const HANDLED_EVENTS = new Set(["payment.captured", "payment_link.paid"]);
const FORWARD_TIMEOUT_MS = 4000; // Razorpay expects a reply within 5 seconds

const fail = (status, error, headers) => Response.json({ success: false, error }, { status, headers });

function signatureMatches(rawBody, signature, secret) {
  const expected = Buffer.from(createHmac("sha256", secret).update(rawBody).digest("hex"));
  const received = Buffer.from(signature);
  return received.length === expected.length && timingSafeEqual(received, expected);
}

function buildAutoInvoice(event) {
  const payment = event.payload?.payment?.entity ?? {};
  const link = event.payload?.payment_link?.entity ?? {};
  // Razorpay sends notes as [] when empty, so check each entity for the key itself.
  const sourceRefId = payment.notes?.ref_id || link.notes?.ref_id || null;
  const amountPaise = payment.amount ?? link.amount_paid ?? link.amount ?? 0;

  // Use the payment's own time so retries, and the two events Razorpay sends
  // for one payment link, all produce the same fallback ID.
  const seconds = payment.created_at ?? event.created_at;
  const paidAt = seconds ? new Date(seconds * 1000) : new Date();

  return {
    invoiceId: sourceRefId || makeRefId("INV", paidAt),
    sourceRefId,
    event: event.event,
    paymentId: payment.id ?? null,
    orderId: payment.order_id ?? null,
    paymentLinkId: link.id ?? null,
    amountInr: amountPaise / 100,
    currency: payment.currency ?? link.currency ?? "INR",
    customerName: link.customer?.name ?? null,
    customerEmail: payment.email ?? link.customer?.email ?? null,
    customerContact: payment.contact ?? link.customer?.contact ?? null,
    status: "PAID_AUTO_INVOICED",
    businessWhatsApp: BUSINESS_WHATSAPP,
    paidAt: paidAt.toISOString(),
  };
}

export default async (req) => {
  if (req.method !== "POST") return fail(405, "Method not allowed. Use POST.", { Allow: "POST" });

  const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
  if (!secret) {
    console.error("RAZORPAY_WEBHOOK_SECRET is not set");
    return fail(500, "Webhook is not configured.");
  }

  // The signature covers the exact bytes sent, so verify before parsing.
  const rawBody = Buffer.from(await req.arrayBuffer());
  if (!signatureMatches(rawBody, req.headers.get("x-razorpay-signature") ?? "", secret)) {
    return fail(401, "Invalid signature.");
  }

  let event;
  try {
    event = JSON.parse(rawBody.toString("utf8"));
  } catch {
    return fail(400, "Request body must be valid JSON.");
  }

  if (!HANDLED_EVENTS.has(event?.event)) {
    return Response.json({ success: true, ignored: event?.event ?? null });
  }

  const autoInvoice = buildAutoInvoice(event);
  const forwardUrl = process.env.AUTO_INVOICE_WEBHOOK_URL;

  if (forwardUrl) {
    try {
      const res = await fetch(forwardUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(autoInvoice),
        signal: AbortSignal.timeout(FORWARD_TIMEOUT_MS),
      });
      if (!res.ok) throw new Error(`status ${res.status}`);
    } catch (err) {
      // A non-2xx reply makes Razorpay retry, so the invoice is not lost.
      console.error("Auto-invoice forward failed", autoInvoice.invoiceId, err.message);
      return fail(502, "Could not deliver the auto-invoice.");
    }
  }

  console.log("Auto-invoice", autoInvoice.invoiceId, autoInvoice.paymentId, autoInvoice.amountInr);
  return Response.json({ success: true, forwarded: Boolean(forwardUrl), autoInvoice });
};
