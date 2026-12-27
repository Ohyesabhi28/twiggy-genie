import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import type { DB } from "./db.js";
import { DIETS, type Diet, TwiggyError, newId, normalizeAllergens, now, sha256 } from "./util.js";

const supportedAllergens = new Set(["peanut", "tree_nut", "dairy", "gluten", "soy", "egg", "shellfish"]);

function profileAllergens(value: unknown, previous: string[] = []): string[] {
  if (value === undefined) return previous;
  if (!Array.isArray(value) || value.some(item => typeof item !== "string" || !item.trim())) {
    throw new TwiggyError("BAD_PROFILE", "allergens must be an array of non-empty strings");
  }
  const allergens = normalizeAllergens(value);
  if (allergens.some(item => !supportedAllergens.has(item))) {
    throw new TwiggyError("BAD_PROFILE", "Unsupported allergen. Supported values: " + [...supportedAllergens].join(", "));
  }
  return allergens;
}

export interface User {
  id: string;
  email: string | null;
  name: string;
  address: string;
  city: string;
  lat: number;
  lng: number;
  diet: Diet;
  allergens: string[];
  budget: number;
}

export interface ProfileInput {
  name?: string;
  address?: string;
  city?: string;
  lat?: number;
  lng?: number;
  diet?: string;
  allergens?: string[];
  budget?: number;
}

const TOKEN_TTL_MS = 7 * 24 * 3600 * 1000;

/** Public test account listed in the README. It holds only demo data. */
export const DEMO_LOGIN = { email: "demo@twiggy.test", password: "genie-demo-2026" };

function rowToUser(r: any): User {
  return {
    id: r.id, email: r.email, name: r.name, address: r.address, city: r.city, lat: r.lat, lng: r.lng,
    diet: r.diet, allergens: JSON.parse(r.allergens), budget: r.budget,
  };
}

function hashPassword(pw: string): string {
  const salt = randomBytes(16);
  const h = scryptSync(pw, salt, 64);
  return `scrypt$${salt.toString("hex")}$${h.toString("hex")}`;
}
function verifyPassword(pw: string, stored: string): boolean {
  const [scheme, saltHex, hashHex] = stored.split("$");
  if (scheme !== "scrypt") return false;
  const h = scryptSync(pw, Buffer.from(saltHex, "hex"), 64);
  const expected = Buffer.from(hashHex, "hex");
  return h.length === expected.length && timingSafeEqual(h, expected);
}

export class Auth {
  constructor(private db: DB) {}

  private cityCentroid(city: string): { lat: number; lng: number } {
    const r = this.db
      .prepare("SELECT AVG(lat) AS lat, AVG(lng) AS lng, COUNT(*) AS n FROM restaurants WHERE lower(city) = lower(?)")
      .get(city) as { lat: number; lng: number; n: number };
    if (!r.n) throw new TwiggyError("UNKNOWN_CITY", `We do not deliver in "${city}" yet.`, 400, this.cities().join(", "));
    return { lat: r.lat, lng: r.lng };
  }

  cities(): string[] {
    return (this.db.prepare("SELECT DISTINCT city FROM restaurants ORDER BY city").all() as { city: string }[]).map((x) => x.city);
  }

  private canonicalCity(city: string): string {
    const r = this.db.prepare("SELECT city FROM restaurants WHERE lower(city) = lower(?) LIMIT 1").get(city.trim()) as { city: string } | undefined;
    if (!r) throw new TwiggyError("UNKNOWN_CITY", `We do not deliver in "${city}" yet.`, 400, `Cities: ${this.cities().join(", ")}`);
    return r.city;
  }

  private validateProfile(p: ProfileInput, base?: User) {
    const diet = (p.diet ?? base?.diet ?? "veg").toString().toLowerCase().replace("non-veg", "nonveg").replace("non_veg", "nonveg");
    if (!DIETS.includes(diet as Diet)) throw new TwiggyError("BAD_PROFILE", `diet must be one of ${DIETS.join(", ")}`);
    const city = this.canonicalCity(p.city ?? base?.city ?? "Bengaluru");
    const budget = p.budget ?? base?.budget ?? 500;
    if (!Number.isFinite(budget) || budget < 1 || budget > 100000) throw new TwiggyError("BAD_PROFILE", "budget must be 1..100000");
    const c = this.cityCentroid(city);
    const cityChanged = base && base.city !== city;
    return {
      name: (p.name ?? base?.name ?? "Guest").slice(0, 80),
      address: (p.address ?? (cityChanged ? undefined : base?.address) ?? `Home, ${city}`).slice(0, 200),
      city,
      lat: p.lat ?? (cityChanged ? undefined : base?.lat) ?? c.lat,
      lng: p.lng ?? (cityChanged ? undefined : base?.lng) ?? c.lng,
      diet: diet as Diet,
      allergens: profileAllergens(p.allergens, base?.allergens),
      budget: Math.round(budget),
    };
  }

