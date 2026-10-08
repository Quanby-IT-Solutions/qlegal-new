select lower(email) as email, platform_id, count(*) as active_user_count
from users
where deleted_at is null
group by lower(email), platform_id
having count(*) > 1;

select global_profile_id, platform_id, count(*) as active_user_count
from users
where deleted_at is null and global_profile_id is not null
group by global_profile_id, platform_id
having count(*) > 1;

select provider_id, account_id, count(distinct global_profile_id) as global_profile_count
from global_profile_accounts
group by provider_id, account_id
having count(distinct global_profile_id) > 1;

select lower(email) as email, array_agg(distinct platform_id order by platform_id) as platforms, count(*) as active_user_count
from users
where deleted_at is null
group by lower(email)
having count(*) > 1;
