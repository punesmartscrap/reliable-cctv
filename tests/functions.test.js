import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { createServer } from "node:http";
import { test } from "node:test";
import createDoc from "../netlify/functions/create-doc.js";
import webhook from "../netlify/functions/razorpay-webhook.js";
import { DOC_TYPES, makeRefId, normalizePhone } from "../public/doc-core.js";

const URL_BASE = "https://example.test/";
const SECRET = "test-secret";
const post = (body) => new Request(URL_BASE, { method: "POST", body });
const signed = (payload, secret = SECRET) => {
  const body = JSON.stringify(payload);
  const sig = createHmac("sha256", secret).update(body).digest("hex");
  return new Request(URL_BASE, { method: "POST", body, headers: { "X-Razorpay-Signature": sig } });
};
const valid = { docType: "TICKET", customerName: "Deshpande Hardware", customerPhone: "9822014375" };

test("IDs use India time, including midnight and year rollover", () => {
  assert.equal(makeRefId("TKT", new Date("2026-12-31T18:30:00Z")), "RC-TKT-010127-000000");
  assert.equal(makeRefId("PO", new Date("2026-03-05T04:07:09Z")), "RC-PO-050326-093709");
});

test("phone numbers are normalised to 10 digits", () => {
  for (const p of ["9822014375", "+91 98220 14375", "919822014375", "09822014375"])
    assert.equal(normalizePhone(p), "9822014375");
  for (const p of ["", "98220", "98220143755", "98220abcde"]) assert.equal(normalizePhone(p), null);
});

test("create-doc returns the right tag for every type", async () => {
  for (const [docType, { tag }] of Object.entries(DOC_TYPES)) {
    const res = await createDoc(post(JSON.stringify({ ...valid, docType, amount: "18450.50" })));
    const data = await res.json();
    assert.equal(res.status, 200);
    assert.equal(data.success, true);
    assert.equal(data.tag, tag);
    assert.match(data.refId, new RegExp(`^RC-${tag}-\\d{6}-\\d{6}$`));
    assert.ok(data.whatsappUrl.startsWith("https://wa.me/917058047512?text="));
    assert.ok(new URL(data.whatsappUrl).searchParams.get("text").includes("₹18,450.50"));
  }
});

test("create-doc rejects bad requests with JSON", async () => {
  assert.equal((await createDoc(new Request(URL_BASE))).status, 405);
  for (const body of ["{", "null", "{}", JSON.stringify({ ...valid, customerPhone: "123" }),
    JSON.stringify({ ...valid, amount: "-1" }), JSON.stringify({ ...valid, docType: "toString" })]) {
    const res = await createDoc(post(body));
    assert.equal(res.status, 400);
    assert.equal((await res.json()).success, false);
  }
});

test("webhook checks method, configuration and signature", async () => {
  delete process.env.RAZORPAY_WEBHOOK_SECRET;
  assert.equal((await webhook(signed({}))).status, 500);
  process.env.RAZORPAY_WEBHOOK_SECRET = SECRET;
  assert.equal((await webhook(new Request(URL_BASE))).status, 405);
  assert.equal((await webhook(post("{}"))).status, 401);
  assert.equal((await webhook(signed({}, "wrong"))).status, 401);
  assert.equal((await (await webhook(signed({ event: "refund.created" }))).json()).ignored, "refund.created");
});

test("webhook builds the invoice and forwards it", async () => {
  process.env.RAZORPAY_WEBHOOK_SECRET = SECRET;
  delete process.env.AUTO_INVOICE_WEBHOOK_URL;
  const payment = { entity: { id: "pay_1", amount: 1845050, currency: "INR", notes: [], created_at: 1772683629 } };

  const captured = await (await webhook(signed({ event: "payment.captured", payload: { payment } }))).json();
  assert.equal(captured.autoInvoice.invoiceId, "RC-INV-050326-093709");
  assert.equal(captured.autoInvoice.amountInr, 18450.5);
  assert.equal(captured.autoInvoice.businessWhatsApp, "917058047512");

  let received;
  let status = 200;
  const server = createServer(async (req, res) => {
    let body = "";
    for await (const chunk of req) body += chunk;
    received = JSON.parse(body);
    res.writeHead(status).end();
  });
  await new Promise((r) => server.listen(0, r));
  process.env.AUTO_INVOICE_WEBHOOK_URL = `http://localhost:${server.address().port}`;
  try {
    const link = { entity: { id: "plink_1", notes: { ref_id: "RC-QTN-050326-080000" } } };
    const paid = { event: "payment_link.paid", payload: { payment, payment_link: link } };
    assert.equal((await webhook(signed(paid))).status, 200);
    assert.equal(received.invoiceId, "RC-QTN-050326-080000");
    status = 500;
    assert.equal((await webhook(signed(paid))).status, 502);
  } finally {
    delete process.env.AUTO_INVOICE_WEBHOOK_URL;
    server.closeAllConnections();
    server.close();
  }
});
