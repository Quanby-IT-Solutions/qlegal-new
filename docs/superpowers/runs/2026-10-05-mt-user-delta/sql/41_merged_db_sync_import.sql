-- Transactional merged DB sync from updated MT snapshots.
-- Target database: QLEGAL_MERGED_DATABASE_URL
-- Source staging schemas: stage_qlegalmt_20261005, stage_notariomt_20261005

-- Transactional merged DB QLegal MT sync.
-- Target database: QLEGAL_MERGED_DATABASE_URL
-- Source staging schema: stage_qlegalmt_20261005
-- Target platform_id: qlegal

\echo 'Starting merged DB QLegal MT sync'

begin;

create temp table _mt_delta_users on commit drop as
select distinct su.id as user_id
from stage_qlegalmt_20261005.users su
join stage_qlegalmt_20261005.accounts sa on sa.user_id = su.id
left join accounts ta
	on ta.platform_id = 'qlegal'
	and ta.provider_id = sa.provider_id
	and ta.account_id = sa.account_id
left join users tu
	on tu.platform_id = 'qlegal'
	and tu.deleted_at is null
	and (
		tu.id = ta.user_id
		or lower(trim(tu.email)) = lower(trim(su.email))
	)
where su.deleted_at is null
	and tu.id is null;

create temp table _mt_needed_sub_orgs on commit drop as
select distinct id
from (
	select cp.sub_org_id as id
	from stage_qlegalmt_20261005.client_profiles cp
	join _mt_delta_users du on du.user_id = cp.user_id
	where cp.sub_org_id is not null
	union
	select cp.firm_sub_org_id
	from stage_qlegalmt_20261005.client_profiles cp
	join _mt_delta_users du on du.user_id = cp.user_id
	where cp.firm_sub_org_id is not null
	union
	select ep.sub_org_id
	from stage_qlegalmt_20261005.enp_profiles ep
	join _mt_delta_users du on du.user_id = ep.user_id
	where ep.sub_org_id is not null
	union
	select ep.firm_sub_org_id
	from stage_qlegalmt_20261005.enp_profiles ep
	join _mt_delta_users du on du.user_id = ep.user_id
	where ep.firm_sub_org_id is not null
) needed;

create temp table _mt_needed_hyperverge_txns on commit drop as
select distinct id
from (
	select cp.latest_hyperverge_txn_id as id
	from stage_qlegalmt_20261005.client_profiles cp
	join _mt_delta_users du on du.user_id = cp.user_id
	where cp.latest_hyperverge_txn_id is not null
	union
	select ep.latest_hyperverge_txn_id
	from stage_qlegalmt_20261005.enp_profiles ep
	join _mt_delta_users du on du.user_id = ep.user_id
	where ep.latest_hyperverge_txn_id is not null
) needed;

create temp table _mt_needed_file_objects on commit drop as
select distinct id
from (
	select ht.selfie_file_id as id
	from stage_qlegalmt_20261005.hyperverge_transactions ht
	join _mt_needed_hyperverge_txns nt on nt.id = ht.id
	where ht.selfie_file_id is not null
	union
	select ht.id_image_file_id
	from stage_qlegalmt_20261005.hyperverge_transactions ht
	join _mt_needed_hyperverge_txns nt on nt.id = ht.id
	where ht.id_image_file_id is not null
	union
	select ht.id_image_back_file_id
	from stage_qlegalmt_20261005.hyperverge_transactions ht
	join _mt_needed_hyperverge_txns nt on nt.id = ht.id
	where ht.id_image_back_file_id is not null
	union
	select so.logo_file_object_id
	from stage_qlegalmt_20261005.sub_orgs so
	join _mt_needed_sub_orgs nso on nso.id = so.id
	where so.logo_file_object_id is not null
) needed;

select 'preflight_delta_users' as metric, count(*) from _mt_delta_users
union all select 'preflight_needed_sub_orgs', count(*) from _mt_needed_sub_orgs
union all select 'preflight_needed_hyperverge_txns', count(*) from _mt_needed_hyperverge_txns
union all select 'preflight_needed_file_objects', count(*) from _mt_needed_file_objects;

