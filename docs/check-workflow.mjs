// Run only against a fresh, disposable database restored from the submitted dump.
import assert from "node:assert/strict";
const base = process.env.TEST_API;
if (!base || process.env.DISPOSABLE_DB !== "yes")
  throw Error(
    "Set TEST_API and DISPOSABLE_DB=yes for a disposable test clinic.",
  );
async function request(path, token, method = "GET", body) {
  const r = await fetch(base + "/" + path, {
    method,
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + (token || ""),
    },
    body: body && JSON.stringify(body),
  });
  const data = r.headers.get("content-type")?.includes("pdf")
    ? await r.text()
    : await r.json();
  return { status: r.status, data };
}
async function ok(...args) {
  const r = await request(...args);
  assert.ok(r.status < 300, JSON.stringify(r));
  return r.data;
}
const login = async (email, password) =>
  (await ok("login", null, "POST", { email: email + "@medicare.in", password }))
    .token;
const [patient, doctor, admin, pharma, other] = await Promise.all(
  [
    ["priya", "PATIENT"],
    ["dr.rao", "DOCTOR"],
    ["admin", "ADMIN"],
    ["pharma", "PHARMACIST"],
    ["arun", "PATIENT"],
  ].map(([u, role]) => login(u, process.env[role + "_PASSWORD"])),
);
assert.equal((await request("dashboard")).status, 401);
assert.equal((await request("users", patient)).status, 403);
const before = await ok("dashboard", admin),
  day = before.today;
for (const t of [doctor, pharma, patient]) await ok("dashboard", t);
const ds = await ok("doctors?q=heart", patient);
assert.equal(ds[0].id, 2);
let date = day,
  time;
for (let i = 0; i < 8 && !time; i++) {
  date = new Date(Date.parse(day) + i * 86400000).toISOString().slice(0, 10);
  time = (await ok("doctors/2/slots?date=" + date, patient)).find(
    (s) => s.available,
  )?.slot;
}
assert.ok(time);
const book = { doctor_id: 2, date, time, reason: "Booking concurrency check" };
const race = await Promise.all(
  [patient, other].map((t) => request("visits", t, "POST", book)),
);
assert.deepEqual(race.map((r) => r.status).sort(), [201, 409]);
const winner = race.findIndex((r) => r.status === 201),
  owner = [patient, other][winner],
  stranger = [patient, other][1 - winner],
  v = race[winner].data;
assert.equal((await ok("visits?q=Booking%20concurrency", stranger)).length, 0);
assert.equal(
  (await request("visits/" + v.id, stranger, "PATCH", { status: "CANCELLED" }))
    .status,
  409,
);
await ok("visits/" + v.id, owner, "PATCH", { status: "CANCELLED" });
await ok("visits", owner, "POST", book);
const visit = (await ok("visits?limit=100", doctor)).find(
  (v) => v.reason === "Routine follow-up" && v.status === "CONFIRMED",
);
assert.ok(visit, "Restore the disposable DB before running the test");
await ok("visits/" + visit.id, doctor, "PATCH", { status: "COMPLETED" });
const item = {
  medicine_id: 1,
  quantity: 1,
  dose: "Demo dose",
  frequency: "Demo frequency",
  duration: "Demo duration",
};
const rx = await ok("visits/" + visit.id + "/prescription", doctor, "PUT", {
  notes: "Demo follow-up",
  items: [item],
});
const visitOwner = visit.patient_id === 7 ? patient : other,
  nonOwner = visit.patient_id === 7 ? other : patient;
assert.equal((await ok("prescriptions?visit=" + visit.id, nonOwner)).length, 0);
const med = (await ok("medicines?q=Paracetamol", pharma))[0];
const failed = await request("orders", visitOwner, "POST", {
  items: [item, { medicine_id: 5, quantity: 1 }],
});
assert.equal(failed.status, 400);
assert.equal((await ok("medicines?q=Paracetamol", pharma))[0].stock, med.stock);
const order = await ok("orders", visitOwner, "POST", {
  prescription_id: rx.id,
  items: [item],
});
await ok("orders/" + order.id, pharma, "PATCH", {});
assert.equal(
  (await ok("medicines?q=Paracetamol", pharma))[0].stock,
  med.stock - 1,
);
const stale = await request("medicines/" + med.id, pharma, "PUT", {
  ...med,
  previous_stock: med.stock,
});
assert.equal(stale.status, 409);
assert.ok((await ok("users?q=rao", admin))[0].specialization);
const after = await ok("dashboard", admin);
assert.equal(
  Number(after.metrics.revenue_inr) - Number(before.metrics.revenue_inr),
  Number(visit.fee) + Number(order.total_amount),
);
const last = (await ok("medicines?q=Saline%20spray", pharma))[0];
const carts = await Promise.all(
  [patient, other].map((t) =>
    request("orders", t, "POST", {
      items: [{ medicine_id: last.id, quantity: last.stock }],
    }),
  ),
);
assert.deepEqual(carts.map((r) => r.status).sort(), [201, 400]);
assert.equal(
  (
    await request("orders", patient, "POST", {
      items: [{ medicine_id: 14, quantity: 1 }],
    })
  ).status,
  400,
);
const lab = await ok("labs", patient, "POST", { lab_test_id: 1, date: day });
for (const status of ["BOOKED", "SAMPLE_COLLECTED"])
  await ok("labs/" + lab.id, admin, "PATCH", { status });
assert.match(await ok("labs/" + lab.id + "/report", patient), /^%PDF/);
assert.equal((await request("labs/" + lab.id + "/report", other)).status, 404);
console.log(
  "Passed role access, booking race, ownership, cancellation, Rx, rollback, stock race, expiry, revenue and lab PDF checks.",
);
