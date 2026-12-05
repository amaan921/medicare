--
-- PostgreSQL database dump
--

\restrict LXxVkOtzyQJAm4Uez58PgaTgoLRaQ4I6dChvQ3rtICAeE1tFLT4vpgAVc48Vtzz

-- Dumped from database version 17.5
-- Dumped by pg_dump version 17.12 (Debian 17.12-0+deb13u1)

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET transaction_timeout = 0;
SET client_encoding = 'SQL_ASCII';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

--
-- Name: clinic_slots(integer, date); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.clinic_slots(doc integer, day date) RETURNS TABLE(slot time without time zone, available boolean)
    LANGUAGE sql STABLE
    AS $$
 SELECT t::time, t>localtimestamp AND NOT EXISTS(SELECT FROM appointments a WHERE a.doctor_id=doc AND a.appointment_date=day AND a.slot_time=t::time AND a.status<>'CANCELLED')
 FROM doctors d JOIN users u ON u.id=d.id CROSS JOIN LATERAL generate_series(day+d.opens,day+d.closes-interval '30 minutes',interval '30 minutes') t
 WHERE d.id=doc AND d.is_available AND u.is_active AND extract(dow FROM day)<>d.off_day ORDER BY t
$$;


SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: appointments; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.appointments (
    id integer NOT NULL,
    patient_id integer NOT NULL,
    doctor_id integer NOT NULL,
    appointment_date date NOT NULL,
    slot_time time without time zone NOT NULL,
    reason text NOT NULL,
    fee numeric(10,2) NOT NULL,
    status text DEFAULT 'CONFIRMED'::text NOT NULL,
    created_at timestamp with time zone DEFAULT now(),
    CONSTRAINT appointments_status_check CHECK ((status = ANY (ARRAY['CONFIRMED'::text, 'COMPLETED'::text, 'NO_SHOW'::text, 'CANCELLED'::text])))
);


--
-- Name: appointments_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.appointments_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: appointments_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.appointments_id_seq OWNED BY public.appointments.id;


--
-- Name: doctors; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.doctors (
    id integer NOT NULL,
    specialization text NOT NULL,
    qualifications text DEFAULT ''::text NOT NULL,
    experience_years integer DEFAULT 0 NOT NULL,
    consultation_fee numeric(10,2) NOT NULL,
    rating numeric(2,1) DEFAULT 4 NOT NULL,
    bio text DEFAULT ''::text NOT NULL,
    symptoms text DEFAULT ''::text NOT NULL,
    opens time without time zone DEFAULT '08:00:00'::time without time zone NOT NULL,
    closes time without time zone DEFAULT '20:00:00'::time without time zone NOT NULL,
    off_day integer DEFAULT 0 NOT NULL,
    is_available boolean DEFAULT true NOT NULL,
    CONSTRAINT doctors_check CHECK ((closes > opens)),
    CONSTRAINT doctors_consultation_fee_check CHECK ((consultation_fee >= (0)::numeric)),
    CONSTRAINT doctors_experience_years_check CHECK ((experience_years >= 0)),
    CONSTRAINT doctors_off_day_check CHECK (((off_day >= 0) AND (off_day <= 6))),
    CONSTRAINT doctors_rating_check CHECK (((rating >= (1)::numeric) AND (rating <= (5)::numeric)))
);


--
-- Name: lab_bookings; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.lab_bookings (
    id integer NOT NULL,
    patient_id integer NOT NULL,
    lab_test_id integer NOT NULL,
    appointment_id integer,
    booking_date date NOT NULL,
    status text DEFAULT 'BOOKED'::text NOT NULL,
    CONSTRAINT lab_bookings_status_check CHECK ((status = ANY (ARRAY['BOOKED'::text, 'SAMPLE_COLLECTED'::text, 'REPORT_READY'::text])))
);


--
-- Name: lab_bookings_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.lab_bookings_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: lab_bookings_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.lab_bookings_id_seq OWNED BY public.lab_bookings.id;


--
-- Name: lab_tests; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.lab_tests (
    id integer NOT NULL,
    name text NOT NULL,
    description text,
    price numeric(10,2) NOT NULL,
    turnaround_hours integer NOT NULL,
    CONSTRAINT lab_tests_price_check CHECK ((price >= (0)::numeric)),
    CONSTRAINT lab_tests_turnaround_hours_check CHECK ((turnaround_hours > 0))
);


