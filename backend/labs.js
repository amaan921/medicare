import express from "express";
import PDFDocument from "pdfkit";
import { one, rows, role, id, date, page, pattern, fail } from "./core.js";
export const labs = express.Router();
labs.use(["/tests", "/labs"], role("ADMIN", "DOCTOR", "PATIENT"));
labs.get("/tests", async (req, res) =>
  res.json(
    await rows(
      "SELECT * FROM lab_tests WHERE name ILIKE $1 ORDER BY name LIMIT $2 OFFSET $3",
      [pattern(req.query.q), ...page(req.query)],
    ),
  ),
);
labs.post("/labs", async (req, res) => {
  let patient = req.user.id,
    visit = null;
  if (req.user.role === "DOCTOR" || req.body.appointment_id) {
    visit = id.parse(req.body.appointment_id);
    const a = await one(
      "SELECT patient_id FROM appointments WHERE id=$1 AND ($2='ADMIN' OR ($2='DOCTOR' AND doctor_id=$3) OR ($2='PATIENT' AND patient_id=$3))",
      [visit, req.user.role, req.user.id],
    );
    patient = a.patient_id;
  } else if (req.user.role === "ADMIN") patient = id.parse(req.body.patient_id);
  const [b] = await rows(
    "INSERT INTO lab_bookings(patient_id,lab_test_id,appointment_id,booking_date) SELECT $1,$2,$3,$4 WHERE $4::date>=current_date RETURNING id",
    [patient, id.parse(req.body.lab_test_id), visit, date.parse(req.body.date)],
  );
  if (!b) fail(400, "Choose today or a future date");
  res.status(201).json(b);
});
const scope =
  "($1='ADMIN' OR ($1='PATIENT' AND b.patient_id=$2) OR ($1='DOCTOR' AND a.doctor_id=$2))";
const details =
  " FROM lab_bookings b JOIN lab_tests t ON t.id=b.lab_test_id JOIN users u ON u.id=b.patient_id LEFT JOIN appointments a ON a.id=b.appointment_id ";
labs.get("/labs", async (req, res) =>
  res.json(
    await rows(
      `SELECT b.*,t.name,u.name patient ${details} WHERE ${scope} AND concat_ws(' ',u.name,t.name,b.status) ILIKE $3 ORDER BY b.id DESC LIMIT $4 OFFSET $5`,
      [req.user.role, req.user.id, pattern(req.query.q), ...page(req.query)],
    ),
  ),
);
labs.patch("/labs/:id", role("ADMIN"), async (req, res) =>
  res.json(
    await one(
      "UPDATE lab_bookings SET status=CASE status WHEN 'BOOKED' THEN 'SAMPLE_COLLECTED' ELSE 'REPORT_READY' END WHERE id=$1 AND status=$2 AND status<>'REPORT_READY' RETURNING status",
      [id.parse(req.params.id), req.body.status],
    ),
  ),
);
labs.get("/labs/:id/report", async (req, res) => {
  const b = await one(
    `SELECT b.id,t.name,u.name patient,b.booking_date ${details} WHERE ${scope} AND b.id=$3 AND b.status='REPORT_READY'`,
    [req.user.role, req.user.id, id.parse(req.params.id)],
  );
  res.type("pdf");
  const doc = new PDFDocument();
  doc.pipe(res);
  doc.fontSize(24).text("MediCare | Sample report");
  doc
    .moveDown()
    .fontSize(14)
    .text(b.name)
    .text(b.patient)
    .text("Booking " + b.id + " / " + b.booking_date)
    .moveDown()
    .text("Demonstration document. No clinical results.");
  doc.end();
});
