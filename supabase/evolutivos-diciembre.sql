-- =============================================================================
-- Adopta un Olvidado — evolutivos de diciembre 2026
--
-- Se corre DESPUÉS de evolutivos-noviembre.sql. Es seguro correrlo más de una
-- vez: no borra ni duplica datos.
--
-- Qué agrega:
--   1. Un enlace de Instagram por perrito (se muestra en su ficha).
--   2. El seguimiento de salud: vacunas, desparasitaciones, esterilización y
--      revisiones, con fecha aplicada y próxima fecha (pestaña «Salud»).
-- =============================================================================


-- -----------------------------------------------------------------------------
-- 1. INSTAGRAM POR PERRITO
-- -----------------------------------------------------------------------------

alter table public.animals
  add column if not exists instagram text not null default '';

comment on column public.animals.instagram is
  'Enlace a un reel o publicación de Instagram del perrito. Se muestra en su ficha.';


-- -----------------------------------------------------------------------------
-- 2. CUIDADOS DE SALUD
--
-- Cada fila es un cuidado: algo que ya se aplicó (fecha), algo que toca
-- aplicar (proxima), o las dos cosas, como una vacuna con su refuerzo.
-- «completado» marca que la próxima fecha ya se atendió, para que deje de
-- aparecer en los pendientes.
--
-- El contacto (nombre y teléfono) es a quién recordarle: la familia adoptante
-- si ya fue adoptado, o el hogar temporal si todavía no.
--
-- Solo el equipo aprobado puede ver o cambiar esta tabla: trae teléfonos.
-- -----------------------------------------------------------------------------

create table if not exists public.health_records (
  id                uuid primary key default gen_random_uuid(),
  created_at        timestamptz not null default now(),
  animal_id         uuid not null references public.animals(id) on delete cascade,
  tipo              text not null default 'Vacuna'
                    check (tipo in ('Vacuna', 'Desparasitación', 'Esterilización', 'Revisión', 'Otro')),
  descripcion       text not null default '',
  fecha             date,
  proxima           date,
  completado        boolean not null default false,
  contacto_nombre   text not null default '',
  contacto_telefono text not null default '',
  notas             text not null default '',
  registrado_por    text not null default coalesce(auth.jwt() ->> 'email', ''),
  constraint cuidado_de_tamano_razonable check (
    length(descripcion) <= 200
    and length(contacto_nombre) <= 120
    and length(contacto_telefono) <= 40
    and length(notas) <= 2000
  ),
  constraint cuidado_con_alguna_fecha check (fecha is not null or proxima is not null)
);

create index if not exists health_records_animal_idx  on public.health_records (animal_id);
create index if not exists health_records_proxima_idx on public.health_records (proxima) where not completado;

alter table public.health_records enable row level security;

drop policy if exists "salud_leer_aprobado" on public.health_records;
create policy "salud_leer_aprobado" on public.health_records
  for select to authenticated using (public.es_aprobado());

drop policy if exists "salud_crear_aprobado" on public.health_records;
create policy "salud_crear_aprobado" on public.health_records
  for insert to authenticated with check (public.es_aprobado());

drop policy if exists "salud_editar_aprobado" on public.health_records;
create policy "salud_editar_aprobado" on public.health_records
  for update to authenticated using (public.es_aprobado()) with check (public.es_aprobado());

drop policy if exists "salud_borrar_aprobado" on public.health_records;
create policy "salud_borrar_aprobado" on public.health_records
  for delete to authenticated using (public.es_aprobado());
