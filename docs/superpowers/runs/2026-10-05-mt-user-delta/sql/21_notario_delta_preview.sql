-- Notario source-to-MT user delta preview.
-- Target database: NOTARIO_MT_DATABASE_URL
-- Source staging schema: stage_notario_20261005
-- Target platform_id: notarioph

with source_users as (
	select
		u.id as source_user_id,
		lower(trim(u.email)) as normalized_email,
		u.email,
		u.name,
		u.deleted_at,
		u.created_at,
		u.updated_at
	from stage_notario_20261005.users u
	where u.deleted_at is null
),
source_accounts as (
	select
		a.user_id as source_user_id,
		a.provider_id,
		a.account_id,
		a.created_at,
		a.updated_at
	from stage_notario_20261005.accounts a
),
source_identity as (
	select
		su.*,
		sa.provider_id,
		sa.account_id,
		tu.id as target_user_id,
		tu.global_profile_id as target_user_global_profile_id,
		gpa.global_profile_id as provider_global_profile_id,
		gp_by_email.id as email_global_profile_id
	from source_users su
	left join source_accounts sa on sa.source_user_id = su.source_user_id
	left join accounts ta
		on ta.platform_id = 'notarioph'
		and ta.provider_id = sa.provider_id
		and ta.account_id = sa.account_id
	left join users tu
		on tu.platform_id = 'notarioph'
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
)
select 'source_active_users' as result_set, count(distinct source_user_id)::text as value
from source_identity
union all
select 'source_provider_accounts', count(*)::text
from source_accounts
union all
select 'missing_users_by_provider_account', count(distinct source_user_id)::text
from source_identity
where provider_id is not null and target_user_id is null
union all
select 'missing_users_by_email_without_provider', count(distinct source_user_id)::text
from source_identity
where provider_id is null and target_user_id is null
union all
select 'provider_accounts_link_existing_global_profile', count(distinct source_user_id)::text
from source_identity
where provider_global_profile_id is not null
union all
select 'provider_accounts_create_new_global_profile', count(distinct source_user_id)::text
from source_identity
where provider_id is not null
	and provider_global_profile_id is null
	and email_global_profile_id is null
union all
select 'provider_accounts_link_email_global_profile', count(distinct source_user_id)::text
from source_identity
where provider_id is not null
	and provider_global_profile_id is null
	and email_global_profile_id is not null
union all
select 'email_only_create_new_global_profile', count(distinct source_user_id)::text
from source_identity
where provider_id is null
	and email_global_profile_id is null;

-- Bad: duplicate active users inside the Notario target platform.
select
	'bad_duplicate_target_email_in_platform' as conflict,
	lower(email) as normalized_email,
	platform_id,
	count(*) as active_user_count,
	array_agg(id order by created_at, id) as user_ids
from users
where deleted_at is null and platform_id = 'notarioph'
group by lower(email), platform_id
having count(*) > 1;

-- Bad: same target global profile has multiple active Notario user rows.
select
	'bad_duplicate_target_global_profile_in_platform' as conflict,
	global_profile_id,
	platform_id,
	count(*) as active_user_count,
	array_agg(id order by created_at, id) as user_ids
from users
where deleted_at is null
	and platform_id = 'notarioph'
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

-- Bad: staged source has duplicate active email rows.
select
	'bad_duplicate_source_email' as conflict,
	normalized_email,
	count(*) as source_user_count,
	array_agg(source_user_id order by created_at, source_user_id) as source_user_ids
from (
	select id as source_user_id, lower(trim(email)) as normalized_email, created_at
	from stage_notario_20261005.users
	where deleted_at is null
) s
group by normalized_email
having count(*) > 1;

-- Review: same email exists across platforms; this can be valid.
select
	'review_email_across_platforms' as review,
	lower(email) as normalized_email,
	array_agg(distinct platform_id order by platform_id) as platforms,
	count(*) as active_user_count
from users
where deleted_at is null
group by lower(email)
having count(*) > 1
order by active_user_count desc, normalized_email
limit 100;
