create or replace function public.submit_sadapay_proof(p_order_id uuid,p_receipt_path text,p_reference text)
returns void language plpgsql security definer set search_path=public,auth,storage as $$
begin
 if auth.uid() is null then raise exception 'Authentication required'; end if;
 if not exists(select 1 from public.payment_settings where id=true and sadapay_enabled=true and nullif(trim(sadapay_account_title),'') is not null and nullif(trim(sadapay_account_number),'') is not null) then
  raise exception 'SadaPay is not enabled or configured';
 end if;
 if p_receipt_path !~ ('^'||auth.uid()::text||'/[0-9a-fA-F-]{36}/[A-Za-z0-9._-]+$') then raise exception 'Invalid receipt path'; end if;
 if not exists(select 1 from storage.objects where bucket_id='payment-receipts' and name=p_receipt_path and owner_id=auth.uid()::text) then raise exception 'Receipt upload not found'; end if;
 update public.orders set payment_receipt_path=p_receipt_path,payment_reference=nullif(trim(p_reference),''),payment_status='Awaiting verification',payment_rejection_reason=null
 where id=p_order_id and user_id=auth.uid() and payment_method='sadapay' and payment_status <> 'Paid';
 if not found then raise exception 'Order not found or cannot be updated'; end if;
end; $$;
revoke all on function public.submit_sadapay_proof(uuid,text,text) from public;
grant execute on function public.submit_sadapay_proof(uuid,text,text) to authenticated;