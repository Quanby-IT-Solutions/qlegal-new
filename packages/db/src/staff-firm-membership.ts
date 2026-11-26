import { sql, type SQL } from "drizzle-orm"

/** Anything that can run raw SQL: the Drizzle client or a transaction handle. */
type SqlExecutor = {
	execute: (query: ReturnType<typeof sql>) => Promise<{ rows: unknown[] }>
}

export type ForeignFirmMembership = { membership: "client" | "enp"; subOrgId: string }

function idList(ids: string[]): SQL {
	return sql.join(
		ids.map(id => sql`${id}`),
		sql`, `
	)
}

/**
 * T-014 H1 (minimal F4): a client or ENP firm membership that is foreign to the tree the user
 * administers (or is about to). Not foreign:
 * - any org in a tree anchor's subtree (the anchor itself and its descendants), and
 * - any ANCESTOR of a tree anchor or of an `ancestorsOfIds` org (techlead L-b: a client/ENP of
 *   parent X may administer X's child; the admin scope itself stays owned + descendants).
 * Tree anchors are every live org the user owns plus `treeRootIds` (e.g. the invited org).
 * `ancestorsOfIds` is for an org that doesn't exist yet: pass its parent (the parent and its
 * ancestors are allowed, siblings are not). Deleted or non-firm orgs never count.
 * Returns the first foreign membership, or null.
 */
export async function findForeignFirmMembership(
	db: SqlExecutor,
	input: { userId: string; treeRootIds?: string[]; ancestorsOfIds?: string[] }
): Promise<ForeignFirmMembership | null> {
	const roots = (input.treeRootIds ?? []).filter(Boolean)
	const ancestorsOf = (input.ancestorsOfIds ?? []).filter(Boolean)
	const rootFilter = roots.length > 0 ? sql` or s.id in (${idList(roots)})` : sql``
	const ancestorAnchors =
		ancestorsOf.length > 0
			? sql`select coalesce(nullif(s.path, ''), '/' || s.id) as anchor_path
				from sub_orgs s where s.deleted_at is null and s.id in (${idList(ancestorsOf)})`
			: sql`select null::text as anchor_path where false`
	const result = await db.execute(sql`
		with tree_anchors as (
			select coalesce(nullif(s.path, ''), '/' || s.id) as anchor_path
			from sub_orgs s
			where s.deleted_at is null
				and (s.owner_id = ${input.userId}${rootFilter})
		),
		ancestor_anchors as (${ancestorAnchors}),
		memberships as (
			select 'client'::text as membership, cp.firm_sub_org_id as sub_org_id
			from client_profiles cp
			where cp.user_id = ${input.userId} and cp.firm_sub_org_id is not null
			union all
			select 'enp', ep.firm_sub_org_id
			from enp_profiles ep
			where ep.user_id = ${input.userId} and ep.firm_sub_org_id is not null
			union all
			select 'enp', ep.sub_org_id
			from enp_profiles ep
			where ep.user_id = ${input.userId} and ep.sub_org_id is not null
		),
		member_firms as (
			select m.membership, m.sub_org_id, coalesce(nullif(f.path, ''), '/' || f.id) as firm_path
			from memberships m
			join sub_orgs f on f.id = m.sub_org_id and f.deleted_at is null and f.kind = 'firm'
		)
		select mf.membership, mf.sub_org_id as "subOrgId"
		from member_firms mf
		where not exists (
			select 1 from tree_anchors t
			where mf.firm_path = t.anchor_path
				or left(mf.firm_path, length(t.anchor_path) + 1) = t.anchor_path || '/'
				or left(t.anchor_path, length(mf.firm_path) + 1) = mf.firm_path || '/'
		)
		and not exists (
			select 1 from ancestor_anchors a
			where mf.firm_path = a.anchor_path
				or left(a.anchor_path, length(mf.firm_path) + 1) = mf.firm_path || '/'
		)
		order by mf.membership, mf.sub_org_id
		limit 1
	`)
	const row = result.rows[0] as ForeignFirmMembership | undefined
	return row ?? null
}
