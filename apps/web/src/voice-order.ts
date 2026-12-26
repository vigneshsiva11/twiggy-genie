import type { Packet, Pending } from "./api";
export { voiceDecision } from "../../../packages/contracts/src/voice";
export type Binding = {
  confirmationId: string;
  voiceChallenge: string;
  expiresAt: string;
  total: number;
};
export function orderReadout(data: Packet["data"]) {
  const p = data?.preview;
  if (
    !data?.confirmationId ||
    !data.voiceChallenge ||
    data.step !== 0 ||
    !data.expiresAt ||
    !p?.delivery?.address_line ||
    !p.delivery.city ||
    !p.items?.length ||
    p.items.some(
      (i) =>
        !i.dish_name_snapshot ||
        !Number.isInteger(i.quantity) ||
        i.quantity < 1,
    ) ||
    !Number.isInteger(p.delivery_fee_rupees) ||
    !Number.isInteger(p.subtotal_rupees) ||
    !Number.isInteger(data.total) ||
    data.total !== p.total_rupees
  )
    return;
  const binding: Binding = {
    confirmationId: data.confirmationId,
    voiceChallenge: data.voiceChallenge,
    expiresAt: data.expiresAt,
    total: p.total_rupees,
  };
  const text = [
    "Simulated order",
    ...p.items.map((i) => i.quantity + " times " + i.dish_name_snapshot),
    "Subtotal " + p.subtotal_rupees + " rupees",
    "Delivery fee " + p.delivery_fee_rupees + " rupees",
    "Final total " + p.total_rupees + " rupees",
    "Deliver to " + p.delivery.address_line + ", " + p.delivery.city,
    "Say confirm to approve this order or no to reject it",
  ].join(". ");
  return { binding, text };
}
export function currentPreview(b: Binding, p?: Pending) {
  return (
    p?.step === 0 &&
    p.confirmationId === b.confirmationId &&
    p.total === b.total &&
    p.expiresAt === b.expiresAt &&
    Date.parse(b.expiresAt) > Date.now()
  );
}
export function simpleVoiceAction(text: string) {
  return /^(?:add (?:the )?(?:first|second|third) one|(?:pehla|doosra|teesra) wala add karo|(?:पहला|पहले|दूसरा|तीसरा) वाला ऐड करो|preview(?: my)? order|order preview dikhao|(?:ऑर्डर |आर्डर )?प्रीव्यू दिखाओ|cart dikhao|कार्ट दिखाओ)[.!।]?$/iu.test(
    text,
  );
}
