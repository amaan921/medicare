import React, { useState } from "react";
import { createRoot } from "react-dom/client";
import {
  BrowserRouter,
  Routes,
  Route,
  NavLink,
  Link,
  Navigate,
} from "react-router-dom";
import { api, Field, Form, Message, useAction, label } from "./shared";
import { Doctors, Booking, Visits } from "./Visits";
import { Prescriptions, Pharmacy, Orders } from "./Pharmacy";
import { Dashboard, Users, Profile, Labs } from "./Workspace";
import "./style.css";
function Login({ enter }) {
  const [register, set] = useState(false),
    [role, pick] = useState("PATIENT"),
    a = useAction();
  return (
    <main className="login">
      <aside>
        <div className="brand">
          <b>✚</b> MediCare
        </div>
        <div>
          <small>Hospital & pharmacy</small>
          <h1>Care, from booking to follow-up.</h1>
        </div>
      </aside>
      <section>
        <h2>{register ? "Create patient account" : "Welcome back"}</h2>
        {!register && (
          <div className="roles">
            {["PATIENT", "DOCTOR", "PHARMACIST", "ADMIN"].map((r) => (
              <button
                className={role === r ? "selected" : "secondary"}
                key={r}
                onClick={() => pick(r)}
              >
                {label(r)}
              </button>
            ))}
          </div>
        )}
        <Form
          busy={a.busy}
          submit={register ? "Create account" : "Sign in"}
          onSave={(f) =>
            a.run(async () => {
              const s = await api(register ? "register" : "login", "POST", f);
              if (!register && s.user.role !== role)
                throw Error("Choose the role assigned to your account");
              enter(s);
            })
          }
        >
          {register && (
            <>
              <Field name="name" required />
              <Field name="phone" required pattern="[0-9]{10}" />
            </>
          )}
          <Field name="email" type="email" required autoComplete="username" />
          <Field
            name="password"
            type="password"
            required
            minLength={6}
            autoComplete={register ? "new-password" : "current-password"}
          />
        </Form>
        <Message a={a} />
        {!register && (
          <details>
            <summary>Forgot password?</summary>
            <p>Contact the clinic administrator for account assistance.</p>
          </details>
        )}
        <button className="secondary" onClick={() => set(!register)}>
          {register ? "Return to sign in" : "Register as a patient"}
        </button>
      </section>
    </main>
  );
}
const modules = [
  ["", "Overview", Dashboard, "ALL"],
  ["doctors", "Find doctors", Doctors, "PATIENT ADMIN"],
  ["visits", "Appointments", Visits, "PATIENT DOCTOR ADMIN"],
  ["prescriptions", "Prescriptions", Prescriptions, "ALL"],
  ["pharmacy", "Pharmacy", Pharmacy, "PATIENT PHARMACIST ADMIN"],
  ["orders", "Orders", Orders, "PATIENT PHARMACIST ADMIN"],
  ["labs", "Lab services", Labs, "PATIENT DOCTOR ADMIN"],
  ["users", "People", Users, "ADMIN"],
  ["profile", "Profile", Profile, "ALL"],
];
function App() {
  const [user, set] = useState(() => JSON.parse(sessionStorage.user || "null"));
  function logout() {
    sessionStorage.clear();
    set(null);
    history.replaceState(null, "", "/");
  }
  if (!user)
    return (
      <Login
        enter={(s) => {
          sessionStorage.token = s.token;
          sessionStorage.user = JSON.stringify(s.user);
          history.replaceState(null, "", "/");
          set(s.user);
          window.location.assign("/");
        }}
      />
    );
  const allowed = modules.filter(
    ([, , , roles]) => roles === "ALL" || roles.split(" ").includes(user.role),
  );
  return (
    <div className="shell">
      <aside>
        <div className="brand">
          <b>✚</b> MediCare
        </div>
        <small>Clinic workspace</small>
        <nav>
          {allowed.map(([url, title]) => (
            <NavLink end={!url} key={url} to={"/" + url}>
              {title}
            </NavLink>
          ))}
        </nav>
        <button className="logout" onClick={logout}>
          Sign out
        </button>
      </aside>
      <main>
        <header>
          <span>Hospital & pharmacy</span>
          <BadgeUser user={user} />
        </header>
        <Routes>
          {allowed.map(([url, title, Screen]) => (
            <Route
              key={url}
              path={"/" + url}
              element={<Screen user={user} logout={logout} />}
            />
          ))}
          {["PATIENT", "ADMIN"].includes(user.role) && (
            <Route path="/doctors/:id" element={<Booking user={user} />} />
          )}
          <Route
            path="*"
            element={
              <>
                <h1>Page unavailable</h1>
                <Link to="/">Return to dashboard</Link>
              </>
            }
          />
        </Routes>
      </main>
    </div>
  );
}
function BadgeUser({ user }) {
  return (
    <span>
      {user.name} · {label(user.role)}
    </span>
  );
}
createRoot(document.getElementById("root")).render(
  <BrowserRouter>
    <App />
  </BrowserRouter>,
);