do $$
begin
	if exists (
		select 1
		from _mt_delta_users du
		join users u on u.id = du.user_id
		where u.platform_id <> 'qlegal'
	) then
		raise exception 'Refusing QLegal import: source user id already exists on another platform';
	end if;
end $$;

insert into global_profiles (
	normalized_email,
	email,
	name,
	image,
	email_verified,
	created_at,
	updated_at
)
select
	lower(trim(u.email)),
	u.email,
	coalesce(nullif(trim(u.name), ''), ''),
	u.image,
	u.email_verified,
	u.created_at,
	now()
from stage_qlegalmt_20261005.users u
join _mt_delta_users du on du.user_id = u.id
on conflict (normalized_email) do update set
	email = excluded.email,
	name = case when global_profiles.name = '' then excluded.name else global_profiles.name end,
	image = coalesce(global_profiles.image, excluded.image),
	email_verified = global_profiles.email_verified or excluded.email_verified,
	updated_at = now();

insert into users (
	id, name, email, email_verified, image, platform_role, compliance_audit_access, terms_accepted_at,
	deleted_at, created_at, updated_at, email_mfa_enabled, last_seen_at, active_workspace,
	platform_id, global_profile_id
)
select
	u.id, u.name, u.email, u.email_verified, u.image, u.platform_role, u.compliance_audit_access, u.terms_accepted_at,
	u.deleted_at, u.created_at, u.updated_at, u.email_mfa_enabled, u.last_seen_at, u.active_workspace,
	'qlegal', gp.id
from stage_qlegalmt_20261005.users u
join _mt_delta_users du on du.user_id = u.id
join global_profiles gp on gp.normalized_email = lower(trim(u.email))
on conflict (id) do nothing;

insert into global_profile_accounts (
	global_profile_id,
	provider_id,
	account_id,
	created_at,
	updated_at
)
select distinct on (a.provider_id, a.account_id)
	gp.id,
	a.provider_id,
	a.account_id,
	coalesce(a.created_at, now()),
	now()
from stage_qlegalmt_20261005.accounts a
join stage_qlegalmt_20261005.users u on u.id = a.user_id
join _mt_delta_users du on du.user_id = u.id
join global_profiles gp on gp.normalized_email = lower(trim(u.email))
where a.provider_id is not null
	and a.account_id is not null
order by a.provider_id, a.account_id, a.created_at
on conflict (provider_id, account_id) do update set
	global_profile_id = excluded.global_profile_id,
	updated_at = now();

insert into accounts (
	id, account_id, provider_id, user_id, access_token, refresh_token, id_token, access_token_expires_at,
	refresh_token_expires_at, scope, password, created_at, updated_at, platform_id
)
select
	a.id, a.account_id, a.provider_id, a.user_id, a.access_token, a.refresh_token, a.id_token, a.access_token_expires_at,
	a.refresh_token_expires_at, a.scope, a.password, a.created_at, a.updated_at, 'qlegal'
from stage_qlegalmt_20261005.accounts a
join _mt_delta_users du on du.user_id = a.user_id
on conflict (platform_id, provider_id, account_id) do update set
	user_id = excluded.user_id,
	access_token = excluded.access_token,
	refresh_token = excluded.refresh_token,
	id_token = excluded.id_token,
	access_token_expires_at = excluded.access_token_expires_at,
	refresh_token_expires_at = excluded.refresh_token_expires_at,
	scope = excluded.scope,
	password = excluded.password,
	updated_at = excluded.updated_at;

insert into sub_orgs (
	id, owner_id, name, kind, created_at, updated_at, deleted_at, primary_color, accent_color, logo_file_object_id, client_join_token
)
select
	so.id, so.owner_id, so.name, so.kind, so.created_at, so.updated_at, so.deleted_at,
	so.primary_color, so.accent_color, null, so.client_join_token
