create table public.att_profile_contacts (
  id uuid primary key references public.att_profiles(id) on delete cascade,
  company_email text,
  personal_phone text,
  constraint att_contact_email_valid check (
    company_email is null or (length(company_email) <= 254 and company_email ~* '^[^[:space:]@]+@esquilianoconsulting[.]com$')
  ),
  constraint att_contact_phone_valid check (
    personal_phone is null or (
      length(personal_phone) <= 30 and personal_phone ~ '^[+]?[0-9().[:space:]-]{7,30}$'
      and length(regexp_replace(personal_phone, '[^0-9]', '', 'g')) between 7 and 15
    )
  )
);
alter table public.att_profile_contacts enable row level security;
revoke all on public.att_profile_contacts from public, anon, authenticated;
grant select, insert, update on public.att_profile_contacts to authenticated;
create policy att_contacts_read on public.att_profile_contacts for select to authenticated
  using (public.att_is_active());
create policy att_contacts_insert on public.att_profile_contacts for insert to authenticated
  with check (public.att_is_active() and (id = (select auth.uid()) or public.att_is_admin()));
create policy att_contacts_update on public.att_profile_contacts for update to authenticated
  using (public.att_is_active() and (id = (select auth.uid()) or public.att_is_admin()))
  with check (public.att_is_active() and (id = (select auth.uid()) or public.att_is_admin()));
comment on table public.att_profile_contacts is 'Optional contact details shared in Loop with active staff. Owners and active administrators may edit.';
notify pgrst, 'reload schema';
