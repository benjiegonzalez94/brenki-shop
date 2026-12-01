-- =============================================================================
-- BRENKI SHOP — Migración Fase 5: RPC segura para adjuntar comprobante bancario
-- Archivo: 20261130000004_bank_transfer_proof_rpc.sql
-- Propósito:
--   Permite que el cliente dueño de una orden por transferencia bancaria adjunte
--   la ruta de su comprobante en `payment-proofs` y pase la orden a verificación
--   sin abrir privilegios UPDATE directos sobre `public.orders`.
-- =============================================================================

BEGIN;

CREATE OR REPLACE FUNCTION public.submit_bank_transfer_proof(
  p_order_id UUID,
  p_proof_path TEXT
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id UUID;
  v_order RECORD;
  v_clean_path TEXT;
BEGIN
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Debes iniciar sesión para subir tu comprobante.'
      USING ERRCODE = '28000';
  END IF;

  v_clean_path := pg_catalog.btrim(COALESCE(p_proof_path, ''));
  IF v_clean_path = ''
     OR v_clean_path ~ '\.\.'
     OR v_clean_path ~ '^/'
     OR v_clean_path ~ '//'
     OR v_clean_path NOT LIKE (v_user_id::text || '/%')
  THEN
    RAISE EXCEPTION 'La ruta del comprobante no es válida.'
      USING ERRCODE = '22023';
  END IF;

  SELECT o.id, o.user_id, o.payment_method, o.status
  INTO v_order
  FROM public.orders AS o
  WHERE o.id = p_order_id
  FOR UPDATE OF o;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'El pedido indicado no existe.'
      USING ERRCODE = 'P0002';
  END IF;

  IF v_order.user_id <> v_user_id THEN
    RAISE EXCEPTION 'No tienes permisos para modificar este pedido.'
      USING ERRCODE = '42501';
  END IF;

  IF v_order.payment_method <> 'bank_transfer' THEN
    RAISE EXCEPTION 'Este pedido no corresponde a pago por transferencia bancaria.'
      USING ERRCODE = '22023';
  END IF;

  IF v_order.status NOT IN ('pending_payment', 'awaiting_verification') THEN
    RAISE EXCEPTION 'Este pedido ya no admite carga de comprobante.'
      USING ERRCODE = 'P0001';
  END IF;

  UPDATE public.orders AS o
  SET payment_proof_path = v_clean_path,
      status = 'awaiting_verification',
      payment_status = 'in_review'
  WHERE o.id = p_order_id;
END;
$$;

COMMENT ON FUNCTION public.submit_bank_transfer_proof(UUID, TEXT) IS
  'Permite al cliente dueño de un pedido por transferencia adjuntar su comprobante privado y marcarlo en revisión.';

REVOKE ALL ON FUNCTION public.submit_bank_transfer_proof(UUID, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.submit_bank_transfer_proof(UUID, TEXT) TO authenticated, service_role;

COMMIT;
