-- The read-photo function checks the daily cap as service_role, which needs execute rights.
grant execute on function public.take_photo_read(integer) to service_role;
