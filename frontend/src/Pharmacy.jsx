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
  Badge,
} from "./shared";
function InventoryForm({ m = {}, a, done }) {
  return (
    <Form
      onSave={(f) =>
        a.run(async () => {
          await api(
            "medicines" + (m.id ? "/" + m.id : ""),
            m.id ? "PUT" : "POST",
            { ...f, previous_stock: m.stock },
          );
          done();
        })
      }
      busy={a.busy}
    >
      {["name", "category", "price", "stock", "expiry_date"].map((n) => (
        <Field
          key={n}
          name={n}
          type={
            n === "expiry_date"
              ? "date"
              : ["price", "stock"].includes(n)
                ? "number"
                : "text"
          }
          min="0"
          step={n === "price" ? ".01" : undefined}
          defaultValue={m[n]}
          required
        />
      ))}
    </Form>
  );
}
export function Pharmacy({ user }) {
  const [params] = useSearchParams(),
    rx = params.get("visit"),
    a = useAction(),
    [cart, setCart] = useState([]),
    [source, sourceSet] = useState(null),
    [edit, setEdit] = useState(null);
  const staff = ["ADMIN", "PHARMACIST"].includes(user.role);
  const prescription = useData(rx ? "prescriptions?visit=" + rx : null);
  function add(m) {
    setCart((c) =>
      c.some((i) => i.medicine_id === m.id)
        ? c.map((i) =>
            i.medicine_id === m.id ? { ...i, quantity: i.quantity + 1 } : i,
          )
        : [...c, { medicine_id: m.id, name: m.name, quantity: 1 }],
    );
  }
  return (
    <>
      <h1>{staff ? "Pharmacy inventory" : "Order medicines"}</h1>
      <Message a={a} />
      {staff && <button onClick={() => setEdit({})}>Add medicine</button>}
      {edit && (
        <section key={edit.id || "new"}>
          <InventoryForm m={edit} a={a} done={() => setEdit(null)} />
          <button className="secondary" onClick={() => setEdit(null)}>
            Close editor
          </button>
        </section>
      )}
      {rx && (
        <State s={prescription}>
          {(data) =>
            data[0] ? (
              <button
                onClick={() => {
                  sourceSet(data[0].id);
                  setCart(data[0].items);
                }}
              >
                Add prescription #{data[0].id} to cart
              </button>
            ) : (
              <p>Prescription unavailable.</p>
            )
          }
        </State>
      )}
      {user.role === "PATIENT" && cart.length > 0 && (
        <section>
          <h2>Your cart</h2>
          {cart.map((i) => (
            <div className="cartrow" key={i.medicine_id}>
              <label>
                {i.name}
                <input
                  type="number"
                  min="1"
                  value={i.quantity}
                  onChange={(e) =>
                    setCart((c) =>
                      c.map((x) =>
                        x === i
                          ? { ...x, quantity: Number(e.target.value) }
                          : x,
                      ),
                    )
                  }
                />
              </label>
              <button
                className="secondary"
                onClick={() => setCart((c) => c.filter((x) => x !== i))}
              >
                Remove
              </button>
            </div>
          ))}
          <button
            disabled={
              a.busy ||
              cart.some((i) => !Number.isInteger(i.quantity) || i.quantity < 1)
            }
            onClick={() =>
              a.run(
                async () => {
                  const o = await api("orders", "POST", {
                    items: cart,
                    prescription_id: source,
                  });
                  setCart([]);
                  sourceSet(null);
                  return o;
                },
                (o) => "Order #" + o.id + " placed · " + money(o.total_amount),
              )
            }
          >
            Checkout
          </button>
        </section>
      )}
      <List path="medicines" version={a.version}>
        {(m) => (
          <article key={m.id}>
            <div>
              <small>{m.category}</small>
              <h3>{m.name}</h3>
              <p>
                {money(m.price)} · {m.stock} in stock · Expires {m.expiry_date}
              </p>
              {m.stock < 10 && (
                <Badge>{m.stock ? "Low stock" : "Out of stock"}</Badge>
              )}
              {m.expired && <Badge>Expired</Badge>}
            </div>
            {staff ? (
              <div className="actions">
                <button
                  onClick={() => {
                    setEdit(m);
                    window.scrollTo(0, 0);
                  }}
                >
                  Edit
                </button>
                <button
                  className="secondary"
                  onClick={() =>
                    a.run(
                      () => api("medicines/" + m.id, "DELETE"),
                      "Medicine archived",
                    )
                  }
                >
                  Archive
                </button>
              </div>
            ) : (
              <button disabled={m.expired || !m.stock} onClick={() => add(m)}>
                Add to cart
              </button>
            )}
          </article>
        )}
      </List>
    </>
  );
}
export function Orders({ user }) {
  const a = useAction();
  return (
    <>
      <h1>Medicine orders</h1>
      <Message a={a} />
      <List path="orders" version={a.version}>
        {(o) => (
          <article key={o.id}>
            <div>
              <small>
                Order #{o.id} · {o.patient}
              </small>
              <h3>{money(o.total_amount)}</h3>
              <p>
                {o.items.map((i) => i.name + " × " + i.quantity).join(", ")}
              </p>
              <Badge>{o.status}</Badge>
            </div>
            {user.role !== "PATIENT" && o.status === "PENDING" && (
              <button
                onClick={() => a.run(() => api("orders/" + o.id, "PATCH"))}
              >
                Mark delivered
              </button>
            )}
          </article>
        )}
      </List>
    </>
  );
}
function RxEditor({ visit, rx, a }) {
  const [items, set] = useState(rx?.items || []),
    [query, search] = useState("");
  const meds = useData("medicines?q=" + encodeURIComponent(query));
  return (
    <section>
      <h2>Prescription for visit #{visit}</h2>
      <Field
        name="search"
        title="Find a medicine"
        value={query}
        onChange={(e) => search(e.target.value)}
      />
      <State s={meds}>
        {(ms) => (
          <select
            aria-label="Add medicine"
            value=""
            onChange={(e) => {
              const m = ms.find((m) => m.id === Number(e.target.value));
              if (m)
                set([
                  ...items,
                  {
                    medicine_id: m.id,
                    name: m.name,
                    quantity: 1,
                    dose: "",
                    frequency: "",
                    duration: "",
                  },
                ]);
            }}
          >
            <option value="">Choose medicine to add</option>
            {ms
              .filter((m) => !items.some((i) => i.medicine_id === m.id))
              .map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
          </select>
        )}
      </State>
      <Form
        submit="Save prescription"
        busy={!items.length || a.busy}
        onSave={(f) =>
          a.run(() =>
            api("visits/" + visit + "/prescription", "PUT", {
              notes: f.notes,
              items,
            }),
          )
        }
      >
        {items.map((i, index) => (
          <fieldset key={i.medicine_id}>
            <legend>{i.name}</legend>
            {["dose", "frequency", "duration", "quantity"].map((n) => (
              <Field
                key={n}
                name={n}
                required
                type={n === "quantity" ? "number" : "text"}
                min="1"
                value={i[n]}
                onChange={(e) =>
                  set(
                    items.map((item, k) =>
                      k === index ? { ...item, [n]: e.target.value } : item,
                    ),
                  )
                }
              />
            ))}
            <button
              type="button"
              className="secondary"
              onClick={() => set(items.filter((x) => x !== i))}
            >
              Remove
            </button>
          </fieldset>
        ))}
        <Field name="notes" title="Advice" defaultValue={rx?.notes} />
      </Form>
      <Link to={"/labs?visit=" + visit}>Order a lab test for this visit →</Link>
    </section>
  );
}
export function Prescriptions({ user }) {
  const [params] = useSearchParams(),
    visit = params.get("visit"),
    a = useAction(),
    s = useData(visit ? "prescriptions?visit=" + visit : null, a.version);
  return (
    <>
      <h1>Prescriptions</h1>
      <Message a={a} />
      {visit && ["DOCTOR", "ADMIN"].includes(user.role) && (
        <State s={s}>
          {(rs) => <RxEditor visit={visit} rx={rs[0]} a={a} />}
        </State>
      )}
      <List
        path={"prescriptions" + (visit ? "?visit=" + visit : "")}
        version={a.version}
      >
        {(r) => (
          <article key={r.id} className="rx">
            <div>
              <small>
                Prescription #{r.id} · Visit #{r.appointment_id}
              </small>
              <h3>{r.patient}</h3>
              <p>
                {r.doctor} · {r.appointment_date}
              </p>
              {r.items.map((i) => (
                <p key={i.medicine_id}>
                  <b>{i.name}</b> · {i.dose} · {i.frequency} · {i.duration} ·
                  Qty {i.quantity}
                </p>
              ))}
              <p>{r.notes}</p>
              <div className="actions">
                <button
                  onClick={(e) => {
                    const el = e.currentTarget.closest("article");
                    el.classList.add("printable");
                    window.print();
                    el.classList.remove("printable");
                  }}
                >
                  Print / save PDF
                </button>
                {user.role === "PATIENT" && (
                  <Link to={"/pharmacy?visit=" + r.appointment_id}>
                    Order medicines
                  </Link>
                )}
                {["ADMIN", "DOCTOR"].includes(user.role) && (
                  <Link to={"/prescriptions?visit=" + r.appointment_id}>
                    Edit
                  </Link>
                )}
              </div>
            </div>
          </article>
        )}
      </List>
    </>
  );
}
