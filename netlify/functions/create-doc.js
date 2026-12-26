import { buildDocument, validateInput } from "../../public/doc-core.js";

export default async (req) => {
  if (req.method !== "POST") {
    return Response.json(
      { success: false, error: "Method not allowed. Use POST." },
      { status: 405, headers: { Allow: "POST" } },
    );
  }

  let body;
  try {
    body = await req.json();
  } catch {
    return Response.json({ success: false, error: "Request body must be valid JSON." }, { status: 400 });
  }

  const { errors, value } = validateInput(body);
  if (errors) {
    return Response.json(
      { success: false, error: Object.values(errors).join(" "), fields: errors },
      { status: 400 },
    );
  }

  return Response.json(buildDocument(value));
};
