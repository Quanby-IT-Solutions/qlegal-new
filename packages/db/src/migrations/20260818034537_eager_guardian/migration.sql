insert into secretary_sub_org_memberships (
	id,
	secretary_user_id,
	sub_org_id,
	created_by_user_id,
	created_at,
	updated_at
)
select
	gen_random_uuid()::text,
	sea.secretary_user_id,
	ep.sub_org_id,
	sea.created_by_user_id,
	min(sea.created_at),
	now()
from secretary_enp_assignments sea
join enp_profiles ep on ep.user_id = sea.enp_user_id
join users secretary on secretary.id = sea.secretary_user_id
where
	sea.deactivated_at is null
	and ep.sub_org_id is not null
	and secretary.platform_role = 'secretary'
	and secretary.deleted_at is null
group by sea.secretary_user_id, ep.sub_org_id, sea.created_by_user_id
on conflict (secretary_user_id, sub_org_id) do nothing;
