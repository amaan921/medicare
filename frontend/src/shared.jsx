import React, { useEffect, useState } from "react";
export const today = () =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
export const label = (s) => s.replaceAll("_", " ").toLowerCase();
export const money = (v) => "₹" + Number(v).toLocaleString("en-IN");
export async function api(path, method = "GET", body) {
  const r = await fetch("/api/" + path, {
    method,
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + (sessionStorage.token || ""),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!r.ok) {
    const e = await r.json().catch(() => ({}));
    if (r.status === 401 && sessionStorage.token) {
      sessionStorage.clear();
      location.assign("/");
    }
    throw Error(e.error || "Request failed");
  }
  return /pdf|csv/.test(r.headers.get("content-type")) ? r.blob() : r.json();
}
export function useData(path, version = 0) {
  const [s, set] = useState({ busy: true });
  useEffect(() => {
    let live = true;
    set({ busy: true });
    if (path)
      api(path)
        .then((data) => live && set({ data }))
        .catch((e) => live && set({ error: e.message }));
    return () => {
      live = false;
    };
  }, [path, version]);
  return s;
}
export function State({ s, children }) {
  if (s.error) return <p role="alert">{s.error}</p>;
  if (s.busy || s.data === undefined) return <p role="status">Loading…</p>;
  return children(s.data);
}
export function useAction() {
  const [version, refresh] = useState(0),
    [msg, set] = useState(""),
    [busy, working] = useState(false);
  async function run(fn, success = "Saved") {
    if (busy) return;
    working(true);
    set("");
    try {
      const result = await fn();
      set(typeof success === "function" ? success(result) : success);
      refresh((x) => x + 1);
      return result;
    } catch (e) {
      set(e.message);
    } finally {
      working(false);
    }
  }
  return { run, version, msg, busy };
}
export function Field({ name, title, type = "text", ...rest }) {
  return (
    <label>
      {title || label(name)}
      <input name={name} type={type} {...rest} />
    </label>
  );
}
export function Form({ onSave, children, submit = "Save", busy }) {
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSave(Object.fromEntries(new FormData(e.currentTarget)));
      }}
    >
      {children}
      <button disabled={busy}>{submit}</button>
    </form>
  );
}
export function Message({ a }) {
  return a.msg ? (
    <p className="notice" role="status">
      {a.msg}
    </p>
  ) : null;
}
export function List({ path, version, children, search = true }) {
  const [q, set] = useState(""),
    [p, go] = useState(1);
  useEffect(() => go(1), [path]);
  const s = useData(
    path +
      (path.includes("?") ? "&" : "?") +
      new URLSearchParams({ q, page: p }),
    version,
  );
  return (
    <>
      {search && (
        <input
          className="search"
          aria-label="Search records"
          placeholder="Search records…"
          value={q}
          onChange={(e) => {
            set(e.target.value);
            go(1);
          }}
        />
      )}
      <State s={s}>
        {(data) => (
          <>
            {data.length ? data.map(children) : <p>No matching records.</p>}
            <div className="pager">
              {p > 1 && <button onClick={() => go(p - 1)}>Previous</button>}
              {(p > 1 || data.length === 10) && <span>Page {p}</span>}
              {data.length === 10 && (
                <button onClick={() => go(p + 1)}>Next</button>
              )}
            </div>
          </>
        )}
      </State>
    </>
  );
}
export function Badge({ children }) {
  return <span className="badge">{label(children)}</span>;
}