from stage_qlegalmt_20261005.sub_orgs so
join _mt_needed_sub_orgs nso on nso.id = so.id
on conflict (id) do nothing;

insert into file_objects (
	id, sub_org_id, owner_user_id, bucket, s3_key, mime, size_bytes, sha256, purpose, virus_scan_status, created_at, deleted_at
)
select
	fo.id, fo.sub_org_id, fo.owner_user_id, fo.bucket, fo.s3_key, fo.mime, fo.size_bytes, fo.sha256,
	fo.purpose, fo.virus_scan_status, fo.created_at, fo.deleted_at
from stage_qlegalmt_20261005.file_objects fo
join _mt_needed_file_objects nfo on nfo.id = fo.id
on conflict (id) do nothing;

update sub_orgs so
set logo_file_object_id = source.logo_file_object_id,
	updated_at = now()
from stage_qlegalmt_20261005.sub_orgs source
join _mt_needed_sub_orgs nso on nso.id = source.id
where so.id = source.id
	and source.logo_file_object_id is not null
	and exists (select 1 from file_objects fo where fo.id = source.logo_file_object_id);

insert into hyperverge_transactions (
	id, user_id, hv_transaction_id, status, sdk_callback_at, webhook_received_at, raw_response_json,
	selfie_file_id, id_image_file_id, created_at, updated_at, deleted_at, id_image_back_file_id,
	ocr_json, kyc_artifacts_synced_at, platform_id
)
select
	ht.id, ht.user_id, ht.hv_transaction_id, ht.status, ht.sdk_callback_at, ht.webhook_received_at, ht.raw_response_json,
	ht.selfie_file_id, ht.id_image_file_id, ht.created_at, ht.updated_at, ht.deleted_at, ht.id_image_back_file_id,
	ht.ocr_json, ht.kyc_artifacts_synced_at, 'qlegal'
from stage_qlegalmt_20261005.hyperverge_transactions ht
join _mt_needed_hyperverge_txns nt on nt.id = ht.id
on conflict (id) do nothing;

insert into client_profiles (
	user_id, sub_org_id, first_name, last_name, phone_e164, home_street, organization, "position",
	identity_status, identity_verified_at, identity_last_expired_at, government_id_valid_until,
	government_id_expiry_notice_dismissals, government_id_expiry_notice_snooze_until, latest_hyperverge_txn_id,
	kyc_skipped_at, retake_count, created_at, updated_at, appointment_cancellation_count, middle_name,
	firm_sub_org_id, invited_by_enp_user_id, government_id_type, government_id_expiry_kind, barangay,
	city_province, hyperverge_dedupe_enrolled_at, hyperverge_dedupe_uid, identity_review_reason,
	identity_review_matched_uid, platform_id
)
select
	cp.user_id, cp.sub_org_id, cp.first_name, cp.last_name, cp.phone_e164, cp.home_street, cp.organization, cp."position",
	cp.identity_status, cp.identity_verified_at, cp.identity_last_expired_at, cp.government_id_valid_until,
	cp.government_id_expiry_notice_dismissals, cp.government_id_expiry_notice_snooze_until, cp.latest_hyperverge_txn_id,
	cp.kyc_skipped_at, cp.retake_count, cp.created_at, cp.updated_at, cp.appointment_cancellation_count, cp.middle_name,
	cp.firm_sub_org_id, cp.invited_by_enp_user_id, cp.government_id_type, cp.government_id_expiry_kind, cp.barangay,
	cp.city_province, cp.hyperverge_dedupe_enrolled_at, cp.hyperverge_dedupe_uid, cp.identity_review_reason,
	cp.identity_review_matched_uid, 'qlegal'
from stage_qlegalmt_20261005.client_profiles cp
join _mt_delta_users du on du.user_id = cp.user_id
on conflict (user_id) do nothing;

