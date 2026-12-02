-- Phase 4-E-5: private manual actuals, shared calculated results and pinned comment settings.
-- Development project only. Manual actuals are accessible to owner/editor, not viewer.
CREATE TABLE navigator_share_internal.progress_actuals(
 room_id uuid NOT NULL REFERENCES public.navigator_share_rooms(id) ON DELETE CASCADE,
 scope_key jsonb NOT NULL CHECK(jsonb_typeof(scope_key)='array' AND octet_length(scope_key::text)<=2048),
 values_json jsonb NOT NULL DEFAULT '{}' CHECK(jsonb_typeof(values_json)='object' AND octet_length(values_json::text)<=1024),
 revision bigint NOT NULL CHECK(revision>0),
 PRIMARY KEY(room_id,scope_key)
);
ALTER TABLE navigator_share_internal.progress_actuals ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE navigator_share_internal.progress_actuals FROM PUBLIC,anon,authenticated;
CREATE FUNCTION navigator_share_internal.actual_scope(p_event jsonb,p_filters jsonb)
RETURNS jsonb LANGUAGE plpgsql IMMUTABLE SECURITY INVOKER SET search_path='' AS $$
DECLARE a text:=p_filters->>'audience'; t text:=p_filters->>'team'; p text:=p_filters->>'period'; f text:=p_filters->>'phase'; d text:=p_filters->>'day';
BEGIN
 IF jsonb_typeof(p_filters) IS DISTINCT FROM 'object' OR a IS NULL OR a NOT IN ('creator','viewer') OR p IS NULL OR p NOT IN ('day','phase','event') OR t IS NULL OR f IS NULL THEN RAISE EXCEPTION 'BAD_SCOPE' USING ERRCODE='22023'; END IF;
 IF jsonb_array_length(p_event->'teams')=0 THEN IF t<>'' THEN RAISE EXCEPTION 'BAD_TEAM' USING ERRCODE='22023'; END IF;
 ELSE IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(p_event->'teams') x WHERE x->>'id'=t) THEN RAISE EXCEPTION 'BAD_TEAM' USING ERRCODE='22023'; END IF; END IF;
 IF jsonb_array_length(p_event->'phases')=0 THEN IF f<>'' THEN RAISE EXCEPTION 'BAD_PHASE' USING ERRCODE='22023'; END IF;
 ELSE IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(p_event->'phases') x WHERE x->>'id'=f) THEN RAISE EXCEPTION 'BAD_PHASE' USING ERRCODE='22023'; END IF; END IF;
 IF p='day' THEN
  IF d IS NULL OR d!~'^[0-9]{4}-[0-9]{2}-[0-9]{2}$' THEN RAISE EXCEPTION 'BAD_DAY' USING ERRCODE='22023'; END IF;
  BEGIN IF to_char(d::date,'YYYY-MM-DD')<>d THEN RAISE EXCEPTION 'BAD_DAY' USING ERRCODE='22023'; END IF;
  EXCEPTION WHEN datetime_field_overflow OR invalid_datetime_format THEN RAISE EXCEPTION 'BAD_DAY' USING ERRCODE='22023'; END;
 END IF;
 RETURN jsonb_build_array(a,t,p,CASE WHEN p='event' THEN 'event' ELSE f END,CASE WHEN p='day' THEN d ELSE '' END);