--
-- Name: lab_tests_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.lab_tests_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: lab_tests_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.lab_tests_id_seq OWNED BY public.lab_tests.id;


--
-- Name: medicines; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.medicines (
    id integer NOT NULL,
    name text NOT NULL,
    category text NOT NULL,
    description text DEFAULT ''::text,
    price numeric(10,2) NOT NULL,
    stock integer NOT NULL,
    expiry_date date NOT NULL,
    is_active boolean DEFAULT true NOT NULL,
    CONSTRAINT medicines_price_check CHECK ((price >= (0)::numeric)),
    CONSTRAINT medicines_stock_check CHECK ((stock >= 0))
);


--
-- Name: medicines_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.medicines_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: medicines_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.medicines_id_seq OWNED BY public.medicines.id;


--
-- Name: order_items; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.order_items (
    order_id integer NOT NULL,
    medicine_id integer NOT NULL,
    quantity integer NOT NULL,
    price numeric(10,2) NOT NULL,
    CONSTRAINT order_items_quantity_check CHECK ((quantity > 0))
);


--
-- Name: orders; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.orders (
    id integer NOT NULL,
    patient_id integer NOT NULL,
    prescription_id integer,
    total_amount numeric(12,2) DEFAULT 0 NOT NULL,
    status text DEFAULT 'PENDING'::text NOT NULL,
    created_at timestamp with time zone DEFAULT now(),
    CONSTRAINT orders_status_check CHECK ((status = ANY (ARRAY['PENDING'::text, 'DELIVERED'::text, 'CANCELLED'::text])))
);


--
-- Name: orders_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.orders_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: orders_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.orders_id_seq OWNED BY public.orders.id;


--
-- Name: patients; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.patients (
    id integer NOT NULL,
    age integer,
    gender text,
    blood_group text,
    allergies text,
    emergency_contact text,
    CONSTRAINT patients_age_check CHECK (((age >= 0) AND (age <= 130)))
);


--
-- Name: prescription_items; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.prescription_items (
    id integer NOT NULL,
    prescription_id integer NOT NULL,
    medicine_id integer NOT NULL,
    dose text NOT NULL,
    frequency text NOT NULL,
    duration text NOT NULL,
    quantity integer NOT NULL,
    CONSTRAINT prescription_items_quantity_check CHECK ((quantity > 0))
);


--
-- Name: prescription_items_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.prescription_items_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: prescription_items_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.prescription_items_id_seq OWNED BY public.prescription_items.id;


--
-- Name: prescriptions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.prescriptions (
    id integer NOT NULL,
    appointment_id integer NOT NULL,
    notes text DEFAULT ''::text NOT NULL,
    created_at timestamp with time zone DEFAULT now()
);


--
-- Name: prescriptions_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.prescriptions_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: prescriptions_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.prescriptions_id_seq OWNED BY public.prescriptions.id;


--
-- Name: users; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.users (
    id integer NOT NULL,
    name text NOT NULL,
    email text NOT NULL,
    password_hash text NOT NULL,
    phone text DEFAULT ''::text NOT NULL,
    address text DEFAULT ''::text NOT NULL,
    role text NOT NULL,
    is_active boolean DEFAULT true NOT NULL,
    token_version integer DEFAULT 0 NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT users_email_check CHECK ((email = lower(email))),
    CONSTRAINT users_role_check CHECK ((role = ANY (ARRAY['ADMIN'::text, 'DOCTOR'::text, 'PATIENT'::text, 'PHARMACIST'::text])))
);


--
-- Name: users_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.users_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: users_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.users_id_seq OWNED BY public.users.id;


--
-- Name: visits; Type: VIEW; Schema: public; Owner: -
--

CREATE VIEW public.visits AS
 SELECT a.id,
    a.patient_id,
    a.doctor_id,
    a.appointment_date,
    a.slot_time,
    a.reason,
    a.fee,
    a.status,
    a.created_at,
    p.name AS patient,
    d.name AS doctor,
    s.specialization
   FROM (((public.appointments a
     JOIN public.users p ON ((p.id = a.patient_id)))
     JOIN public.users d ON ((d.id = a.doctor_id)))
     JOIN public.doctors s ON ((s.id = d.id)));


--
-- Name: appointments id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.appointments ALTER COLUMN id SET DEFAULT nextval('public.appointments_id_seq'::regclass);


