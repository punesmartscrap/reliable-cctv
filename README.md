# Reliable CCTV & Networks: documents and tickets

Generates `RC-<TAG>-DDMMYY-HHMMSS` reference IDs (India time) and prepares a WhatsApp message to +91 70580 47512.

| Document | Tag |
| --- | --- |
| Ticket | TKT |
| Proforma Invoice | PFI |
| Purchase Order | PO |
| Tax Invoice | INV |
| Quotation | QTN |
| Delivery Challan | DC |

## Environment variables

Set these in Netlify under Project configuration > Environment variables, then redeploy.

| Name | Required | Purpose |
| --- | --- | --- |
| `RAZORPAY_WEBHOOK_SECRET` | Yes, for payments | The secret you enter when creating the webhook in Razorpay |
| `AUTO_INVOICE_WEBHOOK_URL` | No | Receives each auto-invoice as a JSON POST |

## Razorpay setup

In Razorpay, add a webhook to `https://reliable-cctv.netlify.app/.netlify/functions/razorpay-webhook`
with the events `payment.captured` and `payment_link.paid`. Put your document ID in the payment's
`notes.ref_id` to link the two; otherwise an `RC-INV-...` ID is created from the payment time.

Razorpay sends both events for one payment link and may retry, so the receiver at
`AUTO_INVOICE_WEBHOOK_URL` should ignore a `paymentId` it has already processed.

## Files

- `public/index.html`: the app
- `public/doc-core.js`: ID, validation and message rules, shared by the app and the functions
- `netlify/functions/`: `create-doc.js` and `razorpay-webhook.js`

Keep this folder structure. Uploading the files individually by drag and drop flattens it and the
functions stop existing, which is what causes HTML 404 responses.

Run the tests with `npm test`.
