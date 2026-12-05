import express from "express";
import { z } from "zod";
import {
  one,
  rows,
  transaction,
  role,
  fail,
  page,
  pattern,
  id,
  str,
  date,
} from "./core.js";
export const pharmacy = express.Router();
const staff = role("ADMIN", "PHARMACIST");
const medicine = z.object({
  name: str,
  category: str,
  price: z.coerce.number().nonnegative(),
  stock: z.coerce.number().int().nonnegative(),
  expiry_date: date,
});
pharmacy.get("/medicines", async (req, res) =>
  res.json(
    await rows(
      "SELECT *,expiry_date<current_date AS expired FROM medicines WHERE is_active AND concat_ws(' ',name,category) ILIKE $1 ORDER BY name LIMIT $2 OFFSET $3",
      [pattern(req.query.q), ...page(req.query)],
    ),
  ),
);
pharmacy.post("/medicines", staff, async (req, res) => {
  const m = medicine.parse(req.body);
  res
    .status(201)
    .json(
      await one(
        "INSERT INTO medicines(name,category,price,stock,expiry_date) VALUES($1,$2,$3,$4,$5) RETURNING id",
        [m.name, m.category, m.price, m.stock, m.expiry_date],
      ),
    );
});
pharmacy.put("/medicines/:id", staff, async (req, res) => {
  const m = medicine.parse(req.body);
  const previousStock = z.coerce
    .number()
    .int()
    .nonnegative()
    .parse(req.body.previous_stock);
  const [updated] = await rows(
    "UPDATE medicines SET name=$1, category=$2, price=$3, stock=$4, expiry_date=$5 WHERE id=$6 AND is_active AND stock=$7 RETURNING id",
    [
      m.name,
      m.category,
      m.price,
      m.stock,
      m.expiry_date,
      id.parse(req.params.id),
      previousStock,
    ],
  );
  if (!updated)
    fail(
      409,
      "Inventory changed. Close the editor and reload the medicine before saving.",
    );
  res.json(updated);
});
pharmacy.delete("/medicines/:id", staff, async (req, res) =>
  res.json(
    await one("UPDATE medicines SET is_active=false WHERE id=$1 RETURNING id", [
      id.parse(req.params.id),
    ]),
  ),
);
const line = z.object({ medicine_id: id, quantity: id });
const lines = (schema) =>
  z
    .array(schema)
    .min(1)
    .max(100)
    .refine(
      (items) => new Set(items.map((i) => i.medicine_id)).size === items.length,
      "Duplicate medicine",
    );
