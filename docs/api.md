# API and data model

Every route starts with /api. Register and login are public. Protected requests use an Authorization header with a Bearer JWT. Password changes invalidate previous tokens. The API returns JSON errors with an error field. Query values use positional SQL parameters. Doctor sort order is selected from an allowlist.

| Method and route | Who | Purpose |
| --- | --- | --- |
| POST /register, /login | Public | Create a patient, sign in |
| GET or PUT /profile, PUT /password | Signed-in user | Own account and role-specific profile |
| GET /dashboard | Signed-in user | Role-specific totals, alerts and recent activity |
| GET /doctors, /doctors/:id, /doctors/:id/slots?date=YYYY-MM-DD | Patient, admin | Search, details, live slots |
| GET /visits | Patient, doctor, admin | Scoped visits. filter accepts today, upcoming or past |
| POST /visits, PUT /visits/:id | Patient, admin | Book or reschedule |
| PATCH /visits/:id | Patient, doctor, admin | Cancel or mark Completed / No-show according to role |
| PUT /visits/:id/prescription | Assigned doctor, admin | Create or edit a completed visit's prescription |
| GET /prescriptions | All roles | Scoped by patient or doctor, optional visit filter |
| GET /medicines | All roles | Search active catalog |
| POST /medicines, PUT or DELETE /medicines/:id | Pharmacist, admin | Create, edit or archive inventory |
| POST /orders | Patient | Checkout with optional prescription_id and an items array |
| GET /orders, PATCH /orders/:id | Patient sees own, pharmacist and admin see all | View orders. Staff can mark a pending order delivered |
| GET /tests, GET or POST /labs | Patient, doctor, admin | Catalog and scoped lab bookings |
| PATCH /labs/:id | Admin | Advance one step from the supplied current status |
| GET /labs/:id/report | Authorized viewer | PDF for a released report |
| GET or POST /users, PUT /users/:id | Admin | Search, create, edit and deactivate accounts |
| GET /reports/appointments.csv | Admin | Download appointment report |

Lists accept page (starts at 1), limit (default 10, maximum 100) and q for case-insensitive search. The slots endpoint returns one clinic day's schedule. Dashboard datasets are bounded summaries.

Sample booking body:

```json
{"doctor_id":2,"date":"2027-01-04","time":"10:00","reason":"Follow-up visit"}
```

Use a future working date and an available slot from the live API. A patient ID comes from the signed-in account. An admin booking for someone else also supplies patient_id.

Sample checkout body:

```json
{"items":[{"medicine_id":1,"quantity":2},{"medicine_id":2,"quantity":1}]}
```

## Entity relationships

```mermaid
erDiagram
    USERS ||--o| DOCTORS : profiles
    USERS ||--o| PATIENTS : profiles
    DOCTORS ||--o{ APPOINTMENTS : sees
    PATIENTS ||--o{ APPOINTMENTS : books
    APPOINTMENTS ||--o| PRESCRIPTIONS : records
    PRESCRIPTIONS ||--|{ PRESCRIPTION_ITEMS : contains
    MEDICINES ||--o{ PRESCRIPTION_ITEMS : references
    PATIENTS ||--o{ ORDERS : places
    PRESCRIPTIONS o|--o{ ORDERS : supplies
    ORDERS ||--|{ ORDER_ITEMS : contains
    MEDICINES ||--o{ ORDER_ITEMS : references
    PATIENTS ||--o{ LAB_BOOKINGS : books
    LAB_TESTS ||--o{ LAB_BOOKINGS : selects
    APPOINTMENTS o|--o{ LAB_BOOKINGS : requests
```

