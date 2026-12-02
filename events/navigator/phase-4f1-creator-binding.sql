-- Phase 4-F-1, Navigator development database only.
-- Candidate IDs are NOT authorization. A separate trusted proof from both projects
-- will be required before a binding can be activated. No external credentials stored.
CREATE TABLE navigator_share_internal.creator_binding_requests(
 room_id uuid PRIMARY KEY REFERENCES public.navigator_share_rooms(id) ON DELETE CASCADE,
 profile_id uuid NOT NULL,
 item_public_room_id text CHECK(item_public_room_id IS NULL OR item_public_room_id ~ '^[A-Za-z0-9_-]{1,100}$'),
 revision bigint NOT NULL DEFAULT 1 CHECK(revision>0),
 status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','cancelled')),
 updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE navigator_share_internal.creator_binding_requests ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE navigator_share_internal.creator_binding_requests FROM PUBLIC,anon,authenticated;
CREATE FUNCTION navigator_share_internal.binding_read(p_room uuid) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT jsonb_build_object('profileId',b.profile_id,'itemPublicRoomId',b.item_public_room_id,'status',b.status,'revision',b.revision)
 FROM navigator_share_internal.creator_binding_requests b JOIN public.navigator_share_rooms r ON r.id=b.room_id
 WHERE r.id=p_room AND r.owner_id=auth.uid() AND r.active AND auth.uid() IS NOT NULL
$$;
CREATE FUNCTION navigator_share_internal.binding_request(p_room uuid,p_profile uuid,p_item text,p_expected bigint) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE old_revision bigint; result jsonb;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501'; END IF;
 PERFORM 1 FROM public.navigator_share_rooms r JOIN public.navigator_publications p ON p.public_id=r.publication_id AND p.active
 WHERE r.id=p_room AND r.owner_id=auth.uid() AND r.active FOR UPDATE OF r;
 IF NOT FOUND THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501'; END IF;
 IF p_profile IS NULL OR p_expected IS NULL OR p_expected<0 OR (p_item IS NOT NULL AND p_item !~ '^[A-Za-z0-9_-]{1,100}$') THEN RAISE EXCEPTION 'BAD_BINDING' USING ERRCODE='22023'; END IF;
 SELECT revision INTO old_revision FROM navigator_share_internal.creator_binding_requests WHERE room_id=p_room;
 IF NOT FOUND THEN old_revision:=0; END IF;
 IF old_revision<>p_expected THEN RAISE EXCEPTION 'EDIT_CONFLICT' USING ERRCODE='40001'; END IF;
 INSERT INTO navigator_share_internal.creator_binding_requests(room_id,profile_id,item_public_room_id,revision,status)
 VALUES(p_room,p_profile,p_item,old_revision+1,'pending')
 ON CONFLICT(room_id) DO UPDATE SET profile_id=EXCLUDED.profile_id,item_public_room_id=EXCLUDED.item_public_room_id,revision=EXCLUDED.revision,status='pending',updated_at=now();
 RETURN navigator_share_internal.binding_read(p_room);
END $$;
CREATE FUNCTION navigator_share_internal.binding_cancel(p_room uuid,p_expected bigint) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501'; END IF;
 PERFORM 1 FROM public.navigator_share_rooms WHERE id=p_room AND owner_id=auth.uid() AND active FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501'; END IF;
 UPDATE navigator_share_internal.creator_binding_requests SET status='cancelled',item_public_room_id=NULL,revision=revision+1,updated_at=now()
 WHERE room_id=p_room AND revision=p_expected AND status='pending';
 IF NOT FOUND THEN RAISE EXCEPTION 'EDIT_CONFLICT' USING ERRCODE='40001'; END IF;
 RETURN navigator_share_internal.binding_read(p_room);
END $$;
REVOKE ALL ON FUNCTION navigator_share_internal.binding_read(uuid),navigator_share_internal.binding_request(uuid,uuid,text,bigint),navigator_share_internal.binding_cancel(uuid,bigint) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION navigator_share_internal.binding_read(uuid),navigator_share_internal.binding_request(uuid,uuid,text,bigint),navigator_share_internal.binding_cancel(uuid,bigint) TO authenticated;
CREATE FUNCTION public.navigator_share_binding_read(p_room uuid) RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$ SELECT navigator_share_internal.binding_read(p_room); $$;
CREATE FUNCTION public.navigator_share_binding_request(p_room uuid,p_profile uuid,p_item text,p_expected bigint) RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT navigator_share_internal.binding_request(p_room,p_profile,p_item,p_expected); $$;
CREATE FUNCTION public.navigator_share_binding_cancel(p_room uuid,p_expected bigint) RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT navigator_share_internal.binding_cancel(p_room,p_expected); $$;
REVOKE ALL ON FUNCTION public.navigator_share_binding_read(uuid),public.navigator_share_binding_request(uuid,uuid,text,bigint),public.navigator_share_binding_cancel(uuid,bigint) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.navigator_share_binding_read(uuid),public.navigator_share_binding_request(uuid,uuid,text,bigint),public.navigator_share_binding_cancel(uuid,bigint) TO authenticated;
