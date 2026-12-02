-- Phase 4-F-2: developer-only ownership verification foundation.
-- A verified mapping is not an access token or cross-project permission grant.
CREATE TABLE navigator_share_internal.binding_challenges(
 room_id uuid PRIMARY KEY REFERENCES public.navigator_share_rooms(id) ON DELETE CASCADE,
 nonce uuid NOT NULL UNIQUE DEFAULT gen_random_uuid(),
 request_revision bigint NOT NULL,
 expires_at timestamptz NOT NULL
);
CREATE TABLE navigator_share_internal.verified_bindings(
 room_id uuid PRIMARY KEY REFERENCES public.navigator_share_rooms(id) ON DELETE CASCADE,
 request_revision bigint NOT NULL,
 external_owner_id uuid NOT NULL,
 verified_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE navigator_share_internal.binding_challenges ENABLE ROW LEVEL SECURITY;
ALTER TABLE navigator_share_internal.verified_bindings ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE navigator_share_internal.binding_challenges,navigator_share_internal.verified_bindings FROM PUBLIC,anon,authenticated;
CREATE OR REPLACE FUNCTION navigator_share_internal.binding_read(p_room uuid) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT jsonb_build_object('profileId',b.profile_id,'itemPublicRoomId',b.item_public_room_id,
 'status',CASE WHEN b.status='pending' AND v.request_revision=b.revision THEN 'verified' ELSE b.status END,
 'revision',b.revision,'verifiedAt',CASE WHEN b.status='pending' AND v.request_revision=b.revision THEN v.verified_at ELSE NULL END)
 FROM navigator_share_internal.creator_binding_requests b JOIN public.navigator_share_rooms r ON r.id=b.room_id
 JOIN public.navigator_publications p ON p.public_id=r.publication_id AND p.active
 LEFT JOIN navigator_share_internal.verified_bindings v ON v.room_id=r.id
 WHERE r.id=p_room AND r.owner_id=auth.uid() AND r.active AND auth.uid() IS NOT NULL
$$;
CREATE FUNCTION navigator_share_internal.binding_begin(p_room uuid,p_expected bigint) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE b navigator_share_internal.creator_binding_requests%ROWTYPE; c navigator_share_internal.binding_challenges%ROWTYPE;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501'; END IF;
 PERFORM 1 FROM public.navigator_share_rooms r JOIN public.navigator_publications p ON p.public_id=r.publication_id AND p.active WHERE r.id=p_room AND r.owner_id=auth.uid() AND r.active FOR UPDATE OF r;
 IF NOT FOUND THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501'; END IF;
 SELECT * INTO b FROM navigator_share_internal.creator_binding_requests WHERE room_id=p_room AND status='pending' AND revision=p_expected;
 IF NOT FOUND THEN RAISE EXCEPTION 'EDIT_CONFLICT' USING ERRCODE='40001'; END IF;
 INSERT INTO navigator_share_internal.binding_challenges(room_id,request_revision,expires_at)
 VALUES(p_room,b.revision,now()+interval '5 minutes')
 ON CONFLICT(room_id) DO UPDATE SET nonce=gen_random_uuid(),request_revision=EXCLUDED.request_revision,expires_at=EXCLUDED.expires_at
 RETURNING * INTO c;
 RETURN jsonb_build_object('challenge',c.nonce,'revision',c.request_revision,'expiresAt',c.expires_at);
END $$;
REVOKE ALL ON FUNCTION navigator_share_internal.binding_begin(uuid,bigint) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION navigator_share_internal.binding_begin(uuid,bigint) TO authenticated;
CREATE FUNCTION public.navigator_share_binding_begin(p_room uuid,p_expected bigint) RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT navigator_share_internal.binding_begin(p_room,p_expected); $$;
REVOKE ALL ON FUNCTION public.navigator_share_binding_begin(uuid,bigint) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.navigator_share_binding_begin(uuid,bigint) TO authenticated;
-- Service-role only. Called exclusively after the server independently verifies both Auth sessions and external ownership.
CREATE FUNCTION public.navigator_share_binding_finish(p_room uuid,p_nonce uuid,p_navigator_owner uuid,p_external_owner uuid,p_profile uuid,p_item text,p_expected bigint) RETURNS jsonb
LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE b navigator_share_internal.creator_binding_requests%ROWTYPE; c navigator_share_internal.binding_challenges%ROWTYPE; v_time timestamptz;
BEGIN
 IF current_user<>'service_role' THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501'; END IF;
 IF p_navigator_owner IS NULL OR p_external_owner IS NULL OR p_profile IS NULL OR p_expected IS NULL OR p_nonce IS NULL THEN RAISE EXCEPTION 'BAD_PROOF' USING ERRCODE='22023'; END IF;
 PERFORM 1 FROM public.navigator_share_rooms r JOIN public.navigator_publications p ON p.public_id=r.publication_id AND p.active WHERE r.id=p_room AND r.owner_id=p_navigator_owner AND r.active FOR UPDATE OF r;
 IF NOT FOUND THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501'; END IF;
 SELECT * INTO b FROM navigator_share_internal.creator_binding_requests WHERE room_id=p_room AND status='pending' AND revision=p_expected AND profile_id=p_profile AND item_public_room_id IS NOT DISTINCT FROM p_item;
 IF NOT FOUND THEN RAISE EXCEPTION 'EDIT_CONFLICT' USING ERRCODE='40001'; END IF;
 SELECT * INTO c FROM navigator_share_internal.binding_challenges WHERE room_id=p_room AND nonce=p_nonce AND request_revision=p_expected AND expires_at>clock_timestamp();
 IF NOT FOUND THEN RAISE EXCEPTION 'PROOF_EXPIRED_OR_USED' USING ERRCODE='22023'; END IF;
 -- Bump revision: the proof is bound to this exact candidate, and an old edit cannot override it.
 UPDATE navigator_share_internal.creator_binding_requests SET revision=revision+1,updated_at=now() WHERE room_id=p_room RETURNING revision INTO b.revision;
 INSERT INTO navigator_share_internal.verified_bindings(room_id,request_revision,external_owner_id) VALUES(p_room,b.revision,p_external_owner)
 ON CONFLICT(room_id) DO UPDATE SET request_revision=EXCLUDED.request_revision,external_owner_id=EXCLUDED.external_owner_id,verified_at=now()
 RETURNING verified_at INTO v_time;
 DELETE FROM navigator_share_internal.binding_challenges WHERE room_id=p_room;
 RETURN jsonb_build_object('status','verified','revision',b.revision,'verifiedAt',v_time);
END $$;
GRANT USAGE ON SCHEMA navigator_share_internal TO service_role;
GRANT SELECT,INSERT,UPDATE,DELETE ON navigator_share_internal.binding_challenges,navigator_share_internal.verified_bindings TO service_role;
GRANT SELECT,UPDATE ON navigator_share_internal.creator_binding_requests TO service_role;
REVOKE ALL ON FUNCTION public.navigator_share_binding_finish(uuid,uuid,uuid,uuid,uuid,text,bigint) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.navigator_share_binding_finish(uuid,uuid,uuid,uuid,uuid,text,bigint) TO service_role;
