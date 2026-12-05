SET TIME ZONE 'Asia/Kolkata';
INSERT INTO users(name,email,role,password_hash)
SELECT name, localpart || '@medicare.in', role,
 CASE role WHEN 'ADMIN' THEN '$2b$10$W1GHWTVNpT6d3lX5PdR2Ku27tUz4pE7rGyHNCPqWGCyrKxcENgdHm' WHEN 'PATIENT' THEN '$2b$10$OFGO0TnAoOkNJvb15oY/1ej84wzMPCN3q6/swLd3O6x02hdQNvUFS' WHEN 'DOCTOR' THEN '$2b$10$7Wi3W7HUNipT5HABODrOleTRh8H89ZBrOVNYX0CrPbJ2njSt3.y7u' ELSE '$2b$10$mWsIQQdTxxJUHfcgqWRbpej1vF9pQBDYviv0mcfCJUkKiaup6ZNE6' END
FROM (VALUES ('Clinic Admin','admin','ADMIN'),('Dr. Ananya Rao','dr.rao','DOCTOR'),('Dr. Veer Shah','dr.shah','DOCTOR'),('Dr. Sara Ali','dr.ali','DOCTOR'),('Dr. Ravi Sen','dr.sen','DOCTOR'),('Dr. Maya Das','dr.das','DOCTOR'),('Priya Mehta','priya','PATIENT'),('Arun Roy','arun','PATIENT'),('Ria Paul','ria','PATIENT'),('Isha Singh','isha','PATIENT'),('Dev Jain','dev','PATIENT'),('Pharmacy Desk','pharma','PHARMACIST')) AS x(name,localpart,role);
INSERT INTO doctors(id,specialization,qualifications,experience_years,consultation_fee,rating,bio,symptoms,off_day)
VALUES (2,'Cardiology','MD, DM',12,800,4.8,'Adult cardiology and outpatient follow-up.','heart chest palpitations cardiologist',0),
(3,'Dermatology','MD',8,650,4.7,'Skin health and dermatology consultations.','rash skin itching dermatologist',1),
(4,'Paediatrics','MD',9,550,4.6,'Paediatric outpatient care.','child pediatrician paediatrician',2),
(5,'Orthopaedics','MS',14,750,4.9,'Joint and mobility consultations.','joint knee bone orthopedic',3),
(6,'General Medicine','MBBS, MD',7,400,4.5,'General physician and primary care.','fever cough general physician',4);
INSERT INTO patients(id) SELECT id FROM users WHERE role='PATIENT';
INSERT INTO medicines(name,category,price,stock,expiry_date)
SELECT name, category, price, stock, current_date+days FROM (VALUES
('Paracetamol','Tablet',5,100,365),('Cetirizine','Tablet',4,50,300),('Vitamin C','Tablet',6,35,360),('Saline spray','Spray',75,8,270),('Zinc','Tablet',3,0,240),('Omeprazole','Capsule',9,40,260),('Oral rehydration salts','Sachet',20,45,360),('Vitamin D','Capsule',16,12,250),('Iron','Tablet',5,60,240),('Calcium','Tablet',8,75,310),('Antacid','Suspension',45,20,260),('Emollient','Cream',55,12,340),('Lubricating drops','Drops',65,11,180),('B-complex','Tablet',6,4,-1),('Saline rinse','Solution',45,18,220)) m(name,category,price,stock,days);
INSERT INTO lab_tests(name,price,turnaround_hours) VALUES ('CBC',300,12),('Lipid profile',650,24),('HbA1c',500,24),('Liver function',700,24),('Thyroid panel',800,48),('Vitamin D',1100,48);
INSERT INTO appointments(patient_id,doctor_id,appointment_date,slot_time,reason,status,fee)
SELECT 7+i%5,2+i%5,current_date-(i/2),time '09:00'+i*interval '30 minutes','Routine follow-up',CASE WHEN i=3 THEN 'CANCELLED' WHEN i=4 THEN 'NO_SHOW' WHEN i<2 THEN 'CONFIRMED' ELSE 'COMPLETED' END,d.consultation_fee
FROM generate_series(0,11) i JOIN doctors d ON d.id=2+i%5;
INSERT INTO prescriptions(appointment_id,notes) SELECT id,'Demonstration record for follow-up.' FROM appointments WHERE status='COMPLETED' ORDER BY id DESC LIMIT 3;
INSERT INTO prescription_items(prescription_id,medicine_id,dose,frequency,duration,quantity) SELECT p.id,m,'Demo dose','Demo frequency','Demo duration',2 FROM prescriptions p CROSS JOIN generate_series(1,2) m;