END $$;
CREATE OR REPLACE FUNCTION navigator_share_internal.progress_read(p_room uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE a jsonb; e jsonb; v bigint; c jsonb; x jsonb:='[]'::jsonb;
BEGIN
 a:=navigator_share_internal.room_access(p_room);
 IF a IS NULL THEN RETURN NULL; END IF;
 SELECT r.revision,d.event_definition INTO v,e FROM public.navigator_share_rooms r JOIN navigator_share_internal.room_definitions d ON d.room_id=r.id WHERE r.id=p_room;
 SELECT COALESCE(jsonb_agg(jsonb_build_object('key',count_key,'count',count_value,'revision',revision)),'[]'::jsonb) INTO c FROM navigator_share_internal.progress_cells WHERE room_id=p_room;
 IF a->>'role' IN ('owner','editor') THEN
 SELECT COALESCE(jsonb_agg(jsonb_build_object('key',scope_key,'values',values_json,'revision',revision)),'[]'::jsonb) INTO x FROM navigator_share_internal.progress_actuals WHERE room_id=p_room;
 END IF;
 RETURN a||jsonb_build_object('revision',v,'event',jsonb_build_object('title',e->'title','teams',e->'teams','phases',e->'phases','missions',e->'missions','gifts',e->'gifts','pointRules',COALESCE(e->'pointRules','[]'::jsonb),'multipliers',COALESCE(e->'multipliers','[]'::jsonb),'presentation',CASE WHEN e->'presentation' ? 'comments' THEN jsonb_build_object('comments',e->'presentation'->'comments') ELSE '{}'::jsonb END),'cells',c,'actuals',x);
END $$;
CREATE FUNCTION navigator_share_internal.actual_apply(p_room uuid,p_operation uuid,p_version integer,p_filters jsonb,p_field text,p_value jsonb,p_expected bigint)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE r public.navigator_share_rooms%ROWTYPE; e jsonb; v_user uuid:=auth.uid(); role_name text; old_op navigator_share_internal.progress_operations%ROWTYPE; cmd jsonb; k jsonb; vals jsonb; old_revision bigint; new_revision bigint;
BEGIN
 IF v_user IS NULL THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501'; END IF;
 SELECT * INTO r FROM public.navigator_share_rooms WHERE id=p_room AND active FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501'; END IF;
 PERFORM 1 FROM public.navigator_publications WHERE public_id=r.publication_id AND active FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501'; END IF;
 IF r.owner_id=v_user THEN role_name:='owner'; ELSE SELECT role INTO role_name FROM public.navigator_share_members WHERE room_id=p_room AND user_id=v_user; END IF;
 IF role_name IS NULL OR role_name NOT IN ('owner','editor') THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501'; END IF;
 IF p_version IS DISTINCT FROM r.publication_version THEN RAISE EXCEPTION 'STALE_PUBLICATION' USING ERRCODE='22023'; END IF;
 IF p_operation IS NULL OR p_field IS NULL OR p_field NOT IN ('actualCoins','giftPoints','bonusPoints','combine') OR p_expected IS NULL OR p_expected<0 OR octet_length(p_filters::text)>4096 THEN RAISE EXCEPTION 'BAD_ACTUAL' USING ERRCODE='22023'; END IF;
 IF p_field='combine' THEN
  IF jsonb_typeof(p_value) IS DISTINCT FROM 'boolean' THEN RAISE EXCEPTION 'BAD_ACTUAL' USING ERRCODE='22023'; END IF;
 ELSIF p_value IS NOT NULL AND p_value<>'null'::jsonb AND (jsonb_typeof(p_value)<>'number' OR (p_value#>>'{}')!~'^[0-9]{1,12}$') THEN RAISE EXCEPTION 'BAD_ACTUAL' USING ERRCODE='22023';
 END IF;
 SELECT event_definition INTO STRICT e FROM navigator_share_internal.room_definitions WHERE room_id=p_room;
 k:=navigator_share_internal.actual_scope(e,p_filters);
 cmd:=jsonb_build_array('actual',p_version,k,p_field,p_value,p_expected);
 SELECT * INTO old_op FROM navigator_share_internal.progress_operations WHERE room_id=p_room AND operation_id=p_operation;
 IF FOUND THEN
  IF old_op.actor_id<>v_user OR old_op.command<>cmd THEN RAISE EXCEPTION 'OPERATION_ID_REUSED' USING ERRCODE='22023'; END IF;
  RETURN jsonb_build_object('revision',old_op.revision,'duplicate',true);
 END IF;
 IF r.revision>=30000 THEN RAISE EXCEPTION 'ROOM_OPERATION_LIMIT' USING ERRCODE='22023'; END IF;
 SELECT values_json,revision INTO vals,old_revision FROM navigator_share_internal.progress_actuals WHERE room_id=p_room AND scope_key=k;
 IF NOT FOUND THEN
  IF (SELECT count(*) FROM navigator_share_internal.progress_actuals WHERE room_id=p_room)>=500 THEN RAISE EXCEPTION 'ROOM_ACTUAL_LIMIT' USING ERRCODE='22023'; END IF;
  vals:='{}'::jsonb; old_revision:=0;
 END IF;
 IF p_expected<>old_revision THEN RAISE EXCEPTION 'EDIT_CONFLICT' USING ERRCODE='40001'; END IF;
 IF p_field='combine' AND p_value='true'::jsonb AND (NOT (vals ? 'giftPoints') OR NOT (vals ? 'bonusPoints')) THEN RAISE EXCEPTION 'COMBINE_REQUIRES_ACTUAL_POINTS' USING ERRCODE='22023'; END IF;
 IF p_value IS NULL OR p_value='null'::jsonb THEN vals:=vals-p_field;
 ELSE vals:=jsonb_set(vals,ARRAY[p_field],p_value,true); END IF;
 -- Any correction of point values requires explicit confirmation of combination again.
 IF p_field IN ('giftPoints','bonusPoints') THEN vals:=vals-'combine'; END IF;
 new_revision:=r.revision+1;
 INSERT INTO navigator_share_internal.progress_actuals(room_id,scope_key,values_json,revision) VALUES(p_room,k,vals,new_revision)
 ON CONFLICT(room_id,scope_key) DO UPDATE SET values_json=EXCLUDED.values_json,revision=EXCLUDED.revision;
 INSERT INTO navigator_share_internal.progress_operations(room_id,operation_id,actor_id,command,revision) VALUES(p_room,p_operation,v_user,cmd,new_revision);
 UPDATE public.navigator_share_rooms SET revision=new_revision WHERE id=p_room;
 INSERT INTO public.navigator_share_signals(room_id,revision) VALUES(p_room,new_revision) ON CONFLICT(room_id) DO UPDATE SET revision=EXCLUDED.revision;
 RETURN jsonb_build_object('revision',new_revision,'duplicate',false);
END $$;
REVOKE ALL ON FUNCTION navigator_share_internal.actual_scope(jsonb,jsonb),navigator_share_internal.actual_apply(uuid,uuid,integer,jsonb,text,jsonb,bigint) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION navigator_share_internal.actual_apply(uuid,uuid,integer,jsonb,text,jsonb,bigint) TO authenticated;
CREATE FUNCTION public.navigator_share_actual_apply(p_room uuid,p_operation uuid,p_version integer,p_filters jsonb,p_field text,p_value jsonb,p_expected bigint)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT navigator_share_internal.actual_apply(p_room,p_operation,p_version,p_filters,p_field,p_value,p_expected); $$;
REVOKE ALL ON FUNCTION public.navigator_share_actual_apply(uuid,uuid,integer,jsonb,text,jsonb,bigint) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.navigator_share_actual_apply(uuid,uuid,integer,jsonb,text,jsonb,bigint) TO authenticated;
