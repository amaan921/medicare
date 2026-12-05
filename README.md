# MediCare

A four-role outpatient clinic and pharmacy application. A patient books a consultation, a doctor records the visit and prescription, and the patient orders medicines from the clinic pharmacy.

![Admin clinic overview](docs/clinic-overview.png)
![Patient booking confirmation](docs/booking.png)

## Stack and folders

Tested with Node.js 24, React 19, React Router 7, Vite 7, Express 5 and PostgreSQL 17. SQL queries use node-postgres. Dependencies are pinned in the root lockfile.

| Directory | Contents |
| --- | --- |
| frontend/src | Role navigation, forms, doctor profiles, booking, prescription editor, checkout and dashboards |
| backend | Express routers for accounts, visits, pharmacy, labs and reporting. Shared database and authentication helpers live in core.js |
| database | Schema, relative-date demo seeds and a restorable PostgreSQL dump |
| docs | API map, relationship diagram, screenshots and a repeatable workflow test |

## Run locally

Install Node 24 and PostgreSQL 17 with its command-line tools. Start PostgreSQL and use a local role with permission to create a database. From the repository root:

```sh
npm ci
createdb medicare
psql -X -v ON_ERROR_STOP=1 -d medicare -f database/medicare_dump.sql
cp backend/.env.example backend/.env
```

Set DATABASE_URL in backend/.env to your local database connection, for example `postgresql://localhost/medicare` for a matching local role. For a password-authenticated role, include the username and password in the connection URL. Set JWT_SECRET to a fresh value from `openssl rand -hex 32`.

```sh
npm run api
```

Open a second terminal in the repository root:

```sh
npm run dev
```

Open http://localhost:5173. Vite forwards /api requests to port 4000. To build the frontend, run `npm run build`. If you change the API port, also update the proxy in frontend/vite.config.js.

### Demo accounts

| Role | Account | Start here |
| --- | --- | --- |
| Patient | priya@medicare.in | Find doctors |
| Doctor | dr.rao@medicare.in | Appointments → Today |
| Pharmacist | pharma@medicare.in | Pharmacy and Orders |
| Admin | admin@medicare.in | Clinic overview and People |

Use the role passwords supplied privately with the assessment. Select the corresponding role on the sign-in screen. Public registration creates a patient. An admin creates other doctor, patient and pharmacist accounts under People.

### Demo dates

The dump preserves the actual dates of its seed records. Slot availability always uses the live clinic clock in Asia/Kolkata. For a fresh demonstration on a later day, create **another empty database** and load the schema and relative-date seed instead:

```sh
createdb medicare_demo
psql -X -v ON_ERROR_STOP=1 -d medicare_demo -f database/schema.sql -f database/seed.sql
```

Point DATABASE_URL at medicare_demo and restart the API. Select a doctor working that day for a same-day booking. After closing time, show a future booking and use a seeded confirmed visit to demonstrate completion. The seed contains 12 accounts, 5 specialties, 12 visits, 15 medicines, 6 tests and 3 prescriptions.

## Features and design choices

- Search names, specialties and symptom keywords. Filter fees, experience, rating and date. Results and management lists are paginated.
- Clinics use fixed 30-minute slots. PostgreSQL generates the slots from opening hours and the weekly off day. Partial unique indexes protect both doctor and patient schedules during concurrent writes. Cancellation releases the slot and retains history.
- A doctor can complete a visit on its scheduled day or later. Only a completed visit can receive a prescription. Patient and doctor ownership is derived through the linked appointment. An edit replaces prescription items in a single transaction.
- Multi-item checkout locks medicine rows in ascending ID order, validates quantity and expiry, records the price, and commits the order and stock deductions together. Low-stock alerts start below 10 units.
- Visit fees and order item prices are captured at the time of booking and sale. Admin revenue combines completed visit fees with non-cancelled medicine orders. This is a simulated revenue measure.
- Patients can book tests and download a sample PDF after the admin releases the report. Doctors order tests from a visit's prescription editor. The patient and doctor scopes also apply to downloads.
- Deactivating an account invalidates its existing sessions. An inactive doctor disappears from search. Prior visits remain visible to patients and admins. The admin can cancel a future visit and book another doctor. Archiving medicine preserves existing prescriptions and order history.
- A department count measures distinct patients with a non-cancelled visit in that specialty. One patient may count in multiple specialties. The admin can export appointments to CSV.

## Verification

To repeat the integration checks, start a separate API against a newly restored **disposable** demo database. The test creates bookings, writes a prescription, consumes demo stock and advances a lab report. Set PATIENT_PASSWORD, DOCTOR_PASSWORD, ADMIN_PASSWORD and PHARMACIST_PASSWORD to the private demo passwords in your shell.

```sh
DISPOSABLE_DB=yes TEST_API=http://localhost:4000/api node docs/check-workflow.mjs
```

The suite checks JWT access, role permissions, cross-patient visibility, competing bookings, cancellation and rebooking, atomic multi-item checkout, a competing order for the final stock, expiry rejection, revenue changes and report ownership.

## Limitations

Single clinic, single time zone, half-hour visits, simulated pharmacy revenue, sample lab PDFs, seeded ratings and manual password recovery. Dashboards refresh on navigation or reload. This assessment uses fictional records and demo accounts. Use an isolated local database for evaluation.

