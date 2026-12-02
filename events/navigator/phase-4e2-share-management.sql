-- Phase 4-E-2. Only apply to Navigator development project gsyddnwcpjzflnvtjmgy.
-- Private rooms only. Public event publication is separate. No sync or anonymous viewing yet.
CREATE SCHEMA navigator_share_internal;
REVOKE ALL ON SCHEMA navigator_share_internal FROM PUBLIC, anon, authenticated;
GRANT USAGE ON SCHEMA navigator_share_internal TO authenticated;
CREATE TABLE public.navigator_share_rooms (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 publication_id uuid NOT NULL,
 publication_version integer NOT NULL CHECK(publication_version>0),
 owner_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
 display_name text NOT NULL CHECK(char_length(btrim(display_name)) BETWEEN 1 AND 80),
 active boolean NOT NULL DEFAULT true,
 visibility text NOT NULL DEFAULT 'private' CHECK(visibility='private'),
 revision bigint NOT NULL DEFAULT 0 CHECK(revision>=0),
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX navigator_share_rooms_owner_idx ON public.navigator_share_rooms(owner_id);
CREATE INDEX navigator_share_rooms_publication_idx ON public.navigator_share_rooms(publication_id);
CREATE TABLE public.navigator_share_members (
 room_id uuid NOT NULL REFERENCES public.navigator_share_rooms(id) ON DELETE CASCADE,
 user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
 role text NOT NULL CHECK(role IN ('editor','viewer')),
 created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(room_id,user_id)
);
CREATE INDEX navigator_share_members_user_idx ON public.navigator_share_members(user_id,room_id);
CREATE TABLE navigator_share_internal.room_definitions (
 room_id uuid PRIMARY KEY REFERENCES public.navigator_share_rooms(id) ON DELETE CASCADE,
 event_definition jsonb NOT NULL CHECK(jsonb_typeof(event_definition)='object')
);
ALTER TABLE public.navigator_share_rooms ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.navigator_share_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE navigator_share_internal.room_definitions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.navigator_share_rooms,public.navigator_share_members,navigator_share_internal.room_definitions FROM PUBLIC,anon,authenticated;
GRANT SELECT(id,publication_id,publication_version,display_name,active,visibility,revision,created_at) ON public.navigator_share_rooms TO authenticated;
GRANT SELECT(room_id,user_id,role,created_at) ON public.navigator_share_members TO authenticated;
CREATE FUNCTION navigator_share_internal.is_owner(p_room uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT auth.uid() IS NOT NULL AND EXISTS(SELECT 1 FROM public.navigator_share_rooms r WHERE r.id=p_room AND r.owner_id=auth.uid());
$$;
CREATE FUNCTION navigator_share_internal.can_read(p_room uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT auth.uid() IS NOT NULL AND EXISTS(SELECT 1 FROM public.navigator_share_rooms r WHERE r.id=p_room AND
 (r.owner_id=auth.uid() OR (r.active AND EXISTS(SELECT 1 FROM public.navigator_publications p WHERE p.public_id=r.publication_id AND p.active)
 AND EXISTS(SELECT 1 FROM public.navigator_share_members m WHERE m.room_id=r.id AND m.user_id=auth.uid()))));
$$;
CREATE POLICY navigator_share_room_read ON public.navigator_share_rooms FOR SELECT TO authenticated USING(navigator_share_internal.can_read(id));
CREATE POLICY navigator_share_member_read ON public.navigator_share_members FOR SELECT TO authenticated USING(navigator_share_internal.is_owner(room_id) OR (user_id=(SELECT auth.uid()) AND navigator_share_internal.can_read(room_id)));
CREATE FUNCTION navigator_share_internal.create_room(p_publication uuid,p_name text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_user uuid:=auth.uid(); v_version integer; v_event jsonb; v_room uuid;
BEGIN
 IF v_user IS NULL THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501'; END IF;
 PERFORM 1 FROM public.navigator_admins a WHERE a.user_id=v_user FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501'; END IF;
 IF p_name IS NULL OR char_length(btrim(p_name)) NOT BETWEEN 1 AND 80 THEN RAISE EXCEPTION 'INVALID_NAME' USING ERRCODE='22023'; END IF;
 IF (SELECT count(*) FROM public.navigator_share_rooms r WHERE r.owner_id=v_user)>=100 THEN RAISE EXCEPTION 'ROOM_LIMIT' USING ERRCODE='22023'; END IF;
 SELECT p.version,p.snapshot->'event' INTO v_version,v_event FROM public.navigator_publications p WHERE p.public_id=p_publication AND p.owner_id=v_user AND p.active FOR SHARE;
 IF NOT FOUND OR v_event IS NULL OR jsonb_typeof(v_event)<>'object' THEN RAISE EXCEPTION 'PUBLICATION_UNAVAILABLE' USING ERRCODE='42501'; END IF;
 INSERT INTO public.navigator_share_rooms(publication_id,publication_version,owner_id,display_name) VALUES(p_publication,v_version,v_user,btrim(p_name)) RETURNING id INTO v_room;
 INSERT INTO navigator_share_internal.room_definitions(room_id,event_definition) VALUES(v_room,v_event);
 RETURN v_room;
END;
$$;
CREATE FUNCTION navigator_share_internal.set_member(p_room uuid,p_user uuid,p_role text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_owner uuid;
BEGIN
 SELECT r.owner_id INTO v_owner FROM public.navigator_share_rooms r WHERE r.id=p_room AND r.owner_id=auth.uid() AND r.active FOR UPDATE;
 IF auth.uid() IS NULL OR NOT FOUND THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501'; END IF;
 IF p_user IS NULL OR p_user=v_owner OR (p_role IS NOT NULL AND p_role NOT IN ('editor','viewer')) THEN RAISE EXCEPTION 'INVALID_MEMBER' USING ERRCODE='22023'; END IF;
 IF p_role IS NULL THEN DELETE FROM public.navigator_share_members WHERE room_id=p_room AND user_id=p_user;
 ELSE
 IF NOT EXISTS(SELECT 1 FROM auth.users u WHERE u.id=p_user) THEN RAISE EXCEPTION 'ACCOUNT_UNAVAILABLE' USING ERRCODE='22023'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.navigator_share_members m WHERE m.room_id=p_room AND m.user_id=p_user) AND (SELECT count(*) FROM public.navigator_share_members m WHERE m.room_id=p_room)>=30 THEN RAISE EXCEPTION 'MEMBER_LIMIT' USING ERRCODE='22023'; END IF;
 INSERT INTO public.navigator_share_members(room_id,user_id,role) VALUES(p_room,p_user,p_role) ON CONFLICT(room_id,user_id) DO UPDATE SET role=EXCLUDED.role;
 END IF;
END;
$$;
CREATE FUNCTION navigator_share_internal.stop_room(p_room uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501'; END IF;
 UPDATE public.navigator_share_rooms SET active=false WHERE id=p_room AND owner_id=auth.uid();
 IF NOT FOUND THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501'; END IF;
END;
$$;
-- Link destination: returns minimal metadata only, and checks room/publication active status even for owners.
CREATE FUNCTION navigator_share_internal.room_access(p_room uuid)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT jsonb_build_object('id',r.id,'display_name',r.display_name,'publication_id',r.publication_id,'publication_version',r.publication_version,'event_title',d.event_definition->>'title','role',CASE WHEN r.owner_id=auth.uid() THEN 'owner' ELSE m.role END)
 FROM public.navigator_share_rooms r
 JOIN public.navigator_publications p ON p.public_id=r.publication_id AND p.active
 JOIN navigator_share_internal.room_definitions d ON d.room_id=r.id
 LEFT JOIN public.navigator_share_members m ON m.room_id=r.id AND m.user_id=auth.uid()
 WHERE r.id=p_room AND r.active AND auth.uid() IS NOT NULL AND (r.owner_id=auth.uid() OR m.user_id IS NOT NULL);
$$;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA navigator_share_internal FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION navigator_share_internal.is_owner(uuid),navigator_share_internal.can_read(uuid),navigator_share_internal.create_room(uuid,text),navigator_share_internal.set_member(uuid,uuid,text),navigator_share_internal.stop_room(uuid),navigator_share_internal.room_access(uuid) TO authenticated;
CREATE FUNCTION public.navigator_share_create_room(p_publication uuid,p_name text) RETURNS uuid LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT navigator_share_internal.create_room(p_publication,p_name); $$;
CREATE FUNCTION public.navigator_share_set_member(p_room uuid,p_user uuid,p_role text) RETURNS void LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT navigator_share_internal.set_member(p_room,p_user,p_role); $$;
CREATE FUNCTION public.navigator_share_stop_room(p_room uuid) RETURNS void LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT navigator_share_internal.stop_room(p_room); $$;
CREATE FUNCTION public.navigator_share_room_access(p_room uuid) RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$ SELECT navigator_share_internal.room_access(p_room); $$;
REVOKE ALL ON FUNCTION public.navigator_share_create_room(uuid,text),public.navigator_share_set_member(uuid,uuid,text),public.navigator_share_stop_room(uuid),public.navigator_share_room_access(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.navigator_share_create_room(uuid,text),public.navigator_share_set_member(uuid,uuid,text),public.navigator_share_stop_room(uuid),public.navigator_share_room_access(uuid) TO authenticated;