--
-- Name: lab_bookings id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.lab_bookings ALTER COLUMN id SET DEFAULT nextval('public.lab_bookings_id_seq'::regclass);


--
-- Name: lab_tests id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.lab_tests ALTER COLUMN id SET DEFAULT nextval('public.lab_tests_id_seq'::regclass);


--
-- Name: medicines id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.medicines ALTER COLUMN id SET DEFAULT nextval('public.medicines_id_seq'::regclass);


--
-- Name: orders id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.orders ALTER COLUMN id SET DEFAULT nextval('public.orders_id_seq'::regclass);


--
-- Name: prescription_items id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.prescription_items ALTER COLUMN id SET DEFAULT nextval('public.prescription_items_id_seq'::regclass);


--
-- Name: prescriptions id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.prescriptions ALTER COLUMN id SET DEFAULT nextval('public.prescriptions_id_seq'::regclass);


--
-- Name: users id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.users ALTER COLUMN id SET DEFAULT nextval('public.users_id_seq'::regclass);


--
-- Data for Name: appointments; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.appointments (id, patient_id, doctor_id, appointment_date, slot_time, reason, fee, status, created_at) FROM stdin;
1	7	2	2026-11-30	14:00:00	Routine follow-up	800.00	COMPLETED	2026-12-05 07:17:26.667705+00
2	7	2	2026-12-03	11:30:00	Routine follow-up	800.00	COMPLETED	2026-12-05 07:17:26.667705+00
3	7	2	2026-12-05	09:00:00	Routine follow-up	800.00	CONFIRMED	2026-12-05 07:17:26.667705+00
4	8	3	2026-11-30	14:30:00	Routine follow-up	650.00	COMPLETED	2026-12-05 07:17:26.667705+00
5	8	3	2026-12-02	12:00:00	Routine follow-up	650.00	COMPLETED	2026-12-05 07:17:26.667705+00
6	8	3	2026-12-05	09:30:00	Routine follow-up	650.00	CONFIRMED	2026-12-05 07:17:26.667705+00
7	9	4	2026-12-02	12:30:00	Routine follow-up	550.00	COMPLETED	2026-12-05 07:17:26.667705+00
8	9	4	2026-12-04	10:00:00	Routine follow-up	550.00	COMPLETED	2026-12-05 07:17:26.667705+00
9	10	5	2026-12-01	13:00:00	Routine follow-up	750.00	COMPLETED	2026-12-05 07:17:26.667705+00
10	10	5	2026-12-04	10:30:00	Routine follow-up	750.00	CANCELLED	2026-12-05 07:17:26.667705+00
11	11	6	2026-12-01	13:30:00	Routine follow-up	400.00	COMPLETED	2026-12-05 07:17:26.667705+00
12	11	6	2026-12-03	11:00:00	Routine follow-up	400.00	NO_SHOW	2026-12-05 07:17:26.667705+00
\.


--
-- Data for Name: doctors; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.doctors (id, specialization, qualifications, experience_years, consultation_fee, rating, bio, symptoms, opens, closes, off_day, is_available) FROM stdin;
2	Cardiology	MD, DM	12	800.00	4.8	Adult cardiology and outpatient follow-up.	heart chest palpitations cardiologist	08:00:00	20:00:00	0	t
3	Dermatology	MD	8	650.00	4.7	Skin health and dermatology consultations.	rash skin itching dermatologist	08:00:00	20:00:00	1	t
4	Paediatrics	MD	9	550.00	4.6	Paediatric outpatient care.	child pediatrician paediatrician	08:00:00	20:00:00	2	t
5	Orthopaedics	MS	14	750.00	4.9	Joint and mobility consultations.	joint knee bone orthopedic	08:00:00	20:00:00	3	t
6	General Medicine	MBBS, MD	7	400.00	4.5	General physician and primary care.	fever cough general physician	08:00:00	20:00:00	4	t
\.


--
-- Data for Name: lab_bookings; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.lab_bookings (id, patient_id, lab_test_id, appointment_id, booking_date, status) FROM stdin;
\.


--
-- Data for Name: lab_tests; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.lab_tests (id, name, description, price, turnaround_hours) FROM stdin;
1	CBC	\N	300.00	12
2	Lipid profile	\N	650.00	24
3	HbA1c	\N	500.00	24
4	Liver function	\N	700.00	24
5	Thyroid panel	\N	800.00	48
6	Vitamin D	\N	1100.00	48
\.