insert into enp_profiles (
	user_id, sub_org_id, prefix, first_name, last_name, suffix, phone_e164, roll_no, roll_date,
	npn_commission_no, commission_valid_until, commission_expiry_notice_dismissals, commission_expiry_notice_snooze_until,
	sc_commission_status, sc_commission_status_synced_at, sc_commission_status_admin_override, ptr_no, ptr_location,
	ptr_date, ibp_no, ibp_date, mcle_no, mcle_period, mcle_date, notary_address, home_street, barangay,
	city_province, identity_status, identity_verified_at, identity_last_expired_at, government_id_valid_until,
	government_id_expiry_notice_dismissals, government_id_expiry_notice_snooze_until, latest_hyperverge_txn_id,
	certificate_status, certificate_id, certificate_file_object_id, retake_count, directory_base_fee_php,
	directory_specializations, directory_offered_modes, booking_invite_token_hash, booking_invite_expires_at,
	kyc_skipped_at, course_completed_at, created_at, updated_at, middle_name, government_id_type,
	government_id_expiry_kind, client_join_token, onboarding_partner_id, onboarding_partner_locked, sub_org_joined_at,
	token_purchase_supplement_acknowledged_at, firm_sub_org_id, open_availability_json, hyperverge_dedupe_enrolled_at,
	hyperverge_dedupe_uid, identity_review_reason, identity_review_matched_uid, platform_id
)
select
	ep.user_id, ep.sub_org_id, ep.prefix, ep.first_name, ep.last_name, ep.suffix, ep.phone_e164, ep.roll_no, ep.roll_date,
	ep.npn_commission_no, ep.commission_valid_until, ep.commission_expiry_notice_dismissals, ep.commission_expiry_notice_snooze_until,
	ep.sc_commission_status, ep.sc_commission_status_synced_at, ep.sc_commission_status_admin_override, ep.ptr_no, ep.ptr_location,
	ep.ptr_date, ep.ibp_no, ep.ibp_date, ep.mcle_no, ep.mcle_period, ep.mcle_date, ep.notary_address, ep.home_street, ep.barangay,
	ep.city_province, ep.identity_status, ep.identity_verified_at, ep.identity_last_expired_at, ep.government_id_valid_until,
	ep.government_id_expiry_notice_dismissals, ep.government_id_expiry_notice_snooze_until, ep.latest_hyperverge_txn_id,
	ep.certificate_status, ep.certificate_id, ep.certificate_file_object_id, ep.retake_count, ep.directory_base_fee_php,
	ep.directory_specializations, ep.directory_offered_modes, ep.booking_invite_token_hash, ep.booking_invite_expires_at,
	ep.kyc_skipped_at, ep.course_completed_at, ep.created_at, ep.updated_at, ep.middle_name, ep.government_id_type,
	ep.government_id_expiry_kind, ep.client_join_token, ep.onboarding_partner_id, ep.onboarding_partner_locked, ep.sub_org_joined_at,
	ep.token_purchase_supplement_acknowledged_at, ep.firm_sub_org_id, ep.open_availability_json, ep.hyperverge_dedupe_enrolled_at,
	ep.hyperverge_dedupe_uid, ep.identity_review_reason, ep.identity_review_matched_uid, 'qlegal'
from stage_qlegalmt_20261005.enp_profiles ep
join _mt_delta_users du on du.user_id = ep.user_id
on conflict (user_id) do nothing;

select 'post_import_delta_users' as metric, count(*) from users u join _mt_delta_users du on du.user_id = u.id
union all select 'post_import_accounts', count(*) from accounts a join _mt_delta_users du on du.user_id = a.user_id and a.platform_id = 'qlegal'
union all select 'post_import_client_profiles', count(*) from client_profiles cp join _mt_delta_users du on du.user_id = cp.user_id
union all select 'post_import_enp_profiles', count(*) from enp_profiles ep join _mt_delta_users du on du.user_id = ep.user_id;