pharmacy.put(
  "/visits/:id/prescription",
  role("ADMIN", "DOCTOR"),
  async (req, res) => {
    const rx = z
      .object({
        notes: z.string().max(2000),
        items: lines(line.extend({ dose: str, frequency: str, duration: str })),
      })
      .parse(req.body);
    res.json(
      await transaction(async (db) => {
        const visit = await one(
          "SELECT id,status FROM appointments WHERE id=$1 AND ($2='ADMIN' OR doctor_id=$3) FOR UPDATE",
          [id.parse(req.params.id), req.user.role, req.user.id],
          db,
        );
        if (visit.status !== "COMPLETED") fail(409, "Complete the visit first");
        const p = await one(
          "INSERT INTO prescriptions(appointment_id,notes) VALUES($1,$2) ON CONFLICT(appointment_id) DO UPDATE SET notes=excluded.notes RETURNING id",
          [visit.id, rx.notes],
          db,
        );
        await db.query(
          "DELETE FROM prescription_items WHERE prescription_id=$1",
          [p.id],
        );
        for (const item of rx.items) {
          await one(
            "SELECT id FROM medicines WHERE id=$1 AND is_active FOR SHARE",
            [item.medicine_id],
            db,
          );
          await db.query(
            "INSERT INTO prescription_items(prescription_id,medicine_id,quantity,dose,frequency,duration) VALUES($1,$2,$3,$4,$5,$6)",
            [
              p.id,
              item.medicine_id,
              item.quantity,
              item.dose,
              item.frequency,
              item.duration,
            ],
          );
        }
        return p;
      }),
    );
  },
);
pharmacy.get("/prescriptions", async (req, res) =>
  res.json(
    await rows(
      `SELECT p.*,v.patient,v.doctor,v.appointment_date,
(SELECT json_agg(json_build_object('medicine_id',m.id,'name',m.name,'quantity',i.quantity,'dose',i.dose,'duration',i.duration,'frequency',i.frequency) ORDER BY i.id) FROM prescription_items i JOIN medicines m ON m.id=i.medicine_id WHERE i.prescription_id=p.id) items
FROM prescriptions p JOIN visits v ON v.id=p.appointment_id WHERE ($1 IN ('PHARMACIST','ADMIN') OR ($1='DOCTOR' AND doctor_id=$2) OR ($1='PATIENT' AND patient_id=$2)) AND concat_ws(' ',patient,doctor,p.notes) ILIKE $3 AND ($4::int IS NULL OR appointment_id=$4) ORDER BY p.id DESC LIMIT $5 OFFSET $6`,
      [
        req.user.role,
        req.user.id,
        pattern(req.query.q),
        req.query.visit ? id.parse(req.query.visit) : null,
        ...page(req.query),
      ],
    ),
  ),
);
pharmacy.post("/orders", role("PATIENT"), async (req, res) => {
  const cart = z
    .object({ items: lines(line), prescription_id: id.nullish() })
    .parse(req.body);
  res.status(201).json(
    await transaction(async (db) => {
      if (cart.prescription_id)
        await one(
          "SELECT p.id FROM prescriptions p JOIN appointments a ON a.id=p.appointment_id WHERE p.id=$1 AND a.patient_id=$2",
          [cart.prescription_id, req.user.id],
          db,
        );
      const order = await one(
        "INSERT INTO orders(patient_id,prescription_id) VALUES($1,$2) RETURNING id",
        [req.user.id, cart.prescription_id],
        db,
      );
      for (const item of cart.items.sort(
        (a, b) => a.medicine_id - b.medicine_id,
      )) {
        const m = await one(
          "SELECT *,expiry_date<current_date AS expired FROM medicines WHERE id=$1 AND is_active FOR UPDATE",
          [item.medicine_id],
          db,
        );
        if (m.expired) fail(400, m.name + " has expired");
        if (m.stock < item.quantity)
          fail(400, m.name + ": only " + m.stock + " left in stock");
        await db.query("UPDATE medicines SET stock=stock-$1 WHERE id=$2", [
          item.quantity,
          m.id,
        ]);
        await db.query(
          "INSERT INTO order_items(order_id,medicine_id,quantity,price) VALUES($1,$2,$3,$4)",
          [order.id, m.id, item.quantity, m.price],
        );
      }
      return one(
        "UPDATE orders SET total_amount=(SELECT sum(price*quantity) FROM order_items WHERE order_id=$1) WHERE id=$1 RETURNING *",
        [order.id],
        db,
      );
    }),
  );
});
pharmacy.get(
  "/orders",
  role("ADMIN", "PATIENT", "PHARMACIST"),
  async (req, res) =>
    res.json(
      await rows(
        `SELECT o.*,u.name AS patient,(SELECT json_agg(json_build_object('name',m.name,'quantity',i.quantity,'price',i.price)) FROM order_items i JOIN medicines m ON m.id=i.medicine_id WHERE i.order_id=o.id) items FROM orders o JOIN users u ON u.id=o.patient_id WHERE ($1<>'PATIENT' OR patient_id=$2) AND concat_ws(' ',u.name,o.status,o.id) ILIKE $3 ORDER BY o.id DESC LIMIT $4 OFFSET $5`,
        [req.user.role, req.user.id, pattern(req.query.q), ...page(req.query)],
      ),
    ),
);
pharmacy.patch("/orders/:id", staff, async (req, res) =>
  res.json(
    await one(
      "UPDATE orders SET status='DELIVERED' WHERE id=$1 AND status='PENDING' RETURNING id",
      [id.parse(req.params.id)],
    ),
  ),
);
