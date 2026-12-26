import { deliveryFee } from "../../policy/src/pricing.js";
import { distanceKm, eta } from "./eta/index.js";
type Venue = { city: string; lat: number; lng: number };
type Address = { city: string; latitude: number; longitude: number };
export function deliveryQuote(
  r: Venue,
  address: Address | undefined,
  prep: number,
) {
  if (!address || address.city !== r.city) return null;
  const distance_metres = Math.round(distanceKm(r, address) * 1000);
  return {
    distance_metres,
    delivery_fee_rupees: deliveryFee(distance_metres),
    eta_minutes: eta(r, address, prep),
  };
}