do $$
begin
	if exists (
		select 1
		from users
		where deleted_at is null
		group by lower(email), platform_id
		having count(*) > 1
	) then
		raise exception 'Post-import duplicate active user email/platform check failed';
	end if;

	if exists (
		select 1
		from users
		where deleted_at is null and global_profile_id is not null
		group by global_profile_id, platform_id
		having count(*) > 1
	) then
		raise exception 'Post-import duplicate global profile/platform check failed';
	end if;

	if exists (
		select 1
		from global_profile_accounts
		group by provider_id, account_id
		having count(distinct global_profile_id) > 1
	) then
		raise exception 'Post-import provider account global profile check failed';
	end if;
end $$;

commit;

-- Transactional merged DB Notario MT sync.
-- Target database: QLEGAL_MERGED_DATABASE_URL
-- Source staging schema: stage_notariomt_20261005
-- Target platform_id: notarioph

\echo 'Starting merged DB Notario MT sync'

begin;

create temp table _mt_delta_users on commit drop as
select distinct su.id as user_id
from stage_notariomt_20261005.users su
join stage_notariomt_20261005.accounts sa on sa.user_id = su.id
left join accounts ta
	on ta.platform_id = 'notarioph'
	and ta.provider_id = sa.provider_id
	and ta.account_id = sa.account_id
left join users tu
	on tu.platform_id = 'notarioph'
	and tu.deleted_at is null
	and (
		tu.id = ta.user_id
		or lower(trim(tu.email)) = lower(trim(su.email))
	)
where su.deleted_at is null
	and tu.id is null;

create temp table _mt_needed_sub_orgs on commit drop as
select distinct id
from (
	select cp.sub_org_id as id
	from stage_notariomt_20261005.client_profiles cp
	join _mt_delta_users du on du.user_id = cp.user_id
	where cp.sub_org_id is not null
	union
	select cp.firm_sub_org_id
	from stage_notariomt_20261005.client_profiles cp
	join _mt_delta_users du on du.user_id = cp.user_id
	where cp.firm_sub_org_id is not null
	union
	select ep.sub_org_id
	from stage_notariomt_20261005.enp_profiles ep
	join _mt_delta_users du on du.user_id = ep.user_id
	where ep.sub_org_id is not null
	union
	select ep.firm_sub_org_id
	from stage_notariomt_20261005.enp_profiles ep
	join _mt_delta_users du on du.user_id = ep.user_id
	where ep.firm_sub_org_id is not null
) needed;

create temp table _mt_needed_hyperverge_txns on commit drop as
select distinct id
from (
	select cp.latest_hyperverge_txn_id as id
	from stage_notariomt_20261005.client_profiles cp
	join _mt_delta_users du on du.user_id = cp.user_id
	where cp.latest_hyperverge_txn_id is not null
	union
	select ep.latest_hyperverge_txn_id
	from stage_notariomt_20261005.enp_profiles ep
	join _mt_delta_users du on du.user_id = ep.user_id
	where ep.latest_hyperverge_txn_id is not null
) needed;

create temp table _mt_needed_file_objects on commit drop as
select distinct id
from (
	select ht.selfie_file_id as id
	from stage_notariomt_20261005.hyperverge_transactions ht
	join _mt_needed_hyperverge_txns nt on nt.id = ht.id
	where ht.selfie_file_id is not null
	union
	select ht.id_image_file_id
	from stage_notariomt_20261005.hyperverge_transactions ht
	join _mt_needed_hyperverge_txns nt on nt.id = ht.id
	where ht.id_image_file_id is not null
	union
	select ht.id_image_back_file_id
	from stage_notariomt_20261005.hyperverge_transactions ht
	join _mt_needed_hyperverge_txns nt on nt.id = ht.id
	where ht.id_image_back_file_id is not null
	union
	select so.logo_file_object_id
	from stage_notariomt_20261005.sub_orgs so
	join _mt_needed_sub_orgs nso on nso.id = so.id
	where so.logo_file_object_id is not null
) needed;

