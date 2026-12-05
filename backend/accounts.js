import express from "express";
import bcrypt from "bcryptjs";
import { z } from "zod";
import {
  one,
  rows,
  role,
  fail,
  session,
  authenticate,
  transaction,
  str,
  id,
  phone,
  time,
  page,
  pattern,
} from "./core.js";
export const accounts = express.Router();
const email = z.email().transform((s) => s.toLowerCase());
const password = z
  .string()
  .min(6)
  .max(72)
  .refine((s) => Buffer.byteLength(s) <= 72);
const account = z.object({ name: str, email, password, phone });
async function create(input, kind) {
  const u = account.parse(input);
  const hash = await bcrypt.hash(u.password, 10);
  return transaction(async (db) => {
    const user = await one(
      "INSERT INTO users(name,email,password_hash,phone,role) VALUES($1,$2,$3,$4,$5) RETURNING *",
      [u.name, u.email, hash, u.phone, kind],
      db,
    );
    if (kind === "PATIENT")
      await db.query("INSERT INTO patients(id) VALUES($1)", [user.id]);
    if (kind === "DOCTOR")
      await db.query(
        "INSERT INTO doctors(id,specialization,consultation_fee) VALUES($1,$2,$3)",
        [
          user.id,
          str.parse(input.specialization),
          z.coerce.number().nonnegative().parse(input.consultation_fee),
        ],
      );
    return user;
  });
}
accounts.post("/register", async (req, res) =>
  res.status(201).json(session(await create(req.body, "PATIENT"))),
);
accounts.post("/login", async (req, res) => {
  const input = z
    .object({ email, password: z.string().max(100) })
    .parse(req.body);
  const [u] = await rows("SELECT * FROM users WHERE email=$1 AND is_active", [
    input.email,
  ]);
  if (!u || !(await bcrypt.compare(input.password, u.password_hash)))
    fail(401, "Email or password is incorrect");
  res.json(session(u));
});
accounts.use(authenticate);
accounts.get("/profile", async (req, res) =>
  res.json(
    await one(
      "SELECT u.id,u.name,u.email,u.role,u.phone,u.address,to_jsonb(d) AS doctor,to_jsonb(p) AS patient FROM users u LEFT JOIN doctors d ON d.id=u.id LEFT JOIN patients p ON p.id=u.id WHERE u.id=$1",
      [req.user.id],
    ),
  ),
);
accounts.put("/profile", async (req, res) => {
  const {
    name,
    phone: mobile,
    address,
  } = z
    .object({ name: str, phone, address: z.string().max(500) })
    .parse(req.body);
  await transaction(async (db) => {
    await db.query(
      "UPDATE users SET name=$1,phone=$2,address=$3,updated_at=now() WHERE id=$4",
      [name, mobile, address, req.user.id],
    );
    if (req.user.role === "PATIENT") {
      const p = z
        .object({
          age: z.coerce.number().int().min(0).max(130).nullable(),
          blood_group: z.string().max(8),
          allergies: z.string().max(500),
        })
        .parse(req.body);
      await db.query(
        "UPDATE patients SET age=$1,blood_group=$2,allergies=$3 WHERE id=$4",
        [p.age, p.blood_group, p.allergies, req.user.id],
      );
    }
    if (req.user.role === "DOCTOR") {
      const d = z
        .object({
          specialization: str,
          consultation_fee: z.coerce.number().nonnegative(),
          opens: time,
          closes: time,
          off_day: z.coerce.number().int().min(0).max(6),
        })
        .parse(req.body);
      if (
        [d.opens, d.closes].some((t) => !["00", "30"].includes(t.slice(3, 5)))
      )
        fail(400, "Use half-hour boundaries");
      await db.query(
        "UPDATE doctors SET specialization=$1,consultation_fee=$2,opens=$3,closes=$4,off_day=$5 WHERE id=$6",
        [
          d.specialization,
          d.consultation_fee,
          d.opens,
          d.closes,
          d.off_day,
          req.user.id,
        ],
      );
    }
  });
  res.json({ ok: true });
});
accounts.put("/password", async (req, res) => {
  const data = z.object({ current: str, password }).parse(req.body);
  const u = await one("SELECT password_hash FROM users WHERE id=$1", [
    req.user.id,
  ]);
  if (!(await bcrypt.compare(data.current, u.password_hash)))
    fail(400, "Current password is incorrect");
  const r = await rows(
    "UPDATE users SET password_hash=$1, token_version=token_version+1 WHERE id=$2 AND password_hash=$3 RETURNING id",
    [await bcrypt.hash(data.password, 10), req.user.id, u.password_hash],
  );
  if (!r.length) fail(409, "Password was already changed");
  res.json({ ok: true });
});
accounts.get("/users", role("ADMIN"), async (req, res) =>
  res.json(
    await rows(
      "SELECT u.id,name,email,role,phone,is_active,d.specialization,d.consultation_fee FROM users u LEFT JOIN doctors d ON d.id=u.id WHERE concat_ws(' ',name,email,role) ILIKE $1 ORDER BY u.id DESC LIMIT $2 OFFSET $3",
      [pattern(req.query.q), ...page(req.query)],
    ),
  ),
);
accounts.post("/users", role("ADMIN"), async (req, res) => {
  const u = await create(
    req.body,
    z.enum(["DOCTOR", "PATIENT", "PHARMACIST"]).parse(req.body.role),
  );
  res.status(201).json({ id: u.id });
});
accounts.put("/users/:id", role("ADMIN"), async (req, res) => {
  const u = z
    .object({
      name: str,
      phone: z.union([phone, z.literal("")]),
      is_active: z.boolean(),
    })
    .parse(req.body);
  const updated = await transaction(async (db) => {
    const account = await one(
      "UPDATE users SET name=$1,phone=$2,is_active=$3,updated_at=now(),token_version=token_version+1 WHERE id=$4 AND role<>'ADMIN' RETURNING id,role",
      [u.name, u.phone, u.is_active, id.parse(req.params.id)],
      db,
    );
    if (account.role === "DOCTOR" && req.body.specialization !== undefined) {
      const specialty = str.parse(req.body.specialization);
      const fee = z.coerce
        .number()
        .nonnegative()
        .parse(req.body.consultation_fee);
      await db.query(
        "UPDATE doctors SET specialization=$1, consultation_fee=$2 WHERE id=$3",
        [specialty, fee, account.id],
      );
    }
    return account;
  });
  res.json(updated);
});
