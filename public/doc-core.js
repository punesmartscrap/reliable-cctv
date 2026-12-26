// Shared by the browser (offline fallback) and the Netlify Functions, so IDs,
// validation and WhatsApp text are identical wherever they are produced.

export const BUSINESS_WHATSAPP = "917058047512";
export const BOOKING_PAY_URL =
  "https://pages.razorpay.com/stores/st_Omnw8hoiFFL7T7/product/li_THxRLuxFw0j9o1";

export const DOC_TYPES = {
  TICKET: { tag: "TKT", label: "Ticket" },
  PROFORMA: { tag: "PFI", label: "Proforma Invoice" },
  PO: { tag: "PO", label: "Purchase Order" },
  INVOICE: { tag: "INV", label: "Tax Invoice" },
  QUOTATION: { tag: "QTN", label: "Quotation" },
  DC: { tag: "DC", label: "Delivery Challan" },
};

const LIMITS = {
  customerName: 120,
  serviceRequired: 120,
  serviceType: 100,
  timeSlot: 40,
  location: 250,
  areaCode: 30,
  details: 1500,
};

function formatDateSlot(isoDate) {
  if (!isoDate) return "";
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(isoDate).trim());
  return match ? `${match[3]}/${match[2]}/${match[1]}` : String(isoDate).trim();
}

/** RC-TKT-DDMMYYYY-HHMMSS for tickets; RC-<TAG>-DDMMYY-HHMMSS for others in Asia/Kolkata. */
export function makeRefId(tag, date = new Date()) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Kolkata",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23", // keeps midnight as 00, never 24
    })
      .formatToParts(date)
      .map((p) => [p.type, p.value]),
  );
  const datePart =
    tag === "TKT"
      ? `${parts.day}${parts.month}${parts.year}`
      : `${parts.day}${parts.month}${parts.year.slice(-2)}`;
  return `RC-${tag}-${datePart}-${parts.hour}${parts.minute}${parts.second}`;
}

/** Returns 10 digits, dropping spaces, dashes and a +91 / 0 prefix; null if invalid. */
export function normalizePhone(value) {
  const digits = String(value ?? "")
    .replace(/[\s().-]/g, "")
    .replace(/^(?:\+91|91(?=\d{10}$)|0(?=\d{10}$))/, "");
  return /^[1-9]\d{9}$/.test(digits) ? digits : null;
}