--
-- Data for Name: medicines; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.medicines (id, name, category, description, price, stock, expiry_date, is_active) FROM stdin;
1	Paracetamol	Tablet		5.00	100	2027-12-05	t
2	Cetirizine	Tablet		4.00	50	2027-10-01	t
3	Vitamin C	Tablet		6.00	35	2027-11-30	t
4	Saline spray	Spray		75.00	8	2027-09-01	t
5	Zinc	Tablet		3.00	0	2027-08-02	t
6	Omeprazole	Capsule		9.00	40	2027-08-22	t
7	Oral rehydration salts	Sachet		20.00	45	2027-11-30	t
8	Vitamin D	Capsule		16.00	12	2027-08-12	t
9	Iron	Tablet		5.00	60	2027-08-02	t
10	Calcium	Tablet		8.00	75	2027-10-11	t
11	Antacid	Suspension		45.00	20	2027-08-22	t
12	Emollient	Cream		55.00	12	2027-11-10	t
13	Lubricating drops	Drops		65.00	11	2027-06-03	t
14	B-complex	Tablet		6.00	4	2026-12-04	t
15	Saline rinse	Solution		45.00	18	2027-07-13	t
\.


--
-- Data for Name: order_items; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.order_items (order_id, medicine_id, quantity, price) FROM stdin;
\.


--
-- Data for Name: orders; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.orders (id, patient_id, prescription_id, total_amount, status, created_at) FROM stdin;
\.


--
-- Data for Name: patients; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.patients (id, age, gender, blood_group, allergies, emergency_contact) FROM stdin;
7	\N	\N	\N	\N	\N
8	\N	\N	\N	\N	\N
9	\N	\N	\N	\N	\N
10	\N	\N	\N	\N	\N
11	\N	\N	\N	\N	\N
\.


--
-- Data for Name: prescription_items; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.prescription_items (id, prescription_id, medicine_id, dose, frequency, duration, quantity) FROM stdin;
1	1	1	Demo dose	Demo frequency	Demo duration	2
2	2	1	Demo dose	Demo frequency	Demo duration	2
3	3	1	Demo dose	Demo frequency	Demo duration	2
4	1	2	Demo dose	Demo frequency	Demo duration	2
5	2	2	Demo dose	Demo frequency	Demo duration	2
6	3	2	Demo dose	Demo frequency	Demo duration	2
\.


--
-- Data for Name: prescriptions; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.prescriptions (id, appointment_id, notes, created_at) FROM stdin;
1	11	Demonstration record for follow-up.	2026-12-05 07:17:26.670334+00
2	9	Demonstration record for follow-up.	2026-12-05 07:17:26.670334+00
3	8	Demonstration record for follow-up.	2026-12-05 07:17:26.670334+00
\.


