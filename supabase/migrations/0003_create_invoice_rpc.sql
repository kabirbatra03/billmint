-- Atomic bill creation: insert the invoice and all its line items in one
-- transaction, decrement product stock, and return the new invoice id.
-- Called from the app as supabase.rpc('create_invoice', {...}).
--
-- p_items is a JSON array of:
--   { product_id?, name, variant?, qty, unit_price_paise }

create or replace function public.create_invoice(
  p_customer_id   uuid,
  p_customer_name text,
  p_status        text,
  p_discount_paise integer,
  p_items         jsonb
)
returns uuid
language plpgsql
security invoker           -- runs as the caller, so RLS still applies
set search_path = public
as $$
declare
  v_invoice_id uuid;
  v_subtotal   integer := 0;
  v_item       jsonb;
  v_qty        integer;
  v_price      integer;
begin
  if jsonb_array_length(coalesce(p_items, '[]'::jsonb)) = 0 then
    raise exception 'create_invoice: at least one item is required';
  end if;

  -- Sum line totals first so the invoice header is consistent.
  for v_item in select * from jsonb_array_elements(p_items) loop
    v_qty   := coalesce((v_item ->> 'qty')::int, 0);
    v_price := coalesce((v_item ->> 'unit_price_paise')::int, 0);
    v_subtotal := v_subtotal + (v_qty * v_price);
  end loop;

  insert into public.invoices (
    user_id, customer_id, customer_name, status,
    subtotal_paise, discount_paise, total_paise
  )
  values (
    auth.uid(), p_customer_id, p_customer_name, coalesce(p_status, 'draft'),
    v_subtotal, coalesce(p_discount_paise, 0),
    greatest(v_subtotal - coalesce(p_discount_paise, 0), 0)
  )
  returning id into v_invoice_id;

  for v_item in select * from jsonb_array_elements(p_items) loop
    v_qty   := coalesce((v_item ->> 'qty')::int, 0);
    v_price := coalesce((v_item ->> 'unit_price_paise')::int, 0);

    insert into public.invoice_items (
      invoice_id, product_id, name, variant, qty, unit_price_paise, total_paise
    )
    values (
      v_invoice_id,
      nullif(v_item ->> 'product_id', '')::uuid,
      v_item ->> 'name',
      v_item ->> 'variant',
      v_qty, v_price, v_qty * v_price
    );

    -- Draw down stock for known products (never below zero).
    if nullif(v_item ->> 'product_id', '') is not null then
      update public.products
        set qty = greatest(qty - v_qty, 0)
        where id = (v_item ->> 'product_id')::uuid and user_id = auth.uid();
    end if;
  end loop;

  return v_invoice_id;
end;
$$;
