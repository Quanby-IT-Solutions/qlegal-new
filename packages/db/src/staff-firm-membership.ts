import { sql } from "drizzle-orm"

/** Anything that can run raw SQL: the Drizzle client or a transaction handle. */
type SqlExecutor = {
	execute: (query: ReturnType<typeof sql>) => Promise<{ rows: unknown[] }>
}

export type ForeignFirmMembership = { membership: "client" | "enp"; subOrgId: string }

/**
 * T-014 H1 (minimal F4 piece): a client or ENP firm membership outside the tree the user would
 * administer. The tree is every live org the user owns plus `treeRootIds` (e.g. the org they are
 * being made admin of), each with its descendants. Memberships in deleted or non-firm orgs don't
 * count. Returns the first foreign membership, or null.
 */
export async function findForeignFirmMembership(
	db: SqlExecutor,
	input: { userId: string; treeRootIds?: string[] }
): Promise<ForeignFirmMembership | null> {
	const roots = input.treeRootIds ?? []
	const rootFilter =
		roots.length > 0
			? sql` or s.id in (${sql.join(
					roots.map(id => sql`${id}`),
					sql`, `
				)})`
			: sql``
	const result = await db.execute(sql`
		with tree_roots as (
			select coalesce(nullif(s.path, ''), '/' || s.id) as root_path
			from sub_orgs s
			where s.deleted_at is null
				and (s.owner_id = ${input.userId}${rootFilter})
		),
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
		)
		select m.membership, m.sub_org_id as "subOrgId"
		from memberships m
		join sub_orgs f on f.id = m.sub_org_id and f.deleted_at is null and f.kind = 'firm'
		where not exists (
			select 1 from tree_roots t
			where coalesce(nullif(f.path, ''), '/' || f.id) = t.root_path
				or left(coalesce(nullif(f.path, ''), '/' || f.id), length(t.root_path) + 1) = t.root_path || '/'
		)
		order by m.membership, m.sub_org_id
		limit 1
	`)
	const row = result.rows[0] as ForeignFirmMembership | undefined
	return row ?? null
}
