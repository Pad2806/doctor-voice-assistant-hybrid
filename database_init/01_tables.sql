CREATE TABLE public.bookings (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  user_id uuid,
  clinic_id uuid,
  service_id uuid,
  patient_name text NOT NULL,
  patient_phone text NOT NULL,
  gender text,
  age integer,
  symptoms text,
  booking_time timestamp without time zone NOT NULL,
  doctor_id uuid,
  assigned_by uuid,
  staff_note text,
  status character varying DEFAULT 'pending'::character varying,
  created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
  display_id text UNIQUE,
  address text,
  medical_history text,
  allergies text,
  blood_type character varying,
  updated_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT bookings_pkey PRIMARY KEY (id)
);
CREATE TABLE public.clinics (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  name text NOT NULL,
  address text,
  email text NOT NULL UNIQUE,
  phone text NOT NULL UNIQUE,
  image_url text,
  description text,
  created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT clinics_pkey PRIMARY KEY (id)
);
CREATE TABLE public.comparison_records (
  id uuid NOT NULL DEFAULT uuid_generate_v4(),
  timestamp timestamp without time zone NOT NULL DEFAULT now(),
  ai_results jsonb NOT NULL,
  doctor_results jsonb NOT NULL,
  comparison jsonb NOT NULL,
  match_score real NOT NULL,
  case_id text,
  session_id uuid,
  medical_record_id uuid,
  created_at timestamp without time zone NOT NULL DEFAULT now(),
  CONSTRAINT comparison_records_pkey PRIMARY KEY (id)
);
CREATE TABLE public.doctor_schedules (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  doctor_id uuid NOT NULL,
  date date NOT NULL,
  shift_name text,
  start_time time without time zone NOT NULL,
  end_time time without time zone NOT NULL,
  max_patients integer DEFAULT 10,
  is_available boolean DEFAULT true,
  created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT doctor_schedules_pkey PRIMARY KEY (id)
);
CREATE TABLE public.doctor_services (
  doctor_id uuid NOT NULL,
  service_id uuid NOT NULL,
  CONSTRAINT doctor_services_pkey PRIMARY KEY (doctor_id, service_id)
);
CREATE TABLE public.doctors (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  user_id uuid,
  clinic_id uuid,
  specialty text NOT NULL,
  degree text,
  price_per_slot integer,
  bio text,
  is_available boolean DEFAULT true,
  created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT doctors_pkey PRIMARY KEY (id)
);
CREATE TABLE public.examination_sessions (
  id uuid NOT NULL DEFAULT uuid_generate_v4(),
  patient_id uuid,
  appointment_id uuid,
  visit_number integer NOT NULL,
  chief_complaint text,
  visit_id character varying,
  status character varying NOT NULL DEFAULT 'active'::character varying,
  created_at timestamp without time zone NOT NULL DEFAULT now(),
  updated_at timestamp without time zone NOT NULL DEFAULT now(),
  booking_id uuid,
  CONSTRAINT examination_sessions_pkey PRIMARY KEY (id)
);
CREATE TABLE public.medical_records (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  booking_id uuid UNIQUE,
  diagnosis text NOT NULL,
  prescription text,
  doctor_notes text,
  created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
  session_id uuid,
  subjective text,
  objective text,
  assessment text,
  plan text,
  icd_codes jsonb,
  status character varying NOT NULL DEFAULT 'draft'::character varying,
  updated_at timestamp without time zone NOT NULL DEFAULT now(),
  CONSTRAINT medical_records_pkey PRIMARY KEY (id)
);
CREATE TABLE public.payments (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  booking_id uuid UNIQUE,
  amount integer NOT NULL,
  method character varying DEFAULT 'banking'::character varying,
  status character varying DEFAULT 'pending'::character varying,
  transaction_code text,
  cashier_id uuid,
  payment_date timestamp without time zone,
  created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT payments_pkey PRIMARY KEY (id)
);
CREATE TABLE public.services (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE,
  description text,
  price integer NOT NULL,
  duration_minutes integer DEFAULT 30,
  created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT services_pkey PRIMARY KEY (id)
);
CREATE TABLE public.users (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  name character varying NOT NULL,
  phone text UNIQUE,
  email text NOT NULL,
  password text,
  role character varying DEFAULT 'patient'::character varying,
  avatar_url text,
  is_active boolean DEFAULT true,
  created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
  provider text NOT NULL DEFAULT 'credentials'::text,
  provider_id text,
  display_id text UNIQUE,
  birth_date date,
  gender character varying,
  address text,
  medical_history text,
  allergies text,
  blood_type character varying,
  external_patient_id character varying,
  updated_at timestamp with time zone,
  CONSTRAINT users_pkey PRIMARY KEY (id)
);