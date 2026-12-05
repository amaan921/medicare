CREATE TABLE users (
 id serial PRIMARY KEY, name text NOT NULL, email text UNIQUE NOT NULL CHECK(email=lower(email)),
 password_hash text NOT NULL, phone text NOT NULL DEFAULT '', address text NOT NULL DEFAULT '',
 role text NOT NULL CHECK(role IN ('ADMIN','DOCTOR','PATIENT','PHARMACIST')),
 is_active boolean NOT NULL DEFAULT true, token_version integer NOT NULL DEFAULT 0,
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
-- Profiles share their primary key with the user's account.
CREATE TABLE doctors (
 id integer PRIMARY KEY REFERENCES users, specialization text NOT NULL, qualifications text NOT NULL DEFAULT '',
 experience_years integer NOT NULL DEFAULT 0 CHECK(experience_years>=0), consultation_fee numeric(10,2) NOT NULL CHECK(consultation_fee>=0),
 rating numeric(2,1) NOT NULL DEFAULT 4 CHECK(rating BETWEEN 1 AND 5), bio text NOT NULL DEFAULT '', symptoms text NOT NULL DEFAULT '',
 opens time NOT NULL DEFAULT '08:00', closes time NOT NULL DEFAULT '20:00', off_day integer NOT NULL DEFAULT 0 CHECK(off_day BETWEEN 0 AND 6),
 is_available boolean NOT NULL DEFAULT true, CHECK(closes>opens)
);
CREATE INDEX doctor_specialty ON doctors(specialization);
CREATE TABLE patients (id integer PRIMARY KEY REFERENCES users, age integer CHECK(age BETWEEN 0 AND 130), gender text, blood_group text, allergies text, emergency_contact text);
CREATE TABLE appointments (
 id serial PRIMARY KEY, patient_id integer NOT NULL REFERENCES patients, doctor_id integer NOT NULL REFERENCES doctors,
 appointment_date date NOT NULL, slot_time time NOT NULL, reason text NOT NULL, fee numeric(10,2) NOT NULL,
 status text NOT NULL DEFAULT 'CONFIRMED' CHECK(status IN ('CONFIRMED','COMPLETED','NO_SHOW','CANCELLED')), created_at timestamptz DEFAULT now()
);
CREATE UNIQUE INDEX doctor_slot ON appointments(doctor_id,appointment_date,slot_time) WHERE status<>'CANCELLED';
CREATE UNIQUE INDEX patient_slot ON appointments(patient_id,appointment_date,slot_time) WHERE status<>'CANCELLED';
CREATE TABLE medicines (id serial PRIMARY KEY, name text UNIQUE NOT NULL, category text NOT NULL, description text DEFAULT '', price numeric(10,2) NOT NULL CHECK(price>=0), stock integer NOT NULL CHECK(stock>=0), expiry_date date NOT NULL, is_active boolean NOT NULL DEFAULT true);
CREATE TABLE prescriptions (id serial PRIMARY KEY, appointment_id integer UNIQUE NOT NULL REFERENCES appointments, notes text NOT NULL DEFAULT '', created_at timestamptz DEFAULT now());
CREATE TABLE prescription_items (id serial PRIMARY KEY, prescription_id integer NOT NULL REFERENCES prescriptions ON DELETE CASCADE, medicine_id integer NOT NULL REFERENCES medicines, dose text NOT NULL, frequency text NOT NULL, duration text NOT NULL, quantity integer NOT NULL CHECK(quantity>0), UNIQUE(prescription_id,medicine_id));
CREATE TABLE orders (id serial PRIMARY KEY, patient_id integer NOT NULL REFERENCES patients, prescription_id integer REFERENCES prescriptions, total_amount numeric(12,2) NOT NULL DEFAULT 0, status text NOT NULL DEFAULT 'PENDING' CHECK(status IN ('PENDING','DELIVERED','CANCELLED')), created_at timestamptz DEFAULT now());
CREATE TABLE order_items (order_id integer REFERENCES orders, medicine_id integer REFERENCES medicines, quantity integer NOT NULL CHECK(quantity>0), price numeric(10,2) NOT NULL, PRIMARY KEY(order_id,medicine_id));
CREATE TABLE lab_tests (id serial PRIMARY KEY, name text UNIQUE NOT NULL, description text, price numeric(10,2) NOT NULL CHECK(price>=0), turnaround_hours integer NOT NULL CHECK(turnaround_hours>0));
CREATE TABLE lab_bookings (id serial PRIMARY KEY, patient_id integer NOT NULL REFERENCES patients, lab_test_id integer NOT NULL REFERENCES lab_tests, appointment_id integer REFERENCES appointments, booking_date date NOT NULL, status text NOT NULL DEFAULT 'BOOKED' CHECK(status IN ('BOOKED','SAMPLE_COLLECTED','REPORT_READY')));
CREATE VIEW visits AS SELECT a.*,p.name AS patient,d.name AS doctor,s.specialization FROM appointments a JOIN users p ON p.id=a.patient_id JOIN users d ON d.id=a.doctor_id JOIN doctors s ON s.id=d.id;
CREATE FUNCTION clinic_slots(doc integer, day date) RETURNS TABLE(slot time, available boolean)
LANGUAGE sql STABLE AS $$
 SELECT t::time, t>localtimestamp AND NOT EXISTS(SELECT FROM appointments a WHERE a.doctor_id=doc AND a.appointment_date=day AND a.slot_time=t::time AND a.status<>'CANCELLED')
 FROM doctors d JOIN users u ON u.id=d.id CROSS JOIN LATERAL generate_series(day+d.opens,day+d.closes-interval '30 minutes',interval '30 minutes') t
 WHERE d.id=doc AND d.is_available AND u.is_active AND extract(dow FROM day)<>d.off_day ORDER BY t
$$;
