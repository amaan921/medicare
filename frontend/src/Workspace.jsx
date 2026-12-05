import React, { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  api,
  useData,
  State,
  Field,
  Form,
  List,
  Message,
  useAction,
  today,
  money,
  label,
  Badge,
} from "./shared";
function DepartmentChart({ data }) {
  const colors = [
    "#376550",
    "#779974",
    "#adc793",
    "#d1b481",
    "#a28eaf",
    "#7298ad",
  ];
  const total = data.reduce((sum, row) => sum + row.total, 0);
  let angle = 0;
  const gradient = data
    .map((row, i) => {
      const from = angle;
      angle += (360 * row.total) / total;
      return colors[i % colors.length] + " " + from + "deg " + angle + "deg";
    })
    .join(",");
  return (
    <>
      <div
        aria-hidden="true"
        className="donut"
        style={{
          background: total ? "conic-gradient(" + gradient + ")" : "#dae2d9",
        }}
      >
        <i />
      </div>
      {data.map((row, i) => (
        <div className="breakdown" key={row.specialization}>
          <i style={{ background: colors[i % colors.length] }} />
          <span>{row.specialization}</span>
          <b>{row.total}</b>
        </div>
      ))}
    </>
  );
}
export function Dashboard({ user }) {
  const s = useData("dashboard"),
    a = useAction();
  async function exportVisits() {
    const blob = await api("reports/appointments.csv");
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "appointments.csv";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 3000);
  }
  return (
    <State s={s}>
      {(d) => (
        <>
          <small className="eyebrow">
            {user.role.toLowerCase()} workspace · {d.today}
          </small>
          <h1>
            {user.role === "ADMIN"
              ? "Clinic overview"
              : "Hello, " +
                user.name
                  .split(" ")
                  .slice(0, user.role === "DOCTOR" ? 2 : 1)
                  .join(" ")}
          </h1>
          <div className="metrics">
            {Object.entries(d.metrics).map(([k, v]) => (
              <section key={k}>
                <small>{label(k).replace(" inr", "")}</small>
                <strong>{k.endsWith("inr") ? money(v) : v}</strong>
              </section>
            ))}
          </div>
          {user.role === "PATIENT" && (
            <section>
              <h2>Next appointment</h2>
              <Link to="/labs#reports">
                Notifications · {d.metrics.reports_ready} reports ready
              </Link>
              {d.next ? (
                <>
                  <h3>{d.next.doctor}</h3>
                  <p>
                    {d.next.appointment_date} · {d.next.slot_time.slice(0, 5)}{" "}
                    IST · {d.next.reason}
                  </p>
                  <Link to="/visits">Manage appointment →</Link>
                </>
              ) : (
                <p>No upcoming appointment.</p>
              )}
              <div className="actions">
                {[
                  ["doctors", "Book appointment"],
                  ["pharmacy", "Order medicine"],
                  ["labs", "Book lab test"],
                  ["labs#reports", "Download report"],
                ].map(([url, title]) => (
                  <Link key={url} to={"/" + url}>
                    {title}
                  </Link>
                ))}
              </div>
            </section>
          )}
          {user.role === "ADMIN" && (
            <div className="split">
              <section>
                <h2>Appointment activity</h2>
                <small>Last seven days</small>
                <div className="bars">
                  {d.days.map((x) => (
                    <div key={x.day}>
                      <b>{x.total}</b>
                      <i
                        style={{
                          height:
                            (x.total /
                              Math.max(1, ...d.days.map((x) => x.total))) *
                              70 +
                            2 +
                            "px",
                        }}
                      />
                      <small>{x.day.slice(-2)}</small>
                    </div>
                  ))}
                </div>
              </section>
              <section>
                <h2>Patients by department</h2>
                <DepartmentChart data={d.departments} />
              </section>
            </div>
          )}
          {user.role !== "PHARMACIST" && (
            <section>
              <h2>
                {user.role === "DOCTOR"
                  ? "Today's queue"
                  : "Recent appointments"}
              </h2>
              {d.latest.length ? (
                d.latest.map((v) => (
                  <details key={v.id}>
                    <summary>
                      {v.appointment_date} · {v.slot_time.slice(0, 5)} ·{" "}
                      {user.role === "DOCTOR" ? v.patient : v.doctor}{" "}
                      <Badge>{v.status}</Badge>
                    </summary>
                    <p>
                      Visit #{v.id} · {v.patient} · {v.reason} · {money(v.fee)}
                    </p>
                    <Link to="/visits">Open appointments</Link>
                  </details>
                ))
              ) : (
                <p>No visits to show.</p>
              )}
            </section>
          )}
          {["ADMIN", "PHARMACIST"].includes(user.role) && (
            <section>
              <h2>Stock alerts</h2>
              {d.alerts.map((x) => (
                <p key={x.name}>
                  {x.name} · {x.stock} left · expires {x.expiry_date}
                </p>
              ))}
              {!d.alerts.length && <p>No alerts.</p>}
            </section>
          )}
          {user.role === "ADMIN" && (
            <section>
              <h2>Recent registrations</h2>
              <button onClick={() => a.run(exportVisits, "CSV downloaded")}>
                Export appointments (CSV)
              </button>
              <Message a={a} />
              {d.registrations.map((x) => (
                <p key={x.name}>
                  {x.name} · {label(x.role)}
                </p>
              ))}
            </section>
          )}
        </>
      )}
    </State>
  );
}
export function Labs({ user }) {
  const [params] = useSearchParams(),
    visit = params.get("visit"),
    a = useAction(),
    [date, set] = useState(today()),
    [patient, pick] = useState("");
  async function download(b) {
    const blob = await api("labs/" + b.id + "/report");
    const href = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = href;
    link.download = "lab-report-" + b.id + ".pdf";
    link.click();
    setTimeout(() => URL.revokeObjectURL(href), 3000);
  }
  return (
    <>
      <h1>Lab services</h1>
      <Message a={a} />
      <Field
        name="date"
        title="Collection date"
        type="date"
        min={today()}
        value={date}
        onChange={(e) => set(e.target.value)}
      />
      {user.role === "ADMIN" && !visit && (
        <Field
          name="patient"
          title="Patient ID"
          type="number"
          min="1"
          value={patient}
          onChange={(e) => pick(e.target.value)}
        />
      )}
      <List path="tests">
        {(t) => (
          <article key={t.id}>
            <div>
              <h3>{t.name}</h3>
              <p>
                {money(t.price)} · {t.turnaround_hours} hours
              </p>
            </div>
            {(user.role !== "DOCTOR" || visit) && (
              <button
                disabled={a.busy}
                onClick={() =>
                  a.run(
                    () =>
                      api("labs", "POST", {
                        date,
                        lab_test_id: t.id,
                        appointment_id: visit,
                        patient_id: patient,
                      }),
                    (b) => "Lab booking #" + b.id + " confirmed",
                  )
                }
              >
                Book test
              </button>
            )}
          </article>
        )}
      </List>
      <h2 id="reports">Bookings & reports</h2>
      <List path="labs" version={a.version}>
        {(b) => (
          <article key={b.id}>
            <div>
              <h3>{b.name}</h3>
              <p>
                {b.patient} · {b.booking_date}
              </p>
              <Badge>{b.status}</Badge>
            </div>
            {b.status === "REPORT_READY" ? (
              <button
                onClick={() => a.run(() => download(b), "Report downloaded")}
              >
                Download PDF
              </button>
            ) : (
              user.role === "ADMIN" && (
                <button
                  onClick={() =>
                    a.run(() =>
                      api("labs/" + b.id, "PATCH", { status: b.status }),
                    )
                  }
                >
                  {b.status === "BOOKED" ? "Collect sample" : "Release report"}
                </button>
              )
            )}
          </article>
        )}
      </List>
    </>
  );
}
export function Profile({ user, logout }) {
  const a = useAction(),
    s = useData("profile", a.version);
  return (
    <>
      <h1>Profile & settings</h1>
      <Message a={a} />
      <State s={s}>
        {(p) => (
          <section>
            <h2>{p.email}</h2>
            <Form
              onSave={(f) =>
                a.run(() => api("profile", "PUT", { ...f, age: f.age || null }))
              }
            >
              <Field name="name" defaultValue={p.name} required />
              <Field
                name="phone"
                pattern="[0-9]{10}"
                title="Phone (10 digits)"
                defaultValue={p.phone}
                required
              />
              <Field name="address" defaultValue={p.address} />
              {p.patient &&
                ["age", "blood_group", "allergies"].map((n) => (
                  <Field
                    key={n}
                    name={n}
                    type={n === "age" ? "number" : "text"}
                    min="0"
                    max="130"
                    defaultValue={p.patient[n] ?? ""}
                  />
                ))}
              {p.doctor &&
                [
                  "specialization",
                  "consultation_fee",
                  "opens",
                  "closes",
                  "off_day",
                ].map((n) => (
                  <Field
                    key={n}
                    name={n}
                    title={
                      n === "off_day"
                        ? "Weekly off (0 Sunday – 6 Saturday)"
                        : undefined
                    }
                    type={
                      ["opens", "closes"].includes(n)
                        ? "time"
                        : n === "specialization"
                          ? "text"
                          : "number"
                    }
                    defaultValue={p.doctor[n]}
                    required
                  />
                ))}
            </Form>
          </section>
        )}
      </State>
      <section>
        <h2>Change password</h2>
        <Form
          onSave={(f) =>
            a.run(async () => {
              await api("password", "PUT", f);
              logout();
            })
          }
        >
          <Field
            name="current"
            title="Current password"
            type="password"
            required
          />
          <Field
            name="password"
            title="New password"
            type="password"
            required
            minLength="6"
          />
        </Form>
      </section>
    </>
  );
}
export function Users() {
  const a = useAction(),
    [edit, set] = useState(null),
    [kind, choose] = useState("PATIENT");
  return (
    <>
      <h1>People</h1>
      <Message a={a} />
      <button onClick={() => set({})}>Add account</button>
      {edit && (
        <section key={edit.id || "new"}>
          <Form
            onSave={(f) =>
              a.run(async () => {
                await api(
                  edit.id ? "users/" + edit.id : "users",
                  edit.id ? "PUT" : "POST",
                  { ...f, role: kind, is_active: f.is_active === "on" },
                );
                set(null);
              })
            }
          >
            <Field name="name" defaultValue={edit.name} required />
            <Field
              name="phone"
              pattern="[0-9]{10}"
              defaultValue={edit.phone}
              required={!edit.id}
            />
            {edit.role === "DOCTOR" && (
              <>
                <Field
                  name="specialization"
                  required
                  defaultValue={edit.specialization}
                />
                <Field
                  name="consultation_fee"
                  type="number"
                  min="0"
                  step=".01"
                  required
                  defaultValue={edit.consultation_fee}
                />
              </>
            )}
            {edit.id ? (
              <label>
                <input
                  type="checkbox"
                  name="is_active"
                  defaultChecked={edit.is_active}
                />{" "}
                Active account
              </label>
            ) : (
              <>
                <label>
                  Role
                  <select value={kind} onChange={(e) => choose(e.target.value)}>
                    {["PATIENT", "DOCTOR", "PHARMACIST"].map((x) => (
                      <option key={x}>{x}</option>
                    ))}
                  </select>
                </label>
                <Field name="email" type="email" required />
                <Field name="password" type="password" minLength="6" required />
                {kind === "DOCTOR" && (
                  <>
                    <Field name="specialization" required />
                    <Field
                      name="consultation_fee"
                      type="number"
                      min="0"
                      required
                    />
                  </>
                )}
              </>
            )}
          </Form>
          <button className="secondary" onClick={() => set(null)}>
            Close
          </button>
        </section>
      )}
      <List path="users" version={a.version}>
        {(u) => (
          <article key={u.id}>
            <div>
              <small>
                #{u.id} · {label(u.role)}
              </small>
              <h3>{u.name}</h3>
              <p>
                {u.email} · {u.is_active ? "Active" : "Inactive"}
              </p>
            </div>
            {u.role !== "ADMIN" && (
              <button
                onClick={() => {
                  set(u);
                  window.scrollTo(0, 0);
                }}
              >
                Edit account
              </button>
            )}
          </article>
        )}
      </List>
    </>
  );
}
