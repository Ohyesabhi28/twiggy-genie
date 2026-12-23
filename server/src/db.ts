import { DatabaseSync } from "node:sqlite";
import { readFileSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
export const DATA_DIR = resolve(here, "../data");

const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT UNIQUE,
  name TEXT NOT NULL,
  password_hash TEXT,
  address TEXT NOT NULL,
  city TEXT NOT NULL,
  lat REAL NOT NULL,
  lng REAL NOT NULL,
  diet TEXT NOT NULL CHECK (diet IN ('veg','jain','eggetarian','nonveg')),
  allergens TEXT NOT NULL DEFAULT '[]',
  budget INTEGER NOT NULL DEFAULT 500,
  is_eval INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS tokens (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS restaurants (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, city TEXT NOT NULL, cuisine TEXT NOT NULL,
  description TEXT NOT NULL, lat REAL NOT NULL, lng REAL NOT NULL, rating REAL NOT NULL,
  open_hours TEXT NOT NULL, is_open INTEGER NOT NULL, price_band INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_rest_city ON restaurants(city);
CREATE TABLE IF NOT EXISTS dishes (
  id TEXT PRIMARY KEY, restaurant_id TEXT NOT NULL REFERENCES restaurants(id),
  name TEXT NOT NULL, veg_type TEXT NOT NULL, jain_friendly INTEGER NOT NULL,
  spice_level INTEGER NOT NULL, allergens TEXT NOT NULL, price INTEGER NOT NULL,
  prep_minutes INTEGER NOT NULL, rating REAL NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_dish_rest ON dishes(restaurant_id);
CREATE TABLE IF NOT EXISTS carts (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  restaurant_id TEXT REFERENCES restaurants(id),
  updated_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS cart_items (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  dish_id TEXT NOT NULL REFERENCES dishes(id),
  quantity INTEGER NOT NULL,
  PRIMARY KEY (user_id, dish_id)
);
CREATE TABLE IF NOT EXISTS confirmations (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  cart_hash TEXT NOT NULL,
  total INTEGER NOT NULL,
  requires_ack INTEGER NOT NULL DEFAULT 0,
  expires_at INTEGER NOT NULL,
  used_at INTEGER,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_pending_confirmations ON confirmations(user_id) WHERE used_at IS NULL;
-- Invalidate inside the writer's transaction. Restoring the original items must
-- not restore the authority to place an order after a clear or edit.
CREATE TRIGGER IF NOT EXISTS preview_cart_insert AFTER INSERT ON cart_items BEGIN
  UPDATE confirmations SET cart_hash='stale' WHERE user_id=NEW.user_id AND used_at IS NULL;
END;
CREATE TRIGGER IF NOT EXISTS preview_cart_update AFTER UPDATE OF quantity ON cart_items
WHEN OLD.quantity <> NEW.quantity BEGIN
  UPDATE confirmations SET cart_hash='stale' WHERE user_id=NEW.user_id AND used_at IS NULL;
END;
CREATE TRIGGER IF NOT EXISTS preview_cart_delete AFTER DELETE ON cart_items BEGIN
  UPDATE confirmations SET cart_hash='stale' WHERE user_id=OLD.user_id AND used_at IS NULL;
END;
CREATE TRIGGER IF NOT EXISTS preview_profile_update AFTER UPDATE ON users
WHEN OLD.address IS NOT NEW.address OR OLD.city IS NOT NEW.city OR OLD.budget IS NOT NEW.budget
  OR OLD.lat IS NOT NEW.lat OR OLD.lng IS NOT NEW.lng OR OLD.diet IS NOT NEW.diet OR OLD.allergens IS NOT NEW.allergens
BEGIN
  UPDATE confirmations SET cart_hash='stale' WHERE user_id=NEW.id AND used_at IS NULL;
END;
CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  restaurant_id TEXT NOT NULL REFERENCES restaurants(id),
  status TEXT NOT NULL,
  subtotal INTEGER NOT NULL,
  delivery_fee INTEGER NOT NULL,
  total INTEGER NOT NULL,
  eta_minutes INTEGER NOT NULL,
  prep_minutes INTEGER NOT NULL,
  address TEXT NOT NULL,
  placed_at INTEGER NOT NULL,
  cancelled_reason TEXT
);
CREATE INDEX IF NOT EXISTS idx_orders_user ON orders(user_id, placed_at DESC);
CREATE TABLE IF NOT EXISTS order_items (
  order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  dish_id TEXT NOT NULL, name TEXT NOT NULL, quantity INTEGER NOT NULL,
  unit_price INTEGER NOT NULL, veg_type TEXT NOT NULL, allergens TEXT NOT NULL,
  PRIMARY KEY (order_id, dish_id)
);
CREATE TABLE IF NOT EXISTS order_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  status TEXT NOT NULL,
  at INTEGER NOT NULL
);
`;

export type DB = DatabaseSync;

export function openDb(path = process.env.DB_PATH ?? resolve(DATA_DIR, "twiggy.db")): DB {
  if (path !== ":memory:") mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  db.exec("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;");
  db.exec(SCHEMA);
  seed(db);
  return db;
}

function seed(db: DB) {
  const n = (db.prepare("SELECT COUNT(*) AS n FROM restaurants").get() as { n: number }).n;
  if (n > 0) return;
  const restaurants = JSON.parse(readFileSync(resolve(DATA_DIR, "restaurants.json"), "utf8"));
  const dishes = JSON.parse(readFileSync(resolve(DATA_DIR, "dishes.json"), "utf8"));
  const insR = db.prepare(
    "INSERT INTO restaurants VALUES (?,?,?,?,?,?,?,?,?,?,?)",
  );
  const insD = db.prepare("INSERT INTO dishes VALUES (?,?,?,?,?,?,?,?,?,?)");
  db.exec("BEGIN");
  try {
    for (const r of restaurants) {
      insR.run(r.id, r.name, r.city, r.cuisine, r.description, r.lat, r.lng, r.rating, r.open_hours, r.is_open ? 1 : 0, r.price_band);
    }
    for (const d of dishes) {
      insD.run(d.id, d.restaurant_id, d.name, d.veg_type, d.jain_friendly ? 1 : 0, d.spice_level, JSON.stringify(d.allergens), d.price, d.prep_minutes, d.rating);
    }
    db.exec("COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}

/** Run fn inside an IMMEDIATE transaction (serialises writers, so place_order cannot double-spend a confirmation). */
export function tx<T>(db: DB, fn: () => T): T {
  db.exec("BEGIN IMMEDIATE");
  try {
    const out = fn();
    db.exec("COMMIT");
    return out;
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}
