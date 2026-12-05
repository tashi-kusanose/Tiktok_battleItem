-- Navigator dev only. No production schema or stored item state changes.
-- Server-only revalidation; caller must independently validate both sessions.
CREATE FUNCTION public.navigator_share_binding_check(
 p_room uuid,p_revision bigint,p_profile uuid,p_item text,p_navigator_owner uuid,p_external_owner uuid
) RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$
 SELECT current_user='service_role' AND EXISTS(
 SELECT 1 FROM public.navigator_share_rooms r
 JOIN public.navigator_publications p ON p.public_id=r.publication_id AND p.active
 JOIN navigator_share_internal.creator_binding_requests b ON b.room_id=r.id
 JOIN navigator_share_internal.verified_bindings v ON v.room_id=r.id AND v.request_revision=b.revision
 WHERE r.id=p_room AND r.active AND r.owner_id=p_navigator_owner
 AND b.status='pending' AND b.revision=p_revision AND b.profile_id=p_profile
 AND b.item_public_room_id=p_item AND v.external_owner_id=p_external_owner
 )
$$;
REVOKE ALL ON FUNCTION public.navigator_share_binding_check(uuid,bigint,uuid,text,uuid,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.navigator_share_binding_check(uuid,bigint,uuid,text,uuid,uuid) TO service_role;
