-- Phase 4-E-3; development project gsyddnwcpjzflnvtjmgy only.
-- Private count cells and operation receipts; Realtime publishes only a room ID and revision.
CREATE TABLE navigator_share_internal.progress_cells(
 room_id uuid NOT NULL REFERENCES public.navigator_share_rooms(id) ON DELETE CASCADE,
 count_key jsonb NOT NULL CHECK(jsonb_typeof(count_key)='array' AND octet_length(count_key::text)<=4096),
 count_value integer NOT NULL CHECK(count_value BETWEEN 0 AND 999999999),
 revision bigint NOT NULL CHECK(revision>0),
 PRIMARY KEY(room_id,count_key)
);
CREATE TABLE navigator_share_internal.progress_operations(
 room_id uuid NOT NULL REFERENCES public.navigator_share_rooms(id) ON DELETE CASCADE,
 operation_id uuid NOT NULL,
 actor_id uuid NOT NULL,
 command jsonb NOT NULL CHECK(octet_length(command::text)<=65536),
 revision bigint NOT NULL CHECK(revision>0),
 created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(room_id,operation_id)
);
CREATE TABLE public.navigator_share_signals(
 room_id uuid PRIMARY KEY REFERENCES public.navigator_share_rooms(id) ON DELETE CASCADE,
 revision bigint NOT NULL CHECK(revision>0)
);
ALTER TABLE navigator_share_internal.progress_cells ENABLE ROW LEVEL SECURITY;
ALTER TABLE navigator_share_internal.progress_operations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.navigator_share_signals ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE navigator_share_internal.progress_cells,navigator_share_internal.progress_operations,public.navigator_share_signals FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.navigator_share_signals TO authenticated;
CREATE POLICY navigator_share_signal_read ON public.navigator_share_signals FOR SELECT TO authenticated USING(navigator_share_internal.room_access(room_id) IS NOT NULL);
ALTER PUBLICATION supabase_realtime ADD TABLE public.navigator_share_signals;

CREATE FUNCTION navigator_share_internal.progress_key(p_event jsonb,p_mission text,p_filters jsonb)
RETURNS jsonb LANGUAGE plpgsql IMMUTABLE SECURITY INVOKER SET search_path='' AS $$
DECLARE m jsonb; a text:=p_filters->>'audience'; t text:=p_filters->>'team'; p text:=p_filters->>'period'; f text:=p_filters->>'phase'; d text:=p_filters->>'day';
BEGIN
 IF jsonb_typeof(p_filters) IS DISTINCT FROM 'object' OR a IS NULL OR a NOT IN ('creator','viewer') OR p IS NULL OR p NOT IN ('day','phase','event') OR t IS NULL OR f IS NULL THEN RAISE EXCEPTION 'BAD_SCOPE' USING ERRCODE='22023'; END IF;
 IF jsonb_array_length(p_event->'teams')=0 THEN IF t<>'' THEN RAISE EXCEPTION 'BAD_TEAM' USING ERRCODE='22023'; END IF;
 ELSE IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(p_event->'teams') x WHERE x->>'id'=t) THEN RAISE EXCEPTION 'BAD_TEAM' USING ERRCODE='22023'; END IF; END IF;
 IF jsonb_array_length(p_event->'phases')=0 THEN IF f<>'' THEN RAISE EXCEPTION 'BAD_PHASE' USING ERRCODE='22023'; END IF;
 ELSE IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(p_event->'phases') x WHERE x->>'id'=f) THEN RAISE EXCEPTION 'BAD_PHASE' USING ERRCODE='22023'; END IF; END IF;
 IF p='day' THEN
  IF d IS NULL OR d!~'^\d{4}-\d{2}-\d{2}$' THEN RAISE EXCEPTION 'BAD_DAY' USING ERRCODE='22023'; END IF;
  BEGIN IF to_char(d::date,'YYYY-MM-DD')<>d THEN RAISE EXCEPTION 'BAD_DAY' USING ERRCODE='22023'; END IF;
  EXCEPTION WHEN datetime_field_overflow OR invalid_datetime_format THEN RAISE EXCEPTION 'BAD_DAY' USING ERRCODE='22023'; END;
 END IF;
 SELECT x INTO m FROM jsonb_array_elements(p_event->'missions') x WHERE x->>'id'=p_mission AND x->>'audience'=a AND x->>'period'=p
 AND (jsonb_array_length(x->'teamIds')=0 OR (x->'teamIds') ? t)
 AND (jsonb_array_length(x->'phaseIds')=0 OR (x->'phaseIds') ? f) LIMIT 1;
 IF NOT FOUND THEN RAISE EXCEPTION 'BAD_MISSION' USING ERRCODE='22023'; END IF;
 RETURN jsonb_build_array(m->'id',m->'metric',m->'target',m->'limit',m->'audience',m->'period',m->'teamIds',m->'phaseIds',t,CASE WHEN p='event' THEN 'event' ELSE f END,CASE WHEN p='day' THEN d ELSE '' END);