--
-- Data for Name: users; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.users (id, name, email, password_hash, phone, address, role, is_active, token_version, created_at, updated_at) FROM stdin;
1	Clinic Admin	admin@medicare.in	$2b$10$W1GHWTVNpT6d3lX5PdR2Ku27tUz4pE7rGyHNCPqWGCyrKxcENgdHm			ADMIN	t	0	2026-12-05 07:17:26.663342+00	2026-12-05 07:17:26.663342+00
2	Dr. Ananya Rao	dr.rao@medicare.in	$2b$10$7Wi3W7HUNipT5HABODrOleTRh8H89ZBrOVNYX0CrPbJ2njSt3.y7u			DOCTOR	t	0	2026-12-05 07:17:26.663342+00	2026-12-05 07:17:26.663342+00
3	Dr. Veer Shah	dr.shah@medicare.in	$2b$10$7Wi3W7HUNipT5HABODrOleTRh8H89ZBrOVNYX0CrPbJ2njSt3.y7u			DOCTOR	t	0	2026-12-05 07:17:26.663342+00	2026-12-05 07:17:26.663342+00
4	Dr. Sara Ali	dr.ali@medicare.in	$2b$10$7Wi3W7HUNipT5HABODrOleTRh8H89ZBrOVNYX0CrPbJ2njSt3.y7u			DOCTOR	t	0	2026-12-05 07:17:26.663342+00	2026-12-05 07:17:26.663342+00
5	Dr. Ravi Sen	dr.sen@medicare.in	$2b$10$7Wi3W7HUNipT5HABODrOleTRh8H89ZBrOVNYX0CrPbJ2njSt3.y7u			DOCTOR	t	0	2026-12-05 07:17:26.663342+00	2026-12-05 07:17:26.663342+00
6	Dr. Maya Das	dr.das@medicare.in	$2b$10$7Wi3W7HUNipT5HABODrOleTRh8H89ZBrOVNYX0CrPbJ2njSt3.y7u			DOCTOR	t	0	2026-12-05 07:17:26.663342+00	2026-12-05 07:17:26.663342+00
7	Priya Mehta	priya@medicare.in	$2b$10$OFGO0TnAoOkNJvb15oY/1ej84wzMPCN3q6/swLd3O6x02hdQNvUFS			PATIENT	t	0	2026-12-05 07:17:26.663342+00	2026-12-05 07:17:26.663342+00
8	Arun Roy	arun@medicare.in	$2b$10$OFGO0TnAoOkNJvb15oY/1ej84wzMPCN3q6/swLd3O6x02hdQNvUFS			PATIENT	t	0	2026-12-05 07:17:26.663342+00	2026-12-05 07:17:26.663342+00
9	Ria Paul	ria@medicare.in	$2b$10$OFGO0TnAoOkNJvb15oY/1ej84wzMPCN3q6/swLd3O6x02hdQNvUFS			PATIENT	t	0	2026-12-05 07:17:26.663342+00	2026-12-05 07:17:26.663342+00
10	Isha Singh	isha@medicare.in	$2b$10$OFGO0TnAoOkNJvb15oY/1ej84wzMPCN3q6/swLd3O6x02hdQNvUFS			PATIENT	t	0	2026-12-05 07:17:26.663342+00	2026-12-05 07:17:26.663342+00
11	Dev Jain	dev@medicare.in	$2b$10$OFGO0TnAoOkNJvb15oY/1ej84wzMPCN3q6/swLd3O6x02hdQNvUFS			PATIENT	t	0	2026-12-05 07:17:26.663342+00	2026-12-05 07:17:26.663342+00
12	Pharmacy Desk	pharma@medicare.in	$2b$10$mWsIQQdTxxJUHfcgqWRbpej1vF9pQBDYviv0mcfCJUkKiaup6ZNE6			PHARMACIST	t	0	2026-12-05 07:17:26.663342+00	2026-12-05 07:17:26.663342+00
\.


--
-- Name: appointments_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.appointments_id_seq', 12, true);


--
-- Name: lab_bookings_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.lab_bookings_id_seq', 1, false);


--
-- Name: lab_tests_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.lab_tests_id_seq', 6, true);


--
-- Name: medicines_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.medicines_id_seq', 15, true);


--
-- Name: orders_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.orders_id_seq', 1, false);


--
-- Name: prescription_items_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.prescription_items_id_seq', 6, true);


--
-- Name: prescriptions_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.prescriptions_id_seq', 3, true);


--
-- Name: users_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.users_id_seq', 12, true);


--
-- Name: appointments appointments_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.appointments
    ADD CONSTRAINT appointments_pkey PRIMARY KEY (id);


--
-- Name: doctors doctors_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.doctors
    ADD CONSTRAINT doctors_pkey PRIMARY KEY (id);


--
-- Name: lab_bookings lab_bookings_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.lab_bookings
    ADD CONSTRAINT lab_bookings_pkey PRIMARY KEY (id);


--
-- Name: lab_tests lab_tests_name_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.lab_tests
    ADD CONSTRAINT lab_tests_name_key UNIQUE (name);


--
-- Name: lab_tests lab_tests_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.lab_tests
    ADD CONSTRAINT lab_tests_pkey PRIMARY KEY (id);


--
-- Name: medicines medicines_name_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.medicines
    ADD CONSTRAINT medicines_name_key UNIQUE (name);


--
-- Name: medicines medicines_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.medicines
    ADD CONSTRAINT medicines_pkey PRIMARY KEY (id);


--
-- Name: order_items order_items_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.order_items
    ADD CONSTRAINT order_items_pkey PRIMARY KEY (order_id, medicine_id);


--
-- Name: orders orders_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.orders
    ADD CONSTRAINT orders_pkey PRIMARY KEY (id);


--
-- Name: patients patients_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.patients
    ADD CONSTRAINT patients_pkey PRIMARY KEY (id);