  private issueToken(userId: string, ttl = TOKEN_TTL_MS): string {
    const token = "tw_" + randomBytes(32).toString("base64url");
    this.db.prepare("INSERT INTO tokens VALUES (?,?,?,?)").run(sha256(token), userId, now() + ttl, now());
    return token;
  }

  signup(input: { email: string; password: string } & ProfileInput): { token: string; user: User } {
    const email = String(input.email ?? "").trim().toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new TwiggyError("BAD_EMAIL", "A valid email is required");
    if (typeof input.password !== "string" || input.password.length < 8) throw new TwiggyError("WEAK_PASSWORD", "Password must be at least 8 characters");
    if (this.db.prepare("SELECT 1 FROM users WHERE email = ?").get(email)) throw new TwiggyError("EMAIL_TAKEN", "Email already registered", 409);
    const p = this.validateProfile(input);
    const id = newId("usr");
    this.db
      .prepare("INSERT INTO users (id,email,name,password_hash,address,city,lat,lng,diet,allergens,budget,is_eval,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,0,?)")
      .run(id, email, p.name, hashPassword(input.password), p.address, p.city, p.lat, p.lng, p.diet, JSON.stringify(p.allergens), p.budget, now());
    return { token: this.issueToken(id), user: this.getUser(id) };
  }

  /** Free hosting wipes the database on restart, so the demo account is recreated at startup. */
  ensureDemoUser(): void {
    if (this.db.prepare("SELECT 1 FROM users WHERE email = ?").get(DEMO_LOGIN.email)) return;
    this.signup({ ...DEMO_LOGIN, name: "Demo user", city: "Bengaluru", diet: "veg", allergens: ["peanut"], budget: 500 });
  }

  login(email: string, password: string): { token: string; user: User } {
    const row = this.db.prepare("SELECT * FROM users WHERE email = ?").get(String(email ?? "").trim().toLowerCase()) as any;
    // Same error + same work whether the user exists or not (no account enumeration).
    const ok = row?.password_hash ? verifyPassword(String(password ?? ""), row.password_hash) : (verifyPassword("x", hashPassword("y")), false);
    if (!ok) throw new TwiggyError("BAD_CREDENTIALS", "Wrong email or password", 401);
    return { token: this.issueToken(row.id), user: rowToUser(row) };
  }

  /** Test hook required by the brief: fresh user with the given profile, bearer-token ready. */
  createEvalUser(profile: ProfileInput): { token: string; user: User } {
    const p = this.validateProfile(profile);
    const id = newId("usr");
    this.db
      .prepare("INSERT INTO users (id,email,name,password_hash,address,city,lat,lng,diet,allergens,budget,is_eval,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,1,?)")
      .run(id, null, p.name === "Guest" ? "Eval user" : p.name, null, p.address, p.city, p.lat, p.lng, p.diet, JSON.stringify(p.allergens), p.budget, now());
    return { token: this.issueToken(id, 24 * 3600 * 1000), user: this.getUser(id) };
  }

  authenticate(token: string | undefined): User {
    if (!token) throw new TwiggyError("UNAUTHENTICATED", "Missing bearer token", 401);
    const row = this.db
      .prepare("SELECT u.* FROM tokens t JOIN users u ON u.id = t.user_id WHERE t.token_hash = ? AND t.expires_at > ?")
      .get(sha256(token), now()) as any;
    if (!row) throw new TwiggyError("UNAUTHENTICATED", "Invalid or expired token", 401);
    return rowToUser(row);
  }

  getUser(id: string): User {
    const row = this.db.prepare("SELECT * FROM users WHERE id = ?").get(id);
    if (!row) throw new TwiggyError("NOT_FOUND", "User not found", 404);
    return rowToUser(row);
  }

  updateProfile(id: string, patch: ProfileInput): User {
    const cur = this.getUser(id);
    const p = this.validateProfile(patch, cur);
    this.db
      .prepare("UPDATE users SET name=?, address=?, city=?, lat=?, lng=?, diet=?, allergens=?, budget=? WHERE id=?")
      .run(p.name, p.address, p.city, p.lat, p.lng, p.diet, JSON.stringify(p.allergens), p.budget, id);
    return this.getUser(id);
  }
}

export function bearer(header: string | undefined): string | undefined {
  const m = /^Bearer\s+(.+)$/i.exec(header ?? "");
  return m?.[1]?.trim();
}
