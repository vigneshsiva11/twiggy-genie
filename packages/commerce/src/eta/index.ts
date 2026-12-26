import { latitude, longitude } from "../../../contracts/src/index.js";
export function distanceKm(
  r: { lat: number; lng: number },
  a: { latitude: number; longitude: number },
) {
  const rad = Math.PI / 180,
    x = latitude.parse(r.lat) * rad,
    y = latitude.parse(a.latitude) * rad;
  const h =
    Math.sin((x - y) / 2) ** 2 +
    Math.cos(x) *
      Math.cos(y) *
      Math.sin(
        ((longitude.parse(r.lng) - longitude.parse(a.longitude)) * rad) / 2,
      ) **
        2;
  return 2 * 6371 * Math.asin(Math.sqrt(Math.min(1, h)));
}
export function eta(
  r: { lat: number; lng: number },
  a: { latitude: number; longitude: number },
  prep: number,
) {
  return prep + Math.ceil((distanceKm(r, a) * 60) / 24);
}