export function formatInr(amount) {
  return `₹${amount.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

/** Returns { errors } keyed by field name, or { value } with cleaned input. */
export function validateInput(input) {
  const body = input && typeof input === "object" ? input : {};
  const errors = {};

  const docType = String(body.docType || "TICKET").toUpperCase();
  if (!Object.hasOwn(DOC_TYPES, docType)) errors.docType = "Choose a valid document type.";

  const customerName = String(body.customerName ?? "").trim();
  if (!customerName) errors.customerName = "Enter the customer or party name.";
  else if (customerName.length > LIMITS.customerName)
    errors.customerName = `Keep the name under ${LIMITS.customerName} characters.`;

  const customerPhone = normalizePhone(body.customerPhone);
  if (!customerPhone) errors.customerPhone = "Enter a 10-digit phone number.";

  const rawAmount = String(body.amount ?? "").trim();
  const amount = rawAmount === "" ? null : Math.round(Number(rawAmount) * 100) / 100;
  if (amount !== null && (!Number.isFinite(amount) || amount < 0 || amount > 1e10))
    errors.amount = "Enter a valid amount in rupees, or leave it blank.";

 const serviceRequired =
    String(body.serviceRequired ?? "").trim().slice(0, LIMITS.serviceRequired) ||
    "Inspection & Slot Confirmation";
  const serviceType =
    String(body.serviceType ?? "").trim().slice(0, LIMITS.serviceType) ||
    "Slot Booking And Site Survey";
  const dateSlot = String(body.dateSlot ?? "").trim();
  const timeSlot = String(body.timeSlot ?? "").trim().slice(0, LIMITS.timeSlot);
  const location = String(body.location ?? "").trim().slice(0, LIMITS.location);
  const areaCode = String(body.areaCode ?? "").trim().slice(0, LIMITS.areaCode);
  const visitAck = body.visitAck === "No" ? "No" : "Yes";
  const paymentMethod = String(body.paymentMethod ?? "Razorpay Link / UPI").trim().slice(0, 60);
  const existingCustomer = body.existingCustomer === "Yes" ? "Yes" : "No";
  const sourceChannel = String(body.sourceChannel ?? "WhatsApp").trim().slice(0, 40);

  const details = String(body.details ?? "").trim();
  if (details.length > LIMITS.details)
    errors.details = `Keep the details under ${LIMITS.details} characters.`;

  if (Object.keys(errors).length) return { errors };
  return {
    value: {
      docType,
      customerName,
      customerPhone,
      amount,
      serviceRequired,
      serviceType,
      dateSlot,
      timeSlot,
      location,
      areaCode,
      visitAck,
      paymentMethod,
      existingCustomer,
      sourceChannel,
      details,
    },
  };
}

export function buildWhatsAppMessage(doc, refId) {
  if (doc.docType === "TICKET") {
    return [
      `👋 Hello, ${doc.customerName}`,
      `📢 SERVICE BOOKING RECEIVED`,
      `Thank you for choosing RELIABLE CCTV & NETWORKS.`,
      `✅ Your service booking request has been received successfully.`,
      `━━━━━━━━━━━━━━━━━━`,
      `📋 BOOKING INFORMATION`,
      `━━━━━━━━━━━━━━━━━━`,
      `🎫 Booking ID : ${refId}`,
      `🔧 Service : ${doc.serviceRequired || "Inspection & Slot Confirmation"}`,
      `🛠️ Service Type : 🗓️ ${doc.serviceType || "Slot Booking And Site Survey"}`,
      `📅 Date Slot : ${formatDateSlot(doc.dateSlot) || "TBD"}`,
      `⏰ Time Slot : ${doc.timeSlot || "TBD"}`,
      `📍 Service Location : ${doc.location || "TBD"}`,
      doc.areaCode ? `🏷️ Area Code : ${doc.areaCode}` : null,
      `💳 Payment Pref : ${doc.paymentMethod || "Razorpay Link / UPI"} (₹413 Ack: ${doc.visitAck || "Yes"})`,
      `🔁 Existing Customer : ${doc.existingCustomer || "No"} · Via: ${doc.sourceChannel || "WhatsApp"}`,
      doc.details ? `📝 Problem : ${doc.details}` : null,
      `💳 Book Service :${BOOKING_PAY_URL}`,
      `━━━━━━━━━━━━━━━━━━`,
      `📌 CURRENT STATUS: PENDING`,
      `━━━━━━━━━━━━━━━━━━`,
      `📞 Our team will contact you shortly after Payment confirmation.`,
      `— 🛡️ Reliable CCTV & Networks 🛜`,
      `🔐Your Security, Our Responsibility.`,
    ]
      .filter(Boolean)
      .join("\n");
  }

  return [
    `*Reliable CCTV & Networks*`,
    `Ref ID: ${refId}`,
    `Type: ${doc.docTypeLabel}`,
    `Customer: ${doc.customerName}`,
    `Phone: ${doc.customerPhone}`,
    doc.amount ? `Amount: ${formatInr(doc.amount)}` : null,
    doc.location ? `Location: ${doc.location}` : null,
    doc.details ? `Details: ${doc.details}` : null,
  ]
    .filter(Boolean)
    .join("\n");
}

/** Builds the full create-doc response from validated input. */
export function buildDocument(value, date = new Date()) {
  const { tag, label } = DOC_TYPES[value.docType];
  const refId = makeRefId(tag, date);
  const document = {
    refId,
    tag,
    docTypeLabel: label,
    ...value,
    createdAt: date.toISOString(),
  };
  const text = buildWhatsAppMessage(document, refId);

  return {
    success: true,
    refId,
    tag,
    whatsappUrl: `https://wa.me/${BUSINESS_WHATSAPP}?text=${encodeURIComponent(text)}`,
    document,
  };
}
