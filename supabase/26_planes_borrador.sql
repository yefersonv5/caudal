-- Mis planes: un plan puede quedar como borrador para experimentar sin que rija (21 dic 2026).
-- Columna nueva con valor por defecto: los planes que ya existen siguen activos y las versiones viejas de la app no la tocan.
alter table public.plans add column if not exists borrador boolean not null default false;
