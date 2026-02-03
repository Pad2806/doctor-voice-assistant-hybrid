-- ================================
-- Function: generate_booking_display_id
-- Format: BK-YYYY-000001
-- ================================
CREATE OR REPLACE FUNCTION generate_booking_display_id()
RETURNS TEXT
LANGUAGE plpgsql
AS $$
DECLARE
    current_year TEXT;
    prefix TEXT;
    last_id TEXT;
    last_number INTEGER;
    next_number INTEGER;
BEGIN
    current_year := TO_CHAR(CURRENT_DATE, 'YYYY');
    prefix := 'BK-' || current_year || '-';

    -- Find the last display_id for this year
    SELECT display_id
    INTO last_id
    FROM public.bookings
    WHERE display_id LIKE prefix || '%'
    ORDER BY display_id DESC
    LIMIT 1;

    IF last_id IS NULL THEN
        next_number := 1;
    ELSE
        -- Extract number from BK-2026-000123 → 123
        last_number := CAST(SUBSTRING(last_id FROM 9 FOR 6) AS INTEGER);
        next_number := last_number + 1;
    END IF;

    -- Return formatted ID
    RETURN prefix || LPAD(next_number::TEXT, 6, '0');
END;
$$;


-- ================================
-- Function: generate_patient_display_id
-- Format: BN-YYYY-000001
-- ================================
CREATE OR REPLACE FUNCTION generate_patient_display_id()
RETURNS TEXT
LANGUAGE plpgsql
AS $$
DECLARE
    new_id TEXT;
    year_str TEXT;
    next_number INT;
    formatted_number TEXT;
BEGIN
    -- Get current year
    year_str := TO_CHAR(NOW(), 'YYYY');

    -- Find the highest number for this year
    SELECT COALESCE(
        MAX(
            CAST(
                SUBSTRING(display_id FROM '\d+$') AS INTEGER
            )
        ),
        0
    )
    INTO next_number
    FROM users
    WHERE display_id LIKE 'BN-' || year_str || '-%'
      AND role = 'patient';

    -- Increment the number
    next_number := next_number + 1;

    -- Format with leading zeros
    formatted_number := LPAD(next_number::TEXT, 6, '0');

    -- Construct the display ID
    new_id := 'BN-' || year_str || '-' || formatted_number;

    RETURN new_id;
END;
$$;


-- ================================
-- Trigger function: set_booking_display_id
-- ================================
CREATE OR REPLACE FUNCTION set_booking_display_id()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    IF NEW.display_id IS NULL THEN
        NEW.display_id := generate_booking_display_id();
    END IF;
    RETURN NEW;
END;
$$;


-- ================================
-- Trigger function: update_updated_at_column
-- ================================
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    NEW.updated_at := NOW();
    RETURN NEW;
END;
$$;