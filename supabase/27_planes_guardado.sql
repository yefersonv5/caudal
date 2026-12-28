-- Planes guardados para más adelante (28 dic 2026): un borrador que ya no es una prueba.
-- Solo agrega una columna; los planes que ya existen quedan igual. Correr antes de publicar la versión que la usa.
alter table public.plans add column if not exists guardado boolean not null default false;
