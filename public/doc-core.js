// ============================================================
// RELIABLE CCTV & NETWORKS
// Updated Shared Document Core
// Compatible with updated website + Netlify Functions
// ============================================================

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

function pad(value) {
  return String(value).padStart(2, "0");
}

function getIndiaDateParts(date = new Date()) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Kolkata",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(date)
      .map((part) => [part.type, part.value])
  );

  return parts;
}

/**
 * Ticket ID matches the updated website:
 * RC-DDMMYYYY-HHMMSS
 *
 * Other document IDs:
 * RC-TAG-DDMMYY-HHMMSS
 */
export function makeRefId(tag = "TKT", date = new Date()) {
  const p = getIndiaDateParts(date);

  const datePart =
    tag === "TKT"
      ? `${p.day}${p.month}${p.year}`
      : `${p.day}${p.month}${p.year.slice(-2)}`;

  const timePart = `${p.hour}${p.minute}${p.second}`;

  return tag === "TKT"
    ? `RC-${datePart}-${timePart}`
    : `RC-${tag}-${datePart}-${timePart}`;
}

/**
 * Normalize Indian mobile numbers.
 * Supports:
 * 9876543210
 * +91 9876543210
 * 919876543210
 * 09876543210
 */
export function normalizePhone(value) {
  let digits = String(value ?? "").replace(/\D/g, "");

  if (digits.length === 14 && digits.startsWith("0091")) {
    digits = digits.slice(4);
  } else if (digits.length === 12 && digits.startsWith("91")) {
    digits = digits.slice(2);
  } else if (digits.length === 11 && digits.startsWith("0")) {
    digits = digits.slice(1);
  }

  return /^[6-9]\d{9}$/.test(digits) ? digits : null;
}

