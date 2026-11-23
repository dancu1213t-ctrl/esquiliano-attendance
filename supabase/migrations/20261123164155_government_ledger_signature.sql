begin;
alter table public.pf_sales add column signature_snapshot jsonb;
create or replace function public.pf_sale_save(data jsonb) returns uuid
language plpgsql security definer set search_path=public,pg_temp as $$
declare item uuid:=(data->>'id')::uuid; category uuid:=(data->>'category_id')::uuid; existing pf_sales; tmpl pf_contract_templates; signer pf_signatures; person att_profiles; values_data jsonb; snapshot jsonb; details jsonb; gov boolean; signed_record jsonb;
begin
 if item is null or category is null then raise exception 'Missing sale reference'; end if;
 if not pf_allowed(category,true) then raise exception 'You do not have permission to record sales in this category'; end if;
 if not exists(select 1 from pf_categories where id=category and not archived) then raise exception 'This category is not available for sales'; end if;
 perform pg_advisory_xact_lock(hashtextextended(item::text,0));
 select * into existing from pf_sales where id=item;
 if found then
  if existing.user_id<>auth.uid() or existing.category_id<>category then raise exception 'Sale reference unavailable'; end if;
  return item;
 end if;
 gov:=exists(select 1 from pf_categories where id=category and slug='government');
 if gov then
  details:=pf_government_details(data->'service_details');
  if data->>'currency' is distinct from 'BZD' or (data->>'amount')::numeric is distinct from (details->'pricing'->>'total')::numeric then
   raise exception 'Government Documents total must match the BZD service price and declaration fees';
  end if;
 elsif data->'service_details' is not null and data->'service_details'<>'null'::jsonb then raise exception 'Government details belong only in Gov Docs'; end if;
 if gov then
  if data->>'payment_method' is distinct from 'IFT' then raise exception 'Choose a payment method'; end if;
  if coalesce((data->>'use_signature')::boolean,false) is not true then raise exception 'Confirm use of your profile signature'; end if;
  select * into signer from pf_signatures where user_id=auth.uid();
  if not found then raise exception 'Save your signature in Profile first'; end if;
  select * into person from att_profiles where id=auth.uid();
  signed_record:=jsonb_build_object('signature',signer.image,'signature_updated_at',signer.updated_at,'signer_name',person.name,'signer_employee_id',person.employee_id,'confirmed_at',now());
 end if;
 -- Existing non-government clients retain the same contract behavior.
 if not gov and data ? 'contract_fields' then
  if data->>'payment_method' is distinct from 'IFT' then raise exception 'Choose a payment method'; end if;
  if nullif(data->>'contract_date','') is null then raise exception 'Contract date is required'; end if;
  select * into tmpl from pf_contract_templates where category_id=category;
  if not found then raise exception 'Contract template is not available'; end if;
  if (data->>'template_version')::integer is distinct from tmpl.version then raise exception 'The contract template changed. Reopen the form to use the latest version.'; end if;
  values_data:=data->'contract_fields';
  if jsonb_typeof(values_data)<>'object' or (select count(*) from jsonb_object_keys(values_data))>100 or exists(select 1 from jsonb_each(values_data) where key !~ '^[a-z][a-z0-9_]{0,63}$' or key in('constructor','prototype') or jsonb_typeof(value)<>'string' or length(value#>>'{}')>3000) then raise exception 'Invalid contract fields'; end if;
  if coalesce(data->>'contract_format','')<>'document-v1' and (length(btrim(coalesce(values_data->>'scope','')))=0 or length(btrim(coalesce(values_data->>'deliverables','')))=0) then raise exception 'Complete the scope and deliverables'; end if;
  if coalesce((data->>'use_signature')::boolean,false) is not true then raise exception 'Confirm use of your profile signature'; end if;
  select * into signer from pf_signatures where user_id=auth.uid();
  if not found then raise exception 'Save your signature in Profile first'; end if;
  select * into person from att_profiles where id=auth.uid();
  if gov then values_data:=values_data||jsonb_build_object('amount',data->>'amount'); end if;
  snapshot:=jsonb_build_object('layout',coalesce(data->>'contract_format','form-v1'),'title',tmpl.title,'header_text',tmpl.header_text,'footer_text',tmpl.footer_text,'body',tmpl.body,'version',tmpl.version,'fields',values_data,'signer_name',person.name,'signer_employee_id',person.employee_id,'signature',signer.image,'signature_updated_at',signer.updated_at,'confirmed_at',now(),'bank',jsonb_build_object('name','Atlantic Bank','account_name','Jose Armando Esquiliano','account_number','211747902','account_type','Checking','currency','BZD'));
 end if;
 insert into pf_sales(id,category_id,user_id,customer_name,business,email,phone,service,requirements,amount,currency,sale_date,payment_method,contract_date,contract_snapshot,service_details,signature_snapshot)
 values(item,category,auth.uid(),btrim(data->>'customer_name'),case when gov then '' else btrim(coalesce(data->>'business','')) end,btrim(coalesce(data->>'email','')),btrim(coalesce(data->>'phone','')),case when gov then initcap(replace(details->>'document_type','_',' ')) else coalesce((select name from pf_categories where id=category),btrim(data->>'service')) end,coalesce(values_data->>'scope',data->>'requirements',''),(data->>'amount')::numeric,data->>'currency',(data->>'sale_date')::date,data->>'payment_method',case when gov then null else (data->>'contract_date')::date end,snapshot,details,signed_record);
 insert into att_audit(actor,action,target) values(auth.uid(),'portfolio_sale_recorded',item::text);
 return item;
end; $$;
revoke all on function public.pf_sale_save(jsonb) from public,anon;
grant execute on function public.pf_sale_save(jsonb) to authenticated;
notify pgrst, 'reload schema';
commit;