select 'preflight_delta_users' as metric, count(*) from _mt_delta_users
union all select 'preflight_needed_sub_orgs', count(*) from _mt_needed_sub_orgs
union all select 'preflight_needed_hyperverge_txns', count(*) from _mt_needed_hyperverge_txns
union all select 'preflight_needed_file_objects', count(*) from _mt_needed_file_objects;

do $$
begin
	if exists (
		select 1
		from _mt_delta_users du
		join users u on u.id = du.user_id
		where u.platform_id <> 'notarioph'
	) then
		raise exception 'Refusing Notario import: source user id already exists on another platform';
	end if;
end $$;

insert into global_profiles (
	normalized_email,
	email,
	name,
	image,
	email_verified,
	created_at,
	updated_at
)
select
	lower(trim(u.email)),
	u.email,
	coalesce(nullif(trim(u.name), ''), ''),
	u.image,
	u.email_verified,
	u.created_at,
	now()
from stage_notariomt_20261005.users u
join _mt_delta_users du on du.user_id = u.id
on conflict (normalized_email) do update set
	email = excluded.email,
	name = case when global_profiles.name = '' then excluded.name else global_profiles.name end,
	image = coalesce(global_profiles.image, excluded.image),
	email_verified = global_profiles.email_verified or excluded.email_verified,
	updated_at = now();

insert into users (
	id, name, email, email_verified, image, platform_role, compliance_audit_access, terms_accepted_at,
	email_mfa_enabled, deleted_at, created_at, updated_at, last_seen_at, active_workspace,
	platform_id, global_profile_id
)
select
	u.id, u.name, u.email, u.email_verified, u.image, u.platform_role, u.compliance_audit_access, u.terms_accepted_at,
	u.email_mfa_enabled, u.deleted_at, u.created_at, u.updated_at, u.last_seen_at, u.active_workspace,
	'notarioph', gp.id
from stage_notariomt_20261005.users u
join _mt_delta_users du on du.user_id = u.id
join global_profiles gp on gp.normalized_email = lower(trim(u.email))
on conflict (id) do nothing;

insert into global_profile_accounts (
	global_profile_id,
	provider_id,
	account_id,
	created_at,
	updated_at
)
select distinct on (a.provider_id, a.account_id)
	gp.id,
	a.provider_id,
	a.account_id,
	coalesce(a.created_at, now()),
	now()
from stage_notariomt_20261005.accounts a
join stage_notariomt_20261005.users u on u.id = a.user_id
join _mt_delta_users du on du.user_id = u.id
join global_profiles gp on gp.normalized_email = lower(trim(u.email))
where a.provider_id is not null
	and a.account_id is not null
order by a.provider_id, a.account_id, a.created_at
on conflict (provider_id, account_id) do update set
	global_profile_id = excluded.global_profile_id,
	updated_at = now();

insert into accounts (
	id, account_id, provider_id, user_id, access_token, refresh_token, id_token, access_token_expires_at,
	refresh_token_expires_at, scope, password, created_at, updated_at, platform_id
)
select
	a.id, a.account_id, a.provider_id, a.user_id, a.access_token, a.refresh_token, a.id_token, a.access_token_expires_at,
	a.refresh_token_expires_at, a.scope, a.password, a.created_at, a.updated_at, 'notarioph'
from stage_notariomt_20261005.accounts a
join _mt_delta_users du on du.user_id = a.user_id
on conflict (platform_id, provider_id, account_id) do update set
	user_id = excluded.user_id,
	access_token = excluded.access_token,
	refresh_token = excluded.refresh_token,
	id_token = excluded.id_token,
	access_token_expires_at = excluded.access_token_expires_at,
	refresh_token_expires_at = excluded.refresh_token_expires_at,
	scope = excluded.scope,
	password = excluded.password,
	updated_at = excluded.updated_at;

insert into sub_orgs (
	id, owner_id, name, kind, created_at, updated_at, deleted_at, primary_color, accent_color, logo_file_object_id, client_join_token
)
select
	so.id, so.owner_id, so.name, so.kind, so.created_at, so.updated_at, so.deleted_at,
	so.primary_color, so.accent_color, null, so.client_join_token
