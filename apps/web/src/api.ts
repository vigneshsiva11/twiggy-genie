const origin = import.meta.env.VITE_API_ORIGIN || "";
if (
  origin &&
  (new URL(origin).origin !== origin || !origin.startsWith("https://"))
)
  throw Error("VITE_API_ORIGIN must be a bare HTTPS origin");
export type Dish = {
  restaurant_name?: string;
  id: string;
  name: string;
  price: number;
  delivery_fee_rupees?: number | null;
  quoted_quantity?: number;
  delivered_total_rupees?: number | null;
  restaurant_id: string;
  city?: string;
  eta_minutes?: number;
};
export type Restaurant = {
  id: string;
  name: string;
  city: string;
  cuisine: string;
  eta_minutes: number;
  dishes: Dish[];
};
export type Cart = {
  version: number;
  total_rupees: number;
  subtotal_rupees: number;
  delivery_fee_rupees: number | null;
  payable_rupees: number | null;
  restaurant_name?: string;
  eta_minutes?: number;
  quote_status: string;
  hard_budget_rupees?: number | null;
  items: (Dish & { quantity: number })[];
  warnings: { message: string }[];
  violations: { message: string }[];
};
export type Profile = {
  diet: string;
  allergens: string[];
  default_budget_rupees: number;
};
export type Address = {
  id: string;
  label: string;
  address_line: string;
  city: string;
  latitude: number;
  longitude: number;
  is_default: boolean;
};
export type Pending = {
  confirmationId: string;
  instruction: string;
  cartVersion?: number;
  addressId?: string;
  total: number;
  expiresAt: string;
  step: number;
};
export type Conversation = {
  state: {
    pending?: Pending;
    orderId?: string;
    budget?: number;
    requestBudget?: number;
    awaitingAdd?: number;
    candidates?: { id: string }[];
  };
  busy: boolean;
};
export type Turn = {
  messageId: string;
  text: string;
  source: "typed" | "voice";
  confirmationId?: string;
  voiceChallenge?: string;
};
export type Packet = {
  type: string;
  text?: string;
  data?: {
    name?: string;
    code?: string;
    confirmationId?: string;
    voiceChallenge?: string;
    expiresAt?: string;
    step?: number;
    total?: number;
    preview?: {
      items?: { quantity: number; dish_name_snapshot: string }[];
      delivery?: { address_line: string; city: string };
      subtotal_rupees: number;
      delivery_fee_rupees: number;
      total_rupees: number;
    };
    choices?: Dish[];
    orderId?: string;
    status?: string;
    messageId?: string;
  };
};
export const aiUnavailable =
  "AI interpretation is unavailable. Try “Show dosa”, “View cart” or browse restaurants.";
export function friendly(e: Packet) {
  const code = e.data?.code ?? "";
  return /^(MODEL_|INVALID_MODEL_OUTPUT)/.test(code)
    ? aiUnavailable
    : (e.text ?? "Please refresh and check your cart.");
}
export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
export async function request(
  path: string,
  token: string,
  method = "GET",
  data?: unknown,
  signal?: AbortSignal,
) {
  const r = await fetch(origin + "/api/" + path, {
    method,
    redirect: "error",
    headers: {
      ...(token ? { Authorization: "Bearer " + token } : {}),
      ...(data ? { "Content-Type": "application/json" } : {}),
    },
    body: data ? JSON.stringify(data) : undefined,
    signal,
  });
  if (!r.ok) {
    const problem = await r.json().catch(() => null);
    throw new HttpError(
      r.status,
      problem?.error?.message ?? "Request failed. Please try again.",
    );
  }
  return r;
}
export async function api<T>(...args: Parameters<typeof request>): Promise<T> {
  return (await request(...args)).json();
}

// Only a terminal event establishes the outcome. A partial stream requires replay with the original UUID.
export async function stream(
  body: ReadableStream<Uint8Array>,
  id: string,
  progress: (name: string, completed: boolean) => void,
) {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "",
    started = false;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done)
        throw Error("Connection interrupted. Check this message again.");
      buffer += decoder.decode(value, { stream: true });
      let end;
      while ((end = /\r?\n\r?\n/.exec(buffer))) {
        const block = buffer.slice(0, end.index);
        buffer = buffer.slice(end.index + end[0].length);
        const raw = block
          .split(/\r?\n/)
          .filter((l) => l.startsWith("data:"))
          .map((l) => l.slice(5).trimStart())
          .join("\n");
        if (!raw) continue;
        const event: Packet = JSON.parse(raw);
        if (event.type === "message_started") {
          if (event.data?.messageId !== id) throw Error("Message mismatch");
          started = true;
          continue;
        }
        if (!started) throw Error("Missing stream start");
        if (
          (event.type === "tool_started" || event.type === "tool_completed") &&
          event.data?.name
        )
          progress(event.data.name, event.type === "tool_completed");
        if (
          [
            "error",
            "message_completed",
            "confirmation_required",
            "clarification_required",
          ].includes(event.type)
        )
          return event;
      }
    }
  } finally {
    await reader.cancel().catch(() => {});
  }
}
