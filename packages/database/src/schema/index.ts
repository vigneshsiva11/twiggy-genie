import {
  pgTable,
  pgEnum,
  uuid,
  text,
  integer,
  doublePrecision,
  boolean,
  timestamp,
  jsonb,
  check,
  uniqueIndex,
  index,
  unique,
  foreignKey,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
const id = () => uuid().primaryKey().defaultRandom(),
  time = () => timestamp({ withTimezone: true }),
  dates = () => ({
    created_at: time().notNull().defaultNow(),
    updated_at: time().notNull().defaultNow(),
  }),
  str = () => text().notNull(),
  num = () => integer().notNull(),
  coord = () => doublePrecision().notNull();
export const diet = pgEnum("diet", ["veg", "jain", "eggetarian", "nonveg"]),
  allergy = pgEnum("allergen", [
    "peanut",
    "tree_nut",
    "dairy",
    "gluten",
    "soy",
    "egg",
    "shellfish",
  ]),
  kind = pgEnum("account_type", ["registered", "evaluation"]),
  food = pgEnum("veg_type", ["veg", "egg", "nonveg"]),
  state = pgEnum("cart_status", ["active", "converted"]),
  status = pgEnum("order_status", [
    "PLACED",
    "ACCEPTED",
    "PREPARING",
    "OUT_FOR_DELIVERY",
    "DELIVERED",
    "CANCELLED",
  ]);
export const users = pgTable(
  "users",
  {
    id: id(),
    email: text().unique(),
    password_hash: text(),
    account_type: kind().notNull(),
    ...dates(),
  },
  () => [
    check(
      "credentials",
      sql`(account_type='evaluation' and email is null and password_hash is null) or (account_type='registered' and email is not null and email like '%_@_%._%' and password_hash is not null and password_hash like '$argon2id$%')`,
    ),
  ],
);
const owner = () =>
    uuid()
      .notNull()
      .references(() => users.id),
  allergens = () => allergy().array().notNull().default([]);
export const profiles = pgTable(
  "user_profiles",
  {
    user_id: owner().primaryKey(),
    diet: diet().notNull(),
    allergens: allergens(),
    default_budget_rupees: num(),
    ...dates(),
  },
  () => [check("positive_budget", sql`default_budget_rupees>0`)],
);
export const addresses = pgTable(
  "addresses",
  {
    id: id(),
    user_id: owner(),
    label: str(),
    address_line: str(),
    city: str(),
    latitude: coord(),
    longitude: coord(),
    is_default: boolean().notNull(),
    synthetic: boolean().notNull().default(false),
    ...dates(),
  },
  (t) => [
    unique().on(t.user_id, t.id),
    uniqueIndex("one_default")
      .on(t.user_id)
      .where(sql`is_default`),
    check(
      "coords",
      sql`latitude between -90 and 90 and longitude between -180 and 180`,
    ),
  ],
);
export const restaurants = pgTable(
  "restaurants",
  {
    id: text().primaryKey(),
    name: str(),
    city: str(),
    cuisine: str(),
    description: str(),
    lat: coord(),
    lng: coord(),
    rating: coord(),
    open_hours: str(),
    is_open: boolean().notNull(),
    price_band: num(),
  },
  (t) => [
    index("city_cuisine").on(t.city, t.cuisine),
    check(
      "restaurant_bounds",
      sql`lat between -90 and 90 and lng between -180 and 180 and rating between 0 and 5 and price_band between 1 and 4`,
    ),
  ],
);
const restaurant = () => text().references(() => restaurants.id);
export const dishes = pgTable(
  "dishes",
  {
    id: text().primaryKey(),
    restaurant_id: restaurant().notNull(),
    name: str(),
    veg_type: food().notNull(),
    jain_friendly: boolean().notNull(),
    spice_level: num(),
    allergens: allergens(),
    price: num(),
    prep_minutes: num(),
    rating: coord(),
  },
  (t) => [
    index("menu").on(t.restaurant_id),
    check(
      "dish_bounds",
      sql`price>0 and prep_minutes>=0 and spice_level between 0 and 5 and rating between 0 and 5`,
    ),
  ],
);
export const carts = pgTable(
  "carts",
  {
    id: id(),
    user_id: owner(),
    restaurant_id: restaurant(),
    version: num().default(0),
    status: state().notNull().default("active"),
    ...dates(),
  },
  (t) => [
    unique().on(t.user_id, t.id),
    uniqueIndex("one_active")
      .on(t.user_id)
      .where(sql`status='active'`),
    check("version_positive", sql`version>=0`),
  ],
);
const dish = () => str().references(() => dishes.id);
export const items = pgTable(
  "cart_items",
  {
    id: id(),
    cart_id: uuid()
      .notNull()
      .references(() => carts.id),
    dish_id: dish(),
    quantity: num(),
    ...dates(),
  },
  (t) => [
    unique().on(t.cart_id, t.dish_id),
    check("quantity_bounds", sql`quantity between 1 and 99`),
  ],
);
export const orders = pgTable(
  "orders",
  {
    id: id(),
    user_id: owner(),
    restaurant_id: restaurant().notNull(),
    delivery_address_snapshot: jsonb().notNull(),
    subtotal_rupees: num(),
    total_rupees: num(),
    status: status().notNull(),
    ...dates(),
  },
  (t) => [
    index("history").on(t.user_id, t.created_at),
    check("amounts", sql`subtotal_rupees>0 and total_rupees>0`),
  ],
);
const order = () =>
  uuid()
    .notNull()
    .references(() => orders.id);
export const lines = pgTable(
  "order_items",
  {
    id: id(),
    order_id: order(),
    dish_id: dish(),
    dish_name_snapshot: str(),
    unit_price_snapshot: num(),
    quantity: num(),
    line_total_rupees: num(),
  },
  (t) => [
    unique().on(t.order_id, t.dish_id),
    check(
      "line_amount",
      sql`quantity>0 and unit_price_snapshot>0 and line_total_rupees=quantity*unit_price_snapshot`,
    ),
  ],
);
export const events = pgTable(
  "order_events",
  {
    id: id(),
    order_id: order(),
    previous_status: status(),
    new_status: status().notNull(),
    occurred_at: time().notNull().defaultNow(),
  },
  (t) => [index("timeline").on(t.order_id, t.occurred_at)],
);
export const confirmations = pgTable(
  "order_confirmations",
  {
    id: id(),
    user_id: owner(),
    cart_id: uuid().notNull(),
    cart_version: num(),
    cart_fingerprint: str(),
    total_rupees: num(),
    delivery_address_id: uuid().notNull(),
    approval_level: str(),
    session_id: uuid().notNull(),
    request_budget_rupees: integer(),
    approvals_received: num().default(0),
    expires_at: time().notNull(),
    consumed_at: time(),
    created_at: time().notNull().defaultNow(),
  },
  (t) => [
    foreignKey({
      columns: [t.user_id, t.cart_id],
      foreignColumns: [carts.user_id, carts.id],
    }),
    foreignKey({
      columns: [t.user_id, t.delivery_address_id],
      foreignColumns: [addresses.user_id, addresses.id],
    }).onDelete("cascade"),
    check(
      "valid_confirmation",
      sql`total_rupees>0 and cart_version>=0 and expires_at>created_at and approvals_received between 0 and 3 and (request_budget_rupees is null or request_budget_rupees >= total_rupees)`,
    ),
  ],
);
export const sessions = pgTable(
  "session_restrictions",
  {
    id: id(),
    user_id: owner(),
    session_id: uuid().notNull(),
    additional_allergens: allergens(),
    diet_restriction: diet(),
    hard_budget_rupees: integer(),
    require_fee_quote: boolean().notNull().default(false),
    ...dates(),
  },
  (t) => [
    unique().on(t.user_id, t.session_id),
    check("hard_limit", sql`hard_budget_rupees>0`),
  ],
);
export const retries = pgTable(
  "idempotency_records",
  {
    id: id(),
    user_id: owner(),
    operation: str(),
    key: str(),
    request_fingerprint: str(),
    response_reference: str(),
    ...dates(),
  },
  (t) => [unique().on(t.user_id, t.operation, t.key)],
);

export const conversations = pgTable(
  "genie_conversations",
  {
    id: id(),
    user_id: owner(),
    session_id: uuid().notNull(),
    state: jsonb().notNull(),
    active_message: uuid(),
    ...dates(),
  },
  (t) => [index("conversation_owner").on(t.user_id, t.session_id)],
);
export const messages = pgTable(
  "genie_messages",
  {
    id: id(),
    conversation_id: uuid()
      .notNull()
      .references(() => conversations.id),
    message_id: uuid().notNull(),
    fingerprint: str(),
    events: jsonb(),
    duration_ms: integer(),
    tokens: num().default(0),
    tool_count: num().default(0),
    created_at: time().notNull().defaultNow(),
  },
  (t) => [unique().on(t.conversation_id, t.message_id)],
);
