import express from "express";
import { one, rows, role } from "./core.js";
export const dashboard = express.Router();
dashboard.get("/dashboard", async (req, res) => {
  const { role, id } = req.user;
  let metrics,
    latest = [],
    days = [],
    departments = [],
    alerts = [],
    registrations = [];
  if (role === "ADMIN") {
    metrics = await one(
      `SELECT (SELECT count(*) FROM patients) patients,(SELECT count(*) FROM doctors) doctors,(SELECT count(*) FROM visits WHERE appointment_date=current_date) visits_today,(SELECT coalesce(sum(fee),0) FROM visits WHERE status='COMPLETED')+(SELECT coalesce(sum(total_amount),0) FROM orders WHERE status<>'CANCELLED') revenue_inr`,
    );
    days = await rows(
      "SELECT d::date AS day,count(v.id)::int total FROM generate_series(current_date-6,current_date,interval '1 day') d LEFT JOIN visits v ON v.appointment_date=d::date GROUP BY d ORDER BY d",
    );
    departments = await rows(
      "SELECT specialization,count(DISTINCT patient_id)::int total FROM visits WHERE status<>'CANCELLED' GROUP BY specialization ORDER BY total DESC",
    );
    latest = await rows(
      "SELECT * FROM visits ORDER BY created_at DESC,id DESC LIMIT 5",
    );
    registrations = await rows(
      "SELECT name,role FROM users ORDER BY created_at DESC,id DESC LIMIT 5",
    );
  }
  if (role === "PHARMACIST") {
    metrics = await one(
      "SELECT (SELECT count(*) FROM medicines WHERE is_active) medicines,(SELECT count(*) FROM medicines WHERE is_active AND stock<10) low_stock,(SELECT count(*) FROM orders WHERE status='PENDING') pending_orders",
    );
  }
  if (["ADMIN", "PHARMACIST"].includes(role))
    alerts = await rows(
      "SELECT name,stock,expiry_date FROM medicines WHERE is_active AND (stock<10 OR expiry_date<current_date) ORDER BY stock,name LIMIT 10",
    );
  if (role === "PATIENT") {
    metrics = await one(
      `SELECT (SELECT count(*) FROM appointments WHERE patient_id=$1 AND appointment_date+slot_time>=localtimestamp AND status='CONFIRMED') upcoming,(SELECT count(*) FROM prescriptions p JOIN appointments a ON a.id=p.appointment_id WHERE patient_id=$1) prescriptions,(SELECT count(*) FROM lab_bookings WHERE patient_id=$1 AND status='REPORT_READY') reports_ready,(SELECT coalesce(sum(total_amount),0) FROM orders WHERE patient_id=$1 AND created_at>=date_trunc('month',now()) AND status<>'CANCELLED') month_spend_inr`,
      [id],
    );
    latest = await rows(
      "SELECT * FROM visits WHERE patient_id=$1 ORDER BY appointment_date DESC,slot_time DESC LIMIT 5",
      [id],
    );
  }
  if (role === "DOCTOR") {
    metrics = await one(
      "SELECT count(*) FILTER(WHERE appointment_date=current_date) visits_today,count(*) FILTER(WHERE status='CONFIRMED' AND appointment_date=current_date) waiting_today,count(*) FILTER(WHERE status='COMPLETED') completed FROM visits WHERE doctor_id=$1",
      [id],
    );
    latest = await rows(
      "SELECT * FROM visits WHERE doctor_id=$1 AND appointment_date=current_date ORDER BY slot_time LIMIT 10",
      [id],
    );
  }
  const next =
    role === "PATIENT"
      ? (
          await rows(
            "SELECT * FROM visits WHERE patient_id=$1 AND status='CONFIRMED' AND appointment_date+slot_time>=localtimestamp ORDER BY appointment_date,slot_time LIMIT 1",
            [id],
          )
        )[0]
      : null;
  res.json({
    metrics,
    latest,
    days,
    departments,
    alerts,
    registrations,
    next,
    today: (await one("SELECT current_date today")).today,
  });
});

dashboard.get("/reports/appointments.csv", role("ADMIN"), async (req, res) => {
  const records = await rows(
    "SELECT id,appointment_date,slot_time,doctor,patient,status,fee FROM visits ORDER BY appointment_date DESC,slot_time",
  );
  const columns = [
    "id",
    "appointment_date",
    "slot_time",
    "doctor",
    "patient",
    "status",
    "fee",
  ];
  const csvCell = (value) => {
    let text = String(value ?? "");
    if (/^[=+@\-\t\r]/.test(text)) text = "'" + text;
    return '"' + text.replaceAll('"', '""') + '"';
  };
  res
    .attachment("appointments.csv")
    .send(
      [
        columns.join(","),
        ...records.map((r) => columns.map((k) => csvCell(r[k])).join(",")),
      ].join("\r\n"),
    );
});