from stage_notariomt_20261005.sub_orgs so
join _mt_needed_sub_orgs nso on nso.id = so.id
on conflict (id) do nothing;

insert into file_objects (
	id, sub_org_id, owner_user_id, bucket, s3_key, mime, size_bytes, sha256, purpose, virus_scan_status, created_at, deleted_at
)
select
	fo.id, fo.sub_org_id, fo.owner_user_id, fo.bucket, fo.s3_key, fo.mime, fo.size_bytes, fo.sha256,
	fo.purpose, fo.virus_scan_status, fo.created_at, fo.deleted_at
from stage_notariomt_20261005.file_objects fo
join _mt_needed_file_objects nfo on nfo.id = fo.id
on conflict (id) do nothing;

update sub_orgs so
set logo_file_object_id = source.logo_file_object_id,
	updated_at = now()
from stage_notariomt_20261005.sub_orgs source
join _mt_needed_sub_orgs nso on nso.id = source.id
where so.id = source.id
	and source.logo_file_object_id is not null
	and exists (select 1 from file_objects fo where fo.id = source.logo_file_object_id);

insert into hyperverge_transactions (
	id, user_id, hv_transaction_id, status, sdk_callback_at, webhook_received_at, raw_response_json,
	selfie_file_id, id_image_file_id, created_at, updated_at, deleted_at, id_image_back_file_id,
	ocr_json, kyc_artifacts_synced_at, platform_id
)
select
	ht.id, ht.user_id, ht.hv_transaction_id, ht.status, ht.sdk_callback_at, ht.webhook_received_at, ht.raw_response_json,
	ht.selfie_file_id, ht.id_image_file_id, ht.created_at, ht.updated_at, ht.deleted_at, ht.id_image_back_file_id,
	ht.ocr_json, ht.kyc_artifacts_synced_at, 'notarioph'
from stage_notariomt_20261005.hyperverge_transactions ht
join _mt_needed_hyperverge_txns nt on nt.id = ht.id
on conflict (id) do nothing;

insert into client_profiles (
	user_id, sub_org_id, first_name, middle_name, last_name, phone_e164, home_street, organization, "position",
	identity_status, identity_verified_at, identity_last_expired_at, government_id_valid_until,
	government_id_expiry_notice_dismissals, government_id_expiry_notice_snooze_until, latest_hyperverge_txn_id,
	kyc_skipped_at, retake_count, appointment_cancellation_count, created_at, updated_at, firm_sub_org_id,
	invited_by_enp_user_id, government_id_type, government_id_expiry_kind, barangay, city_province, platform_id
)
select
	cp.user_id, cp.sub_org_id, cp.first_name, cp.middle_name, cp.last_name, cp.phone_e164, cp.home_street, cp.organization, cp."position",
	cp.identity_status, cp.identity_verified_at, cp.identity_last_expired_at, cp.government_id_valid_until,
	cp.government_id_expiry_notice_dismissals, cp.government_id_expiry_notice_snooze_until, cp.latest_hyperverge_txn_id,
	cp.kyc_skipped_at, cp.retake_count, cp.appointment_cancellation_count, cp.created_at, cp.updated_at, cp.firm_sub_org_id,
	cp.invited_by_enp_user_id, cp.government_id_type, cp.government_id_expiry_kind, cp.barangay, cp.city_province, 'notarioph'
from stage_notariomt_20261005.client_profiles cp
join _mt_delta_users du on du.user_id = cp.user_id
on conflict (user_id) do nothing;

