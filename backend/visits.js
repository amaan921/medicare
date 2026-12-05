import express from "express";
import { z } from "zod";
import {
  rows,
  one,
  role,
  transaction,
  fail,
  id,
  str,
  date,
  time,
  page,
  pattern,
} from "./core.js";
export const visits = express.Router();
const searchRoles = role("PATIENT", "ADMIN");
const nextSlot =
  "(SELECT min(day::date+s.slot) FROM generate_series(current_date,current_date+7,interval '1 day') day CROSS JOIN LATERAL clinic_slots(d.id,day::date) s WHERE s.available)";
visits.get("/doctors", searchRoles, async (req, res) => {
  const q = req.query;
  const sort = {
    rating: "rating DESC",
    fees: "consultation_fee",
    experience: "experience_years DESC",
  }[z.enum(["rating", "fees", "experience"]).parse(q.sort ?? "rating")];
  res.json(
    await rows(
      `SELECT d.*,u.name,${nextSlot}::text AS next_slot FROM doctors d JOIN users u USING(id) WHERE u.is_active AND d.is_available AND concat_ws(' ',name,specialization,symptoms) ILIKE $1 AND specialization ILIKE $2 AND consultation_fee BETWEEN $3 AND $4 AND rating>=$5 AND experience_years>=$6 AND ($7::date IS NULL OR EXISTS(SELECT FROM clinic_slots(d.id,$7) WHERE available)) ORDER BY ${sort},id LIMIT $8 OFFSET $9`,
      [
        pattern(q.q),
        pattern(q.specialization),
        z.coerce
          .number()
          .nonnegative()
          .parse(q.min_fee || 0),
        z.coerce
          .number()
          .nonnegative()
          .parse(q.max_fee || 99999999),
        z.coerce
          .number()
          .min(0)
          .max(5)
          .parse(q.rating || 0),
        z.coerce
          .number()
          .int()
          .nonnegative()
          .parse(q.experience || 0),
        q.date ? date.parse(q.date) : null,
        ...page(q),
      ],
    ),
  );
});
visits.get("/doctors/:id", searchRoles, async (req, res) =>
  res.json(
    await one(
      `SELECT d.*,u.name,${nextSlot}::text AS next_slot FROM doctors d JOIN users u USING(id) WHERE d.id=$1 AND is_active AND is_available`,
      [id.parse(req.params.id)],
    ),
  ),
);
visits.get("/doctors/:id/slots", searchRoles, async (req, res) =>
  res.json(
    await rows("SELECT * FROM clinic_slots($1,$2)", [
      id.parse(req.params.id),
      date.parse(req.query.date),
    ]),
  ),
);
const visitRoles = role("PATIENT", "DOCTOR", "ADMIN");
const scope =
  "($1='ADMIN' OR ($1='PATIENT' AND patient_id=$2) OR ($1='DOCTOR' AND doctor_id=$2))";
visits.get("/visits", visitRoles, async (req, res) =>
  res.json(
    await rows(
      `SELECT * FROM visits WHERE ${scope} AND concat_ws(' ',patient,doctor,reason,status,id) ILIKE $3 AND CASE $4 WHEN 'today' THEN appointment_date=current_date WHEN 'upcoming' THEN appointment_date+slot_time>=localtimestamp AND status='CONFIRMED' WHEN 'past' THEN appointment_date+slot_time<localtimestamp OR status<>'CONFIRMED' ELSE true END ORDER BY CASE WHEN $4 IN ('today','upcoming') THEN appointment_date+slot_time END ASC, appointment_date DESC,slot_time,id LIMIT $5 OFFSET $6`,
      [
        req.user.role,
        req.user.id,
        pattern(req.query.q),
        req.query.filter ?? "",
        ...page(req.query),
      ],
    ),
  ),
);
const booking = z.object({ date, time, reason: str });
async function reserve(req, existing) {
  const b = booking.parse(req.body);
  return transaction(async (db) => {
    let doctor, patient;
    if (existing) {
      const visit = await one(
        `SELECT * FROM appointments WHERE id=$3 AND ${scope} FOR UPDATE`,
        [req.user.role, req.user.id, existing],
        db,
      );
      if (visit.status !== "CONFIRMED")
        fail(409, "Only confirmed visits can be rescheduled");
      doctor = visit.doctor_id;
      patient = visit.patient_id;
    } else {
      doctor = id.parse(req.body.doctor_id);
      patient =
        req.user.role === "PATIENT"
          ? req.user.id
          : id.parse(req.body.patient_id);
    }
    const d = await one(
      "SELECT consultation_fee FROM doctors JOIN users USING(id) WHERE id=$1 AND is_active AND is_available FOR SHARE",
      [doctor],
      db,
    );
    await one(
      "SELECT id FROM users WHERE id=$1 AND role='PATIENT' AND is_active FOR SHARE",
      [patient],
      db,
    );
    const [slot] = await rows(
      "SELECT available FROM clinic_slots($1,$2) WHERE slot=$3 AND $2::date+slot>localtimestamp",
      [doctor, b.date, b.time],
      db,
    );
    if (!slot) fail(400, "Invalid date or slot");
    if (!slot.available) fail(409, "Slot already booked");
    if (existing)
      return one(
        "UPDATE appointments SET appointment_date=$1,slot_time=$2,reason=$3 WHERE id=$4 RETURNING *",
        [b.date, b.time, b.reason, existing],
        db,
      );
    return one(
      "INSERT INTO appointments(doctor_id,patient_id,appointment_date,slot_time,reason,fee) VALUES($1,$2,$3,$4,$5,$6) RETURNING *",
      [doctor, patient, b.date, b.time, b.reason, d.consultation_fee],
      db,
    );
  });
}
visits.post("/visits", searchRoles, async (req, res) =>
  res.status(201).json(await reserve(req)),
);
visits.put("/visits/:id", searchRoles, async (req, res) =>
  res.json(await reserve(req, id.parse(req.params.id))),
);
visits.patch("/visits/:id", visitRoles, async (req, res) => {
  const status = z
    .enum(["CANCELLED", "COMPLETED", "NO_SHOW"])
    .parse(req.body.status);
  if (
    (req.user.role === "PATIENT" && status !== "CANCELLED") ||
    (req.user.role === "DOCTOR" && status === "CANCELLED")
  )
    fail(403, "Action unavailable");
  const result = await rows(
    `UPDATE appointments SET status=$4 WHERE ${scope} AND id=$3 AND status='CONFIRMED' AND ($4='CANCELLED' OR appointment_date<=current_date) RETURNING *`,
    [req.user.role, req.user.id, id.parse(req.params.id), status],
  );
  if (!result.length) fail(409, "Visit cannot be changed");
  res.json(result[0]);
});
