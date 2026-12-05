import React, { useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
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
  Badge,
} from "./shared";
export function Doctors() {
  const [filters, set] = useState({});
  return (
    <>
      <h1>Find a doctor</h1>
      <Form onSave={set} submit="Apply filters">
        <Field name="specialization" />
        <Field name="min_fee" type="number" min="0" />
        <Field name="max_fee" type="number" min="0" />
        <Field
          name="rating"
          title="Minimum rating"
          type="number"
          step=".1"
          min="1"
          max="5"
        />
        <Field name="experience" title="Minimum years" type="number" min="0" />
        <Field name="date" type="date" title="Available on" min={today()} />
        <label>
          Sort by
          <select name="sort">
            <option value="rating">Rating</option>
            <option value="fees">Lowest fee</option>
            <option value="experience">Experience</option>
          </select>
        </label>
      </Form>
      <List path={"doctors?" + new URLSearchParams(filters)}>
        {(d) => (
          <article key={d.id}>
            <span className="avatar">
              {d.name
                .split(" ")
                .slice(1)
                .map((x) => x[0])
                .join("")}
            </span>
            <div>
              <small>{d.specialization}</small>
              <h3>{d.name}</h3>
              <p>
                {d.experience_years} years · ★ {d.rating} ·{" "}
                {money(d.consultation_fee)}
              </p>
              <p>
                Next opening · {d.next_slot?.slice(0, 16) || "None this week"}
              </p>
            </div>
            <Link to={"/doctors/" + d.id}>View profile & book →</Link>
          </article>
        )}
      </List>
    </>
  );
}
export function Booking({ user }) {
  const { id } = useParams(),
    [query] = useSearchParams(),
    [day, setDay] = useState(today()),
    [slot, setSlot] = useState("");
  const a = useAction(),
    d = useData("doctors/" + id),
    slots = useData("doctors/" + id + "/slots?date=" + day, a.version);
  const edit = query.get("visit");
  return (
    <>
      <Link to="/doctors">← Doctors</Link>
      <State s={d}>
        {(d) => (
          <>
            <h1>{d.name}</h1>
            <p>
              {d.specialization} · {d.qualifications} ·{" "}
              {money(d.consultation_fee)}
            </p>
            <section>
              <p>{d.bio}</p>
              <p>
                {d.opens.slice(0, 5)}–{d.closes.slice(0, 5)} IST · Closed{" "}
                {
                  [
                    "Sunday",
                    "Monday",
                    "Tuesday",
                    "Wednesday",
                    "Thursday",
                    "Friday",
                    "Saturday",
                  ][d.off_day]
                }
                s
              </p>
              <p>No reviews yet.</p>
            </section>
            <h2>{edit ? "Reschedule visit #" + edit : "Book a visit"}</h2>
            <Field
              name="date"
              type="date"
              min={today()}
              required
              value={day}
              onChange={(e) => {
                if (e.target.value) {
                  if (
                    new Date(e.target.value + "T12:00:00Z").getUTCDay() ===
                    d.off_day
                  ) {
                    e.target.setCustomValidity(
                      "The clinic is closed on this weekday",
                    );
                    e.target.reportValidity();
                    e.target.setCustomValidity("");
                    return;
                  }
                  setDay(e.target.value);
                  setSlot("");
                }
              }}
            />
            <State s={slots}>
              {(data) => (
                <div className="slots">
                  {data.length ? (
                    data.map((s) => (
                      <button
                        className={slot === s.slot ? "selected" : "secondary"}
                        disabled={!s.available}
                        key={s.slot}
                        onClick={() => setSlot(s.slot)}
                      >
                        {s.slot.slice(0, 5)}
                      </button>
                    ))
                  ) : (
                    <p>Clinic closed on this date.</p>
                  )}
                </div>
              )}
            </State>
            <Form
              submit={edit ? "Confirm new slot" : "Confirm appointment"}
              busy={!slot || a.busy}
              onSave={(f) =>
                a.run(
                  async () => {
                    const r = await api(
                      edit ? "visits/" + edit : "visits",
                      edit ? "PUT" : "POST",
                      { ...f, date: day, time: slot, doctor_id: id },
                    );
                    setSlot("");
                    return r;
                  },
                  (r) => "Confirmed · appointment #" + r.id,
                )
              }
            >
              {user.role === "ADMIN" && !edit && (
                <Field name="patient_id" type="number" min="1" required />
              )}
              <Field
                name="reason"
                required
                defaultValue={query.get("reason") || ""}
                maxLength={500}
              />
            </Form>
          </>
        )}
      </State>
      <Message a={a} />
    </>
  );
}
export function Visits({ user }) {
  const [filter, set] = useState(user.role === "DOCTOR" ? "today" : ""),
    a = useAction();
  return (
    <>
      <h1>{user.role === "DOCTOR" ? "Consultation queue" : "Appointments"}</h1>
      <label>
        Show
        <select value={filter} onChange={(e) => set(e.target.value)}>
          <option value="">All visits</option>
          <option value="today">Today</option>
          <option value="upcoming">Upcoming</option>
          <option value="past">Past</option>
        </select>
      </label>
      <Message a={a} />
      <List path={"visits?filter=" + filter} version={a.version}>
        {(v) => (
          <article key={v.id}>
            <div>
              <small>
                Visit #{v.id} · {v.appointment_date} · {v.slot_time.slice(0, 5)}{" "}
                IST
              </small>
              <h3>{user.role === "DOCTOR" ? v.patient : v.doctor}</h3>
              <p>
                {v.patient} · {v.reason}
              </p>
              <Badge>{v.status}</Badge>
            </div>
            <div className="actions">
              {v.status === "CONFIRMED" && user.role !== "DOCTOR" && (
                <>
                  <Link
                    to={
                      "/doctors/" +
                      v.doctor_id +
                      "?" +
                      new URLSearchParams({ visit: v.id, reason: v.reason })
                    }
                  >
                    Reschedule
                  </Link>
                  <button
                    onClick={() =>
                      a.run(
                        () =>
                          api("visits/" + v.id, "PATCH", {
                            status: "CANCELLED",
                          }),
                        "Visit cancelled",
                      )
                    }
                  >
                    Cancel
                  </button>
                </>
              )}
              {v.status === "CONFIRMED" &&
                user.role !== "PATIENT" &&
                ["COMPLETED", "NO_SHOW"].map((s) => (
                  <button
                    key={s}
                    onClick={() =>
                      a.run(() => api("visits/" + v.id, "PATCH", { status: s }))
                    }
                  >
                    {s === "COMPLETED" ? "Complete" : "No-show"}
                  </button>
                ))}
              {v.status === "COMPLETED" && (
                <Link to={"/prescriptions?visit=" + v.id}>
                  {user.role === "PATIENT"
                    ? "View prescription"
                    : "Open prescription"}
                </Link>
              )}
            </div>
          </article>
        )}
      </List>
    </>
  );
}
