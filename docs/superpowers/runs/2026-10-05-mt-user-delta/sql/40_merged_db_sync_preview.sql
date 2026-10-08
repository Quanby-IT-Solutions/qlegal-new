-- Merged DB sync preview.
-- Target database: QLEGAL_MERGED_DATABASE_URL
-- Source staging schemas: stage_qlegalmt_20261005, stage_notariomt_20261005

\echo 'Merged DB sync preview'

with staged_users as (
	select 'qlegal'::text as platform_id, u.id, lower(trim(u.email)) as normalized_email, u.email, u.deleted_at
	from stage_qlegalmt_20261005.users u
	union all
	select 'notarioph'::text as platform_id, u.id, lower(trim(u.email)) as normalized_email, u.email, u.deleted_at
	from stage_notariomt_20261005.users u
),
staged_accounts as (
	select 'qlegal'::text as platform_id, a.user_id, a.provider_id, a.account_id
	from stage_qlegalmt_20261005.accounts a
	union all
	select 'notarioph'::text as platform_id, a.user_id, a.provider_id, a.account_id
	from stage_notariomt_20261005.accounts a
),
staged_identity as (
	select
		su.platform_id,
		su.id as staged_user_id,
		su.normalized_email,
		sa.provider_id,
		sa.account_id,
		tu.id as target_user_id,
		ta.user_id as provider_target_user_id,
		gpa.global_profile_id as provider_global_profile_id,
		gp_by_email.id as email_global_profile_id
	from staged_users su
	left join staged_accounts sa
		on sa.platform_id = su.platform_id
		and sa.user_id = su.id
	left join accounts ta
		on ta.platform_id = su.platform_id
		and ta.provider_id = sa.provider_id
		and ta.account_id = sa.account_id
	left join users tu
		on tu.platform_id = su.platform_id
		and tu.deleted_at is null
		and (
			tu.id = ta.user_id
			or lower(trim(tu.email)) = su.normalized_email
		)
	left join global_profile_accounts gpa
		on gpa.provider_id = sa.provider_id
		and gpa.account_id = sa.account_id
	left join global_profiles gp_by_email
		on gp_by_email.normalized_email = su.normalized_email
		and gp_by_email.deleted_at is null
	where su.deleted_at is null
)
select platform_id, 'staged_active_users' as metric, count(distinct staged_user_id)::text as value
from staged_identity
group by platform_id
union all
select platform_id, 'missing_users_by_provider_or_email', count(distinct staged_user_id)::text
from staged_identity
where target_user_id is null
group by platform_id
union all
select platform_id, 'provider_accounts_link_existing_global_profile', count(distinct staged_user_id)::text
from staged_identity
where provider_global_profile_id is not null
group by platform_id
union all
select platform_id, 'provider_accounts_create_new_global_profile', count(distinct staged_user_id)::text
from staged_identity
where provider_id is not null
	and provider_global_profile_id is null
	and email_global_profile_id is null
group by platform_id
union all
select platform_id, 'provider_accounts_link_email_global_profile', count(distinct staged_user_id)::text
from staged_identity
where provider_id is not null
	and provider_global_profile_id is null
	and email_global_profile_id is not null
group by platform_id
order by platform_id, metric;

-- Bad: active duplicate users inside one platform.
select
	'bad_duplicate_target_email_in_platform' as conflict,
	lower(email) as normalized_email,
	platform_id,
	count(*) as active_user_count,
	array_agg(id order by created_at, id) as user_ids
from users
where deleted_at is null
group by lower(email), platform_id
having count(*) > 1;

-- Bad: same target global profile has multiple active user rows inside one platform.
select
	'bad_duplicate_target_global_profile_in_platform' as conflict,
	global_profile_id,
	platform_id,
	count(*) as active_user_count,
	array_agg(id order by created_at, id) as user_ids
from users
where deleted_at is null
	and global_profile_id is not null
group by global_profile_id, platform_id
having count(*) > 1;

-- Bad: same provider identity maps to multiple global profiles.
select
	'bad_provider_account_multiple_global_profiles' as conflict,
	provider_id,
	account_id,
	count(distinct global_profile_id) as global_profile_count,
	array_agg(distinct global_profile_id order by global_profile_id) as global_profile_ids
from global_profile_accounts
group by provider_id, account_id
having count(distinct global_profile_id) > 1;

-- Review: staged system users can exist on another platform; delta import blocks this only for missing users.
with staged_users as (
	select 'qlegal'::text as platform_id, id
	from stage_qlegalmt_20261005.users
	where deleted_at is null
	union all
	select 'notarioph'::text as platform_id, id
	from stage_notariomt_20261005.users
	where deleted_at is null
)
select
	'review_staged_user_id_exists_on_other_platform' as review,
	su.platform_id as staged_platform_id,
	u.platform_id as existing_platform_id,
	su.id as user_id
from staged_users su
join users u on u.id = su.id
where u.platform_id <> su.platform_id;

-- Bad: staged active duplicate emails inside one platform.
with staged_users as (
	select 'qlegal'::text as platform_id, id, lower(trim(email)) as normalized_email, created_at
	from stage_qlegalmt_20261005.users
	where deleted_at is null
	union all
	select 'notarioph'::text as platform_id, id, lower(trim(email)) as normalized_email, created_at
	from stage_notariomt_20261005.users
	where deleted_at is null
)
select
	'bad_duplicate_staged_email_in_platform' as conflict,
	platform_id,
	normalized_email,
	count(*) as staged_user_count,
	array_agg(id order by created_at, id) as staged_user_ids
from staged_users
group by platform_id, normalized_email
having count(*) > 1;

-- Review: Notario historical sub-org IDs may be raw UUIDs; verify unexpected cross-platform references manually.
with staged_profile_orgs as (
	select 'qlegal'::text as platform_id, user_id, sub_org_id
	from stage_qlegalmt_20261005.client_profiles
	where sub_org_id is not null
	union all
	select 'qlegal'::text, user_id, firm_sub_org_id
	from stage_qlegalmt_20261005.client_profiles
	where firm_sub_org_id is not null
	union all
	select 'qlegal'::text, user_id, sub_org_id
	from stage_qlegalmt_20261005.enp_profiles
	where sub_org_id is not null
	union all
	select 'qlegal'::text, user_id, firm_sub_org_id
	from stage_qlegalmt_20261005.enp_profiles
	where firm_sub_org_id is not null
	union all
	select 'notarioph'::text, user_id, sub_org_id
	from stage_notariomt_20261005.client_profiles
	where sub_org_id is not null
	union all
	select 'notarioph'::text, user_id, firm_sub_org_id
	from stage_notariomt_20261005.client_profiles
	where firm_sub_org_id is not null
	union all
	select 'notarioph'::text, user_id, sub_org_id
	from stage_notariomt_20261005.enp_profiles
	where sub_org_id is not null
	union all
	select 'notarioph'::text, user_id, firm_sub_org_id
	from stage_notariomt_20261005.enp_profiles
	where firm_sub_org_id is not null
)
select
	'review_profile_sub_org_platform_prefix_mismatch' as review,
	platform_id,
	user_id,
	sub_org_id
from staged_profile_orgs
where (platform_id = 'qlegal' and sub_org_id like 'notarioph__%')
	or (platform_id = 'notarioph' and sub_org_id not like 'notarioph__%');
