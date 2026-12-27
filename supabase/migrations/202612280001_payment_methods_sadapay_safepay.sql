alter table public.orders
  add column if not exists payment_reference text,
  add column if not exists payment_receipt_path text,
  add column if not exists payment_rejection_reason text,
  add column if not exists safepay_tracker text unique,
  add column if not exists payment_verified_at timestamptz;

alter table public.orders drop constraint if exists orders_payment_method_check;
alter table public.orders add constraint orders_payment_method_check
  check (payment_method in ('cod','sadapay','safepay'));

create table if not exists public.payment_settings (
  id boolean primary key default true check (id),
  sadapay_account_title text,
  sadapay_account_number text,
  sadapay_bank_name text,
  sadapay_instructions text,
  sadapay_enabled boolean not null default false,
  safepay_enabled boolean not null default false,
  updated_at timestamptz not null default now()
);
alter table public.payment_settings enable row level security;
drop policy if exists "Public can read payment display settings" on public.payment_settings;
create policy "Public can read payment display settings" on public.payment_settings for select to anon, authenticated using (true);
drop policy if exists "Admins manage payment settings" on public.payment_settings;
create policy "Admins manage payment settings" on public.payment_settings for all to authenticated
 using ((auth.jwt()->'app_metadata'->>'app_role')='admin')
 with check ((auth.jwt()->'app_metadata'->>'app_role')='admin');
insert into public.payment_settings(id) values(true) on conflict(id) do nothing;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('payment-receipts','payment-receipts',false,5242880,array['image/jpeg','image/png','image/webp','application/pdf'])
on conflict(id) do update set public=false,file_size_limit=5242880,allowed_mime_types=array['image/jpeg','image/png','image/webp','application/pdf'];
drop policy if exists "Customers upload own payment receipts" on storage.objects;
create policy "Customers upload own payment receipts" on storage.objects for insert to authenticated
 with check (bucket_id='payment-receipts' and (storage.foldername(name))[1]=auth.uid()::text);
drop policy if exists "Admins read payment receipts" on storage.objects;
create policy "Admins read payment receipts" on storage.objects for select to authenticated
 using (bucket_id='payment-receipts' and (auth.jwt()->'app_metadata'->>'app_role')='admin');
drop policy if exists "Customers read own payment receipts" on storage.objects;
create policy "Customers read own payment receipts" on storage.objects for select to authenticated
 using (bucket_id='payment-receipts' and (storage.foldername(name))[1]=auth.uid()::text);

create or replace function public.submit_sadapay_proof(p_order_id uuid,p_receipt_path text,p_reference text)
returns void language plpgsql security definer set search_path=public,auth,storage as $$
begin
 if auth.uid() is null then raise exception 'Authentication required'; end if;
 if p_receipt_path !~ ('^'||auth.uid()::text||'/[0-9a-fA-F-]{36}/[A-Za-z0-9._-]+$') then raise exception 'Invalid receipt path'; end if;
 if not exists(select 1 from storage.objects where bucket_id='payment-receipts' and name=p_receipt_path and owner_id=auth.uid()::text) then raise exception 'Receipt upload not found'; end if;
 update public.orders set payment_receipt_path=p_receipt_path,payment_reference=nullif(trim(p_reference),''),payment_status='Awaiting verification',payment_rejection_reason=null
 where id=p_order_id and user_id=auth.uid() and payment_method='sadapay' and payment_status <> 'Paid';
 if not found then raise exception 'Order not found or cannot be updated'; end if;
end; $$;
revoke all on function public.submit_sadapay_proof(uuid,text,text) from public;
grant execute on function public.submit_sadapay_proof(uuid,text,text) to authenticated;

create or replace function public.admin_review_sadapay(p_order_id uuid,p_approved boolean,p_reason text default null)
returns void language plpgsql security definer set search_path=public,auth as $$
begin
 if (auth.jwt()->'app_metadata'->>'app_role') is distinct from 'admin' then raise exception 'Admin only'; end if;
 update public.orders set payment_status=case when p_approved then 'Paid' else 'Unpaid' end,
 payment_verified_at=case when p_approved then now() else null end,
 payment_rejection_reason=case when p_approved then null else nullif(trim(p_reason),'') end
 where id=p_order_id and payment_method='sadapay' and payment_status='Awaiting verification';
 if not found then raise exception 'No SadaPay proof awaiting review'; end if;
end; $$;
revoke all on function public.admin_review_sadapay(uuid,boolean,text) from public;
grant execute on function public.admin_review_sadapay(uuid,boolean,text) to authenticated;