END $$;

CREATE FUNCTION navigator_share_internal.progress_read(p_room uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE a jsonb; e jsonb; v bigint; c jsonb;
BEGIN
 a:=navigator_share_internal.room_access(p_room);
 IF a IS NULL THEN RETURN NULL; END IF;
 SELECT r.revision,d.event_definition INTO v,e FROM public.navigator_share_rooms r JOIN navigator_share_internal.room_definitions d ON d.room_id=r.id WHERE r.id=p_room;
 SELECT COALESCE(jsonb_agg(jsonb_build_object('key',count_key,'count',count_value,'revision',revision)),'[]'::jsonb) INTO c FROM navigator_share_internal.progress_cells WHERE room_id=p_room;
 RETURN a||jsonb_build_object('revision',v,'event',jsonb_build_object('title',e->'title','teams',e->'teams','phases',e->'phases','missions',e->'missions','gifts',e->'gifts'),'cells',c);
END $$;

CREATE FUNCTION navigator_share_internal.progress_apply(p_room uuid,p_operation uuid,p_version integer,p_type text,p_changes jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE r public.navigator_share_rooms%ROWTYPE; e jsonb; v_user uuid:=auth.uid(); role_name text; old_op navigator_share_internal.progress_operations%ROWTYPE; cmd jsonb; item jsonb; k jsonb; keys jsonb[]:=ARRAY[]::jsonb[]; n integer; old_count integer; old_revision bigint; expected bigint; new_revision bigint; result_count bigint; new_cells integer:=0; existing_cells integer;
BEGIN
 IF v_user IS NULL THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501'; END IF;
 -- Per-room lock serializes writes, membership revocation and stopping. Publication lock prevents concurrent stop.
 SELECT * INTO r FROM public.navigator_share_rooms WHERE id=p_room AND active FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501'; END IF;
 PERFORM 1 FROM public.navigator_publications WHERE public_id=r.publication_id AND active FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501'; END IF;
 IF r.owner_id=v_user THEN role_name:='owner'; ELSE SELECT role INTO role_name FROM public.navigator_share_members WHERE room_id=p_room AND user_id=v_user; END IF;
 IF role_name IS NULL OR role_name NOT IN ('owner','editor') THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501'; END IF;
 IF p_version IS DISTINCT FROM r.publication_version THEN RAISE EXCEPTION 'STALE_PUBLICATION' USING ERRCODE='22023'; END IF;
 IF p_operation IS NULL OR p_type IS NULL OR p_type NOT IN ('delta','set','reset') OR jsonb_typeof(p_changes) IS DISTINCT FROM 'array' OR octet_length(p_changes::text)>64000 THEN RAISE EXCEPTION 'BAD_COMMAND' USING ERRCODE='22023'; END IF;
 IF jsonb_array_length(p_changes) NOT BETWEEN 1 AND 500 OR (p_type<>'reset' AND jsonb_array_length(p_changes)<>1) THEN RAISE EXCEPTION 'BAD_BATCH' USING ERRCODE='22023'; END IF;
 cmd:=jsonb_build_array(p_version,p_type,p_changes);
 SELECT * INTO old_op FROM navigator_share_internal.progress_operations WHERE room_id=p_room AND operation_id=p_operation;
 IF FOUND THEN
  IF old_op.actor_id<>v_user OR old_op.command<>cmd THEN RAISE EXCEPTION 'OPERATION_ID_REUSED' USING ERRCODE='22023'; END IF;
  RETURN jsonb_build_object('revision',old_op.revision,'duplicate',true);
 END IF;
 -- Explicit storage guard: receipts are not silently deleted because retries rely on them.
 IF r.revision>=30000 THEN RAISE EXCEPTION 'ROOM_OPERATION_LIMIT' USING ERRCODE='22023'; END IF;
 SELECT event_definition INTO STRICT e FROM navigator_share_internal.room_definitions WHERE room_id=p_room;
 SELECT count(*) INTO existing_cells FROM navigator_share_internal.progress_cells WHERE room_id=p_room;
 new_revision:=r.revision+1;
 FOR item IN SELECT value FROM jsonb_array_elements(p_changes) LOOP
  IF jsonb_typeof(item) IS DISTINCT FROM 'object' OR jsonb_typeof(item->'value') IS DISTINCT FROM 'number' OR (item->>'value')!~'^-?[0-9]{1,9}$' THEN RAISE EXCEPTION 'BAD_COUNT' USING ERRCODE='22023'; END IF;
  n:=(item->>'value')::integer;
  k:=navigator_share_internal.progress_key(e,item->>'missionId',item->'filters');
  IF k=ANY(keys) THEN RAISE EXCEPTION 'DUPLICATE_KEY' USING ERRCODE='22023'; END IF; keys:=array_append(keys,k);
  SELECT count_value,revision INTO old_count,old_revision FROM navigator_share_internal.progress_cells WHERE room_id=p_room AND count_key=k;
  IF NOT FOUND THEN old_count:=0; old_revision:=0; new_cells:=new_cells+1; END IF;
  IF existing_cells+new_cells>5000 THEN RAISE EXCEPTION 'ROOM_CELL_LIMIT' USING ERRCODE='22023'; END IF;
  IF p_type<>'delta' THEN
   IF jsonb_typeof(item->'expectedRevision') IS DISTINCT FROM 'number' OR (item->>'expectedRevision')!~'^[0-9]{1,10}$' THEN RAISE EXCEPTION 'BAD_VERSION' USING ERRCODE='22023'; END IF;
   expected:=(item->>'expectedRevision')::bigint;
   IF expected<>old_revision THEN RAISE EXCEPTION 'EDIT_CONFLICT' USING ERRCODE='40001'; END IF;
  END IF;
  IF p_type='reset' AND n<>0 THEN RAISE EXCEPTION 'BAD_RESET' USING ERRCODE='22023'; END IF;
  result_count:=CASE WHEN p_type='delta' THEN old_count::bigint+n ELSE n END;
  IF result_count NOT BETWEEN 0 AND 999999999 THEN RAISE EXCEPTION 'BAD_COUNT' USING ERRCODE='22023'; END IF;
  INSERT INTO navigator_share_internal.progress_cells(room_id,count_key,count_value,revision) VALUES(p_room,k,result_count,new_revision)
  ON CONFLICT(room_id,count_key) DO UPDATE SET count_value=EXCLUDED.count_value,revision=EXCLUDED.revision;
 END LOOP;
 INSERT INTO navigator_share_internal.progress_operations(room_id,operation_id,actor_id,command,revision) VALUES(p_room,p_operation,v_user,cmd,new_revision);
 UPDATE public.navigator_share_rooms SET revision=new_revision WHERE id=p_room;
 INSERT INTO public.navigator_share_signals(room_id,revision) VALUES(p_room,new_revision) ON CONFLICT(room_id) DO UPDATE SET revision=EXCLUDED.revision;
 RETURN jsonb_build_object('revision',new_revision,'duplicate',false);
END $$;
REVOKE ALL ON FUNCTION navigator_share_internal.progress_key(jsonb,text,jsonb),navigator_share_internal.progress_read(uuid),navigator_share_internal.progress_apply(uuid,uuid,integer,text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION navigator_share_internal.progress_read(uuid),navigator_share_internal.progress_apply(uuid,uuid,integer,text,jsonb) TO authenticated;
CREATE FUNCTION public.navigator_share_progress_read(p_room uuid) RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$ SELECT navigator_share_internal.progress_read(p_room); $$;
CREATE FUNCTION public.navigator_share_progress_apply(p_room uuid,p_operation uuid,p_version integer,p_type text,p_changes jsonb) RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT navigator_share_internal.progress_apply(p_room,p_operation,p_version,p_type,p_changes); $$;
REVOKE ALL ON FUNCTION public.navigator_share_progress_read(uuid),public.navigator_share_progress_apply(uuid,uuid,integer,text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.navigator_share_progress_read(uuid),public.navigator_share_progress_apply(uuid,uuid,integer,text,jsonb) TO authenticated;
