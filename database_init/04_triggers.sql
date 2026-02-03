-- =========================================
-- Triggers for bookings
-- =========================================
CREATE TRIGGER trigger_set_booking_display_id
BEFORE INSERT ON public.bookings
FOR EACH ROW
EXECUTE FUNCTION public.set_booking_display_id();

CREATE TRIGGER update_bookings_updated_at
BEFORE UPDATE ON public.bookings
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();


-- =========================================
-- Triggers for examination_sessions
-- =========================================
CREATE TRIGGER update_examination_sessions_updated_at
BEFORE UPDATE ON public.examination_sessions
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();


-- =========================================
-- Triggers for medical_records
-- =========================================
CREATE TRIGGER update_medical_records_updated_at
BEFORE UPDATE ON public.medical_records
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();


-- =========================================
-- Triggers for users
-- =========================================
CREATE TRIGGER update_users_updated_at
BEFORE UPDATE ON public.users
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();