insert into enp_profiles (
	user_id, sub_org_id, prefix, first_name, middle_name, last_name, suffix, phone_e164, roll_no, roll_date,
	npn_commission_no, commission_valid_until, commission_expiry_notice_dismissals, commission_expiry_notice_snooze_until,
	sc_commission_status, sc_commission_status_synced_at, sc_commission_status_admin_override, ptr_no, ptr_location,
	ptr_date, ibp_no, ibp_date, mcle_no, mcle_period, mcle_date, notary_address, home_street, barangay,
	city_province, identity_status, identity_verified_at, identity_last_expired_at, government_id_valid_until,
	government_id_expiry_notice_dismissals, government_id_expiry_notice_snooze_until, latest_hyperverge_txn_id,
	certificate_status, certificate_id, certificate_file_object_id, retake_count, directory_base_fee_php,
	directory_specializations, directory_offered_modes, booking_invite_token_hash, booking_invite_expires_at,
	kyc_skipped_at, course_completed_at, created_at, updated_at, government_id_type, government_id_expiry_kind,
	client_join_token, onboarding_partner_id, onboarding_partner_locked, sub_org_joined_at,
	token_purchase_supplement_acknowledged_at, firm_sub_org_id, open_availability_json, platform_id
)
select
	ep.user_id, ep.sub_org_id, ep.prefix, ep.first_name, ep.middle_name, ep.last_name, ep.suffix, ep.phone_e164, ep.roll_no, ep.roll_date,
	ep.npn_commission_no, ep.commission_valid_until, ep.commission_expiry_notice_dismissals, ep.commission_expiry_notice_snooze_until,
	ep.sc_commission_status, ep.sc_commission_status_synced_at, ep.sc_commission_status_admin_override, ep.ptr_no, ep.ptr_location,
	ep.ptr_date, ep.ibp_no, ep.ibp_date, ep.mcle_no, ep.mcle_period, ep.mcle_date, ep.notary_address, ep.home_street, ep.barangay,
	ep.city_province, ep.identity_status, ep.identity_verified_at, ep.identity_last_expired_at, ep.government_id_valid_until,
	ep.government_id_expiry_notice_dismissals, ep.government_id_expiry_notice_snooze_until, ep.latest_hyperverge_txn_id,
	ep.certificate_status, ep.certificate_id, ep.certificate_file_object_id, ep.retake_count, ep.directory_base_fee_php,
	ep.directory_specializations, ep.directory_offered_modes, ep.booking_invite_token_hash, ep.booking_invite_expires_at,
	ep.kyc_skipped_at, ep.course_completed_at, ep.created_at, ep.updated_at, ep.government_id_type, ep.government_id_expiry_kind,
	ep.client_join_token, ep.onboarding_partner_id, ep.onboarding_partner_locked, ep.sub_org_joined_at,
	ep.token_purchase_supplement_acknowledged_at, ep.firm_sub_org_id, ep.open_availability_json, 'notarioph'
from stage_notariomt_20261005.enp_profiles ep
join _mt_delta_users du on du.user_id = ep.user_id
on conflict (user_id) do nothing;

select 'post_import_delta_users' as metric, count(*) from users u join _mt_delta_users du on du.user_id = u.id
union all select 'post_import_accounts', count(*) from accounts a join _mt_delta_users du on du.user_id = a.user_id and a.platform_id = 'notarioph'
union all select 'post_import_client_profiles', count(*) from client_profiles cp join _mt_delta_users du on du.user_id = cp.user_id
union all select 'post_import_enp_profiles', count(*) from enp_profiles ep join _mt_delta_users du on du.user_id = ep.user_id;

do $$
begin
	if exists (
		select 1
		from users
		where deleted_at is null
		group by lower(email), platform_id
		having count(*) > 1
	) then
		raise exception 'Post-import duplicate active user email/platform check failed';
	end if;

	if exists (
		select 1
		from users
		where deleted_at is null and global_profile_id is not null
		group by global_profile_id, platform_id
		having count(*) > 1
	) then
		raise exception 'Post-import duplicate global profile/platform check failed';
	end if;

	if exists (
		select 1
		from global_profile_accounts
		group by provider_id, account_id
		having count(distinct global_profile_id) > 1
	) then
		raise exception 'Post-import provider account global profile check failed';
	end if;
end $$;

commit;
