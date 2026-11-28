import crypto from "node:crypto";

export const config = {
  api: {
    bodyParser: false,
  },
};

async function readRawBody(req: any): Promise<string> {
  const chunks: Buffer[] = [];
  let size = 0;

  for await (const chunk of req) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    size += buffer.length;
    if (size > 1024 * 1024) {
      throw new Error("Webhook payload is too large.");
    }
    chunks.push(buffer);
  }

  return Buffer.concat(chunks).toString("utf8");
}

function verifyCredablyWebhook(
  rawBody: string,
  header: string | string[] | undefined,
  secret: string,
): boolean {
  if (!header || Array.isArray(header)) return false;

  const values: Record<string, string> = {};
  for (const part of header.split(",")) {
    const separator = part.indexOf("=");
    if (separator < 1) continue;
    const key = part.slice(0, separator).trim();
    const value = part.slice(separator + 1).trim();
    values[key] = value;
  }

  const timestamp = Number(values.t);
  const signature = values.v1;

  if (!Number.isFinite(timestamp) || !signature || !/^[a-f0-9]{64}$/i.test(signature)) {
    return false;
  }

  const ageSeconds = Date.now() / 1000 - timestamp;
  // Reject both stale and future-dated signatures to limit replay attacks.
  if (ageSeconds < 0 || ageSeconds >= 300) return false;

  const expected = crypto
    .createHmac("sha256", secret)
    .update(`${values.t}.${rawBody}`, "utf8")
    .digest();

  const received = Buffer.from(signature, "hex");
  return received.length === expected.length && crypto.timingSafeEqual(expected, received);
}

export default async function handler(req: any, res: any) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed" });
  }

  const secret = process.env.CREDABLY_WEBHOOK_SECRET;
  if (!secret) {
    console.error("Credably webhook secret is not configured.");
    return res.status(500).json({ error: "Webhook is not configured" });
  }

  try {
    const rawBody = await readRawBody(req);
    const signature = req.headers["credably-signature"];

    if (!verifyCredablyWebhook(rawBody, signature, secret)) {
      return res.status(401).json({ error: "Invalid webhook signature" });
    }

    // Signature is valid. We deliberately do not change order/payment status
    // until Credably's actual event payload and event names are documented.
    let event: any;
    try {
      event = JSON.parse(rawBody);
    } catch {
      return res.status(400).json({ error: "Invalid JSON payload" });
    }

    console.info("Verified Credably webhook received.", {
      event: typeof event?.event === "string" ? event.event : "untyped",
    });

    return res.status(200).json({ received: true });
  } catch (error: any) {
    if (error?.message === "Webhook payload is too large.") {
      return res.status(413).json({ error: error.message });
    }
    console.error("Credably webhook receiver error:", error?.message || error);
    return res.status(500).json({ error: "Webhook receiver failed" });
  }
}
