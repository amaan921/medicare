import pg from "pg";
import jwt from "jsonwebtoken";
import { z } from "zod";
pg.types.setTypeParser(1082, (value) => value);
export const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL,
  options: "-c timezone=Asia/Kolkata",
});
pool.on("error", (e) =>
  console.error("Idle database connection dropped", e.message),
);
export const rows = async (sql, params = [], db = pool) =>
  (await db.query(sql, params)).rows;
export function fail(status, message) {
  throw Object.assign(new Error(message), { status });
}
export async function one(sql, params = [], db = pool) {
  return (await rows(sql, params, db))[0] ?? fail(404, "Record unavailable");
}
export async function transaction(work) {
  const db = await pool.connect();
  try {
    await db.query("BEGIN");
    const result = await work(db);
    await db.query("COMMIT");
    return result;
  } catch (e) {
    await db.query("ROLLBACK");
    throw e;
  } finally {
    db.release();
  }
}
export const id = z.coerce.number().int().positive().max(2147483647);
export const str = z.string().trim().min(1).max(500);
export const date = z.iso.date();
export const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d(:00)?$/);
export const phone = z.string().regex(/^\d{10}$/);
export const role =
  (...roles) =>
  (req, res, next) =>
    roles.includes(req.user.role)
      ? next()
      : fail(403, "This role cannot perform that action");
export const page = (q) => {
  const size = id.max(100).parse(q.limit ?? 10);
  return [size, (id.max(100000).parse(q.page ?? 1) - 1) * size];
};
export const pattern = (q) => "%" + String(q ?? "").slice(0, 100) + "%";
const secret = process.env.JWT_SECRET;
if (!secret || secret.length < 32 || secret.startsWith("replace-"))
  throw Error("Set a unique JWT_SECRET of at least 32 characters");
export function session(u) {
  return {
    token: jwt.sign(
      { id: u.id, email: u.email, role: u.role, v: u.token_version },
      secret,
      { expiresIn: "4h", algorithm: "HS256" },
    ),
    user: { id: u.id, name: u.name, role: u.role, email: u.email },
  };
}
export async function authenticate(req, res, next) {
  let data;
  try {
    data = jwt.verify(
      (req.headers.authorization ?? "").replace(/^Bearer /, ""),
      secret,
      { algorithms: ["HS256"] },
    );
  } catch {
    fail(401, "Please sign in");
  }
  const [user] = await rows(
    "SELECT id,name,email,role FROM users WHERE id=$1 AND is_active AND token_version=$2",
    [data.id, data.v],
  );
  if (!user) fail(401, "Session expired");
  req.user = user;
  next();
}
export function errorHandler(e, req, res, next) {
  if (e instanceof z.ZodError)
    return res
      .status(400)
      .json({
        error: e.issues
          .map((i) => i.path.join(".") + " " + i.message)
          .join(", "),
      });
  if (e.code === "23505")
    return res
      .status(409)
      .json({
        error:
          {
            doctor_slot: "Slot already booked",
            patient_slot: "Patient already has a visit at that time",
            users_email_key: "Email already registered",
          }[e.constraint] ?? "Duplicate record",
      });
  if (["23514", "23503", "22007", "22008", "22003", "22P02"].includes(e.code))
    return res.status(400).json({ error: "Invalid value or reference" });
  if (!e.status) console.error(e);
  res
    .status(e.status ?? 500)
    .json({ error: e.status ? e.message : "Unexpected server error" });
}