--
-- Name: prescription_items prescription_items_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.prescription_items
    ADD CONSTRAINT prescription_items_pkey PRIMARY KEY (id);


--
-- Name: prescription_items prescription_items_prescription_id_medicine_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.prescription_items
    ADD CONSTRAINT prescription_items_prescription_id_medicine_id_key UNIQUE (prescription_id, medicine_id);


--
-- Name: prescriptions prescriptions_appointment_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.prescriptions
    ADD CONSTRAINT prescriptions_appointment_id_key UNIQUE (appointment_id);


--
-- Name: prescriptions prescriptions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.prescriptions
    ADD CONSTRAINT prescriptions_pkey PRIMARY KEY (id);


--
-- Name: users users_email_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_email_key UNIQUE (email);


--
-- Name: users users_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_pkey PRIMARY KEY (id);


--
-- Name: doctor_slot; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX doctor_slot ON public.appointments USING btree (doctor_id, appointment_date, slot_time) WHERE (status <> 'CANCELLED'::text);


--
-- Name: doctor_specialty; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX doctor_specialty ON public.doctors USING btree (specialization);


--
-- Name: patient_slot; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX patient_slot ON public.appointments USING btree (patient_id, appointment_date, slot_time) WHERE (status <> 'CANCELLED'::text);


--
-- Name: appointments appointments_doctor_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.appointments
    ADD CONSTRAINT appointments_doctor_id_fkey FOREIGN KEY (doctor_id) REFERENCES public.doctors(id);


--
-- Name: appointments appointments_patient_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.appointments
    ADD CONSTRAINT appointments_patient_id_fkey FOREIGN KEY (patient_id) REFERENCES public.patients(id);


--
-- Name: doctors doctors_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.doctors
    ADD CONSTRAINT doctors_id_fkey FOREIGN KEY (id) REFERENCES public.users(id);


--
-- Name: lab_bookings lab_bookings_appointment_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.lab_bookings
    ADD CONSTRAINT lab_bookings_appointment_id_fkey FOREIGN KEY (appointment_id) REFERENCES public.appointments(id);


--
-- Name: lab_bookings lab_bookings_lab_test_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.lab_bookings
    ADD CONSTRAINT lab_bookings_lab_test_id_fkey FOREIGN KEY (lab_test_id) REFERENCES public.lab_tests(id);


--
-- Name: lab_bookings lab_bookings_patient_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.lab_bookings
    ADD CONSTRAINT lab_bookings_patient_id_fkey FOREIGN KEY (patient_id) REFERENCES public.patients(id);


--
-- Name: order_items order_items_medicine_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.order_items
    ADD CONSTRAINT order_items_medicine_id_fkey FOREIGN KEY (medicine_id) REFERENCES public.medicines(id);


--
-- Name: order_items order_items_order_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.order_items
    ADD CONSTRAINT order_items_order_id_fkey FOREIGN KEY (order_id) REFERENCES public.orders(id);


--
-- Name: orders orders_patient_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.orders
    ADD CONSTRAINT orders_patient_id_fkey FOREIGN KEY (patient_id) REFERENCES public.patients(id);


--
-- Name: orders orders_prescription_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.orders
    ADD CONSTRAINT orders_prescription_id_fkey FOREIGN KEY (prescription_id) REFERENCES public.prescriptions(id);


--
-- Name: patients patients_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.patients
    ADD CONSTRAINT patients_id_fkey FOREIGN KEY (id) REFERENCES public.users(id);


--
-- Name: prescription_items prescription_items_medicine_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.prescription_items
    ADD CONSTRAINT prescription_items_medicine_id_fkey FOREIGN KEY (medicine_id) REFERENCES public.medicines(id);


--
-- Name: prescription_items prescription_items_prescription_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.prescription_items
    ADD CONSTRAINT prescription_items_prescription_id_fkey FOREIGN KEY (prescription_id) REFERENCES public.prescriptions(id) ON DELETE CASCADE;


--
-- Name: prescriptions prescriptions_appointment_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.prescriptions
    ADD CONSTRAINT prescriptions_appointment_id_fkey FOREIGN KEY (appointment_id) REFERENCES public.appointments(id);


--
-- PostgreSQL database dump complete
--

\unrestrict LXxVkOtzyQJAm4Uez58PgaTgoLRaQ4I6dChvQ3rtICAeE1tFLT4vpgAVc48Vtzz

