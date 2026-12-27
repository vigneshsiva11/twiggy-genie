import fs from "node:fs";
export const scenarios = fs
  .readFileSync("evaluation/voice-acceptance.txt", "utf8")
  .trim()
  .split(/\r?\n/)
  .map((line) => {
    const [id, q, price, eta, tags, text] = line.split("|");
    return {
      id,
      text,
      terms: q.split(","),
      cap: Number(price) || null,
      maxEta: Number(eta),
      flags: tags.split(","),
    };
  });
// Independent distance, ETA and tariff calculation for the evaluation address.
// No application pricing or search function participates in the expected result.
export async function oracle(pool, cases = scenarios) {
  const { rows } = await pool.query(
    "select d.*,r.lat,r.lng from dishes d join restaurants r on r.id=d.restaurant_id where r.city='Bengaluru' and r.is_open and d.veg_type='veg'",
  );
  if (rows.length < 100) throw Error("Private test catalog required");
  return cases.map((c) => {
    const expected = new Map();
    for (const d of rows) {
      const rad = Math.PI / 180,
        a = d.lat * rad,
        b = 12.9716 * rad;
      const meters =
        12742000 *
        Math.asin(
          Math.sqrt(
            Math.sin((a - b) / 2) ** 2 +
              Math.cos(a) *
                Math.cos(b) *
                Math.sin(((d.lng - 77.5946) * rad) / 2) ** 2,
          ),
        );
      const eta = d.prep_minutes + Math.ceil(meters / 400);
      const fee = Math.min(
        50,
        5 * Math.ceil(Math.max(0, Math.round(meters) - 10000) / 1000),
      );
      if (
        !c.terms.some((q) => d.name.toLowerCase().includes(q)) ||
        eta > c.maxEta ||
        (c.cap && d.price + fee > c.cap) ||
        (c.flags.includes("jain") && !d.jain_friendly) ||
        c.flags.some(
          (x) => ["peanut", "soy"].includes(x) && d.allergens.includes(x),
        )
      )
        continue;
      expected.set(d.id, { eta, fee, total: d.price + fee });
    }
    return { ...c, expected };
  });
}
