-- La función "avisos" pide la misma llave que "semanal" (app_secrets.cron_key). PENDIENTE de aplicar.
-- Orden: 1. correr esto (la función de antes ignora la llave, así que los avisos no se cortan);
--        2. publicar supabase/functions/avisos con "Verify JWT" desactivado.
select cron.alter_job(
  job_id := (select jobid from cron.job where jobname = 'caudal-avisos'),
  command := $$select net.http_post(url := 'https://mxozutrbhjucrlzgqzzz.supabase.co/functions/v1/avisos', headers := '{"Content-Type":"application/json"}'::jsonb, body := jsonb_build_object('key', (select value from public.app_secrets where name = 'cron_key')), timeout_milliseconds := 20000)$$
);
