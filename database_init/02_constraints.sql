-- BOOKINGS
ALTER TABLE bookings
  ADD CONSTRAINT fk_bookings_clinic_id_clinics_id FOREIGN KEY (clinic_id) REFERENCES public.clinics(id),
  ADD CONSTRAINT fk_bookings_doctor_id_doctors_id FOREIGN KEY (doctor_id) REFERENCES public.doctors(id),
  ADD CONSTRAINT fk_bookings_service_id_services_id FOREIGN KEY (service_id) REFERENCES public.services(id),
  ADD CONSTRAINT bookings_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id),
  ADD CONSTRAINT bookings_assigned_by_fkey FOREIGN KEY (assigned_by) REFERENCES public.users(id);

-- DOCTORS
ALTER TABLE doctors
  ADD CONSTRAINT fk_doctors_clinic_id_clinics_id FOREIGN KEY (clinic_id) REFERENCES public.clinics(id),
  ADD CONSTRAINT doctors_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id);

-- DOCTOR SERVICES
ALTER TABLE doctor_services
  ADD CONSTRAINT doctor_services_doctor_id_fkey FOREIGN KEY (doctor_id) REFERENCES public.doctors(id),
  ADD CONSTRAINT doctor_services_service_id_fkey FOREIGN KEY (service_id) REFERENCES public.services(id);

-- DOCTOR SCHEDULES
ALTER TABLE doctor_schedules
  ADD CONSTRAINT fk_doctor_schedules_doctor_id_doctors_id FOREIGN KEY (doctor_id) REFERENCES public.doctors(id);

-- EXAMINATION SESSIONS
ALTER TABLE examination_sessions
  ADD CONSTRAINT examination_sessions_patient_id_fkey FOREIGN KEY (patient_id) REFERENCES public.users(id),
  ADD CONSTRAINT examination_sessions_booking_id_fkey FOREIGN KEY (booking_id) REFERENCES public.bookings(id);

-- MEDICAL RECORDS
ALTER TABLE medical_records
  ADD CONSTRAINT fk_medical_records_booking_id_bookings_id FOREIGN KEY (booking_id) REFERENCES public.bookings(id),
  ADD CONSTRAINT medical_records_session_id_fkey FOREIGN KEY (session_id) REFERENCES public.examination_sessions(id);

-- PAYMENTS
ALTER TABLE payments
  ADD CONSTRAINT fk_payments_booking_id_bookings_id FOREIGN KEY (booking_id) REFERENCES public.bookings(id),
  ADD CONSTRAINT payments_cashier_id_fkey FOREIGN KEY (cashier_id) REFERENCES public.users(id);

-- COMPARISON RECORDS
ALTER TABLE comparison_records
  ADD CONSTRAINT comparison_records_session_id_fkey FOREIGN KEY (session_id) REFERENCES public.examination_sessions(id),
  ADD CONSTRAINT comparison_records_medical_record_id_fkey FOREIGN KEY (medical_record_id) REFERENCES public.medical_records(id);
