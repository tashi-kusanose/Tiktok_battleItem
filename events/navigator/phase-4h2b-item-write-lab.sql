-- Isolated H-2B protocol experiment. Run ONLY in development with ROLLBACK.
-- Simplified one-item fixture for CAS/idempotency; not a production migration.
BEGIN;
CREATE TEMP TABLE item_lab_rooms(id text PRIMARY KEY,owner_id text NOT NULL,revision bigint NOT NULL DEFAULT 0,quantity integer NOT NULL CHECK(quantity BETWEEN 0 AND 999)) ON COMMIT DROP;
CREATE TEMP TABLE item_lab_receipts(room_id text NOT NULL,operation_id text NOT NULL,actor text NOT NULL,command jsonb NOT NULL,receipt jsonb NOT NULL,PRIMARY KEY(room_id,operation_id)) ON COMMIT DROP;
INSERT INTO item_lab_rooms(id,owner_id,quantity) VALUES('test','owner',5),('other','other-owner',4);
-- Both legacy replacement and integrated delta use same lock and receipts.
-- In real deployment old unversioned RPC must be denied for migrated rooms.
CREATE FUNCTION pg_temp.item_lab_apply(p_room text,p_actor text,p_op text,p_type text,p_value integer,p_expected bigint DEFAULT NULL) RETURNS jsonb LANGUAGE plpgsql SET search_path='' AS $$
DECLARE r pg_temp.item_lab_rooms%ROWTYPE; prior pg_temp.item_lab_receipts%ROWTYPE; c jsonb; n integer; result jsonb;
BEGIN
 SELECT * INTO r FROM pg_temp.item_lab_rooms WHERE id=p_room FOR UPDATE;
 IF NOT FOUND OR r.owner_id IS DISTINCT FROM p_actor THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501'; END IF;
 IF p_op IS NULL OR p_type NOT IN ('delta','replace') OR p_value IS NULL THEN RAISE EXCEPTION 'BAD_COMMAND' USING ERRCODE='22023'; END IF;
 c:=jsonb_build_array(p_type,p_value,p_expected);
 SELECT * INTO prior FROM pg_temp.item_lab_receipts WHERE room_id=p_room AND operation_id=p_op;
 IF FOUND THEN
  IF prior.actor<>p_actor OR prior.command<>c THEN RAISE EXCEPTION 'REUSED_OPERATION' USING ERRCODE='22023'; END IF;
  RETURN prior.receipt;
 END IF;
 IF p_type='replace' THEN
  IF p_expected IS NULL OR p_expected<>r.revision THEN RAISE EXCEPTION 'STALE_SNAPSHOT' USING ERRCODE='40001'; END IF;
  n:=p_value;
 ELSE
  IF p_value NOT IN (-1,1) THEN RAISE EXCEPTION 'BAD_DELTA' USING ERRCODE='22023'; END IF;
  n:=r.quantity+p_value;
 END IF;
 IF n NOT BETWEEN 0 AND 999 THEN RAISE EXCEPTION 'BAD_COUNT' USING ERRCODE='22023'; END IF;
 UPDATE pg_temp.item_lab_rooms SET quantity=n,revision=revision+1 WHERE id=p_room RETURNING revision INTO r.revision;
 result:=jsonb_build_object('quantity',n,'revision',r.revision);
 INSERT INTO pg_temp.item_lab_receipts VALUES(p_room,p_op,p_actor,c,result);
 RETURN result;
END $$;
DO $test$ DECLARE a jsonb; b jsonb; BEGIN
 a:=pg_temp.item_lab_apply('test','owner','integrated-1','delta',1);
 IF a->>'quantity'<>'6' OR a->>'revision'<>'1' THEN RAISE EXCEPTION 'delta failed'; END IF;
 BEGIN PERFORM pg_temp.item_lab_apply('test','owner','old-1','replace',6,0); RAISE EXCEPTION 'stale overwrite'; EXCEPTION WHEN serialization_failure THEN NULL; END;
 BEGIN PERFORM pg_temp.item_lab_apply('test','owner','unversioned','replace',6); RAISE EXCEPTION 'unversioned accepted'; EXCEPTION WHEN serialization_failure THEN NULL; END;
 b:=pg_temp.item_lab_apply('test','owner','old-2','replace',7,1);
 IF b->>'quantity'<>'7' OR b->>'revision'<>'2' THEN RAISE EXCEPTION 'refresh and retry failed'; END IF;
 IF pg_temp.item_lab_apply('test','owner','integrated-1','delta',1)<>a THEN RAISE EXCEPTION 'retry receipt changed'; END IF;
 IF (SELECT quantity FROM pg_temp.item_lab_rooms WHERE id='test')<>7 THEN RAISE EXCEPTION 'double increment'; END IF;
 BEGIN PERFORM pg_temp.item_lab_apply('test','owner','integrated-1','delta',-1); RAISE EXCEPTION 'same id different command accepted'; EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 BEGIN PERFORM pg_temp.item_lab_apply('test','outsider','x','delta',1); RAISE EXCEPTION 'outsider write'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM pg_temp.item_lab_apply('other','owner','x','replace',0,0); RAISE EXCEPTION 'other room changed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 IF (SELECT quantity FROM pg_temp.item_lab_rooms WHERE id='other')<>4 OR (SELECT count(*) FROM pg_temp.item_lab_receipts)<>2 THEN RAISE EXCEPTION 'isolation or receipt failure'; END IF;
END $test$;
ROLLBACK;
SELECT 'isolated CAS and idempotency protocol checks passed' AS result;