export function formatInr(amount) {
  const value = Number(amount);

  if (!Number.isFinite(value)) return "₹0.00";

  return `₹${value.toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function formatDateSlot(value) {
  if (!value) return "";

  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(
    String(value).trim()
  );

  return match
    ? `${match[3]}/${match[2]}/${match[1]}`
    : String(value).trim();
}

/**
 * Supports both:
 * 1. Updated website booking field names.
 * 2. Older document-core field names.
 */
export function validateInput(input) {
  const body =
    input && typeof input === "object" ? input : {};

  const errors = {};

  const docType = String(
    body.docType || "TICKET"
  ).toUpperCase();

  if (!Object.hasOwn(DOC_TYPES, docType)) {
    errors.docType = "Choose a valid document type.";
  }

  const customerName = String(
    body.customerName ?? body.name ?? ""
  ).trim();

  if (!customerName) {
    errors.customerName = "Enter the customer name.";
  } else if (customerName.length > LIMITS.customerName) {
    errors.customerName =
      `Keep the name under ${LIMITS.customerName} characters.`;
  }

  const customerPhone = normalizePhone(
    body.customerPhone ?? body.mobile ?? body.phone
  );

  if (!customerPhone) {
    errors.customerPhone =
      "Enter a valid 10-digit Indian mobile number starting with 6–9.";
  }

  const property = String(
    body.property ?? body.propertyType ?? ""
  ).trim();

  const serviceRequired = String(
    body.serviceRequired ?? body.service ?? ""
  )
    .trim()
    .slice(0, LIMITS.serviceRequired);

  const serviceType = String(
    body.serviceType ?? ""
  )
    .trim()
    .slice(0, LIMITS.serviceType);

  const dateSlot = String(
    body.dateSlot ?? body.preferred_date ?? ""
  ).trim();

  const timeSlot = String(
    body.timeSlot ?? body.preferred_time ?? ""
  )
    .trim()
    .slice(0, LIMITS.timeSlot);

  const location = String(
    body.location ?? body.address ?? ""
  )
    .trim()
    .slice(0, LIMITS.location);

  const areaCode = String(
    body.areaCode ?? ""
  )
    .trim()
    .slice(0, LIMITS.areaCode);

  const details = String(
    body.details ?? body.notes ?? ""
  ).trim();

  if (details.length > LIMITS.details) {
    errors.details =
      `Keep the details under ${LIMITS.details} characters.`;
  }

  const rawAmount = String(
    body.amount ?? ""
  ).trim();

  const amount =
    rawAmount === ""
      ? null
      : Math.round(Number(rawAmount) * 100) / 100;

  if (
    amount !== null &&
    (!Number.isFinite(amount) ||
      amount < 0 ||
      amount > 1e10)
  ) {
    errors.amount =
      "Enter a valid amount in rupees, or leave it blank.";
  }

  if (Object.keys(errors).length) {
    return { errors };
  }

  return {
    value: {
      docType,
      customerName,
      customerPhone,

      // Updated website fields
      name: customerName,
      mobile: customerPhone,
      property,
      service: serviceRequired,
      preferred_date: dateSlot,
      preferred_time: timeSlot,
      address: location,
      notes: details,

      // Legacy document fields
      amount,
      serviceRequired:
        serviceRequired || "Inspection & Slot Confirmation",
      serviceType:
        serviceType || "Slot Booking And Site Survey",
      dateSlot,
      timeSlot,
      location,
      areaCode,

      visitAck:
        body.visitAck === "No" ? "No" : "Yes",

      paymentMethod: String(
        body.paymentMethod || "Razorpay Link / UPI"
      ).trim().slice(0, 60),

      existingCustomer:
        body.existingCustomer === "Yes" ? "Yes" : "No",

      sourceChannel: String(
        body.sourceChannel || "WhatsApp"
      ).trim().slice(0, 40),

      details,
    },
  };
}

/**
 * Build WhatsApp message.
 */
export function buildWhatsAppMessage(doc, refId) {
  if (doc.docType === "TICKET") {
    return [
      `*RC Site-Visit Request*`,
      `━━━━━━━━━━━━━━━━━━`,
      `🎫 TKT ID : ${refId}`,
      `📌 Status : Pending Team Confirmation`,
      `━━━━━━━━━━━━━━━━━━`,
      `👤 Name : ${doc.customerName || doc.name || ""}`,
      `📱 Mobile : ${doc.customerPhone || doc.mobile || ""}`,
      `🏠 Property : ${doc.property || "Not specified"}`,
      `🔧 Service : ${doc.service || doc.serviceRequired || "Inspection & Slot Confirmation"}`,
      `📅 Preferred Date : ${formatDateSlot(doc.preferred_date || doc.dateSlot) || "Flexible"}`,
      `⏰ Preferred Time : ${doc.preferred_time || doc.timeSlot || "Flexible"}`,
      `📍 Address : ${doc.address || doc.location || ""}`,
      doc.notes || doc.details
        ? `📝 Notes : ${doc.notes || doc.details}`
        : null,
      `━━━━━━━━━━━━━━━━━━`,
      `Thank you for choosing Reliable CCTV & Networks.`,
      `Our team will contact you for confirmation.`,
      `🛡️ YOUR TRUST. OUR PRIDE. YOUR SECURITY.`,
    ]
      .filter(Boolean)
      .join("\n");
  }

  return [
    `*Reliable CCTV & Networks*`,
    `Ref ID: ${refId}`,
    `Type: ${doc.docTypeLabel || doc.docType}`,
    `Customer: ${doc.customerName || ""}`,
    `Phone: ${doc.customerPhone || ""}`,
    doc.amount !== null && doc.amount !== undefined
      ? `Amount: ${formatInr(doc.amount)}`
      : null,
    doc.location ? `Location: ${doc.location}` : null,
    doc.details ? `Details: ${doc.details}` : null,
  ]
    .filter(Boolean)
    .join("\n");
}

/**
 * Create complete document response.
 */
export function buildDocument(value, date = new Date()) {
  const type = DOC_TYPES[value.docType];

  if (!type) {
    throw new Error("Invalid document type.");
  }

  const { tag, label } = type;

  const refId = makeRefId(tag, date);

  const document = {
    refId,
    tag,
    docType: value.docType,
    docTypeLabel: label,
    ...value,
    createdAt: date.toISOString(),
  };

  const message = buildWhatsAppMessage(
    document,
    refId
  );

  return {
    success: true,
    refId,
    tag,
    whatsappUrl:
      `https://wa.me/${BUSINESS_WHATSAPP}?text=${encodeURIComponent(message)}`,
    document,
  };
}