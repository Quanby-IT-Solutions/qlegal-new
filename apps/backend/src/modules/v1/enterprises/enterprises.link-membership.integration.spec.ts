/**
 * T-014 (Ken): linking or unlinking a department under a company must not move, remove or change
 * the firm/enterprise or role of any of the department's members (ENPs, admins, secretaries,
 * clients). Link/unlink only touches the department's parent_id and the subtree's path.
 * Runs against a disposable loopback *_test database; skips unless QA_PG_URL is set.
 */
import { Client } from "pg"

const qaUrl = process.env.QA_PG_URL
const suite = qaUrl ? describe : describe.skip

function assertLocalTestUrl(url: string) {
	const parsed = new URL(url)
	if (!["127.0.0.1", "localhost", "[::1]"].includes(parsed.hostname)) {
		throw new Error(`Refusing non-local database host ${parsed.hostname}`)
	}
	if (!/^\/[A-Za-z0-9_]+_test$/.test(parsed.pathname)) {
		throw new Error(`Refusing database ${parsed.pathname}`)
	}
}

const COMPANY = "t14m-company"
const DEPT = "t14m-dept"
const SUBDEPT = "t14m-subdept"
const ORGS = [COMPANY, DEPT, SUBDEPT]
const USERS = {
	companyAdmin: "t14m-company-admin",
	deptAdmin: "t14m-dept-admin",
	subAdmin: "t14m-sub-admin",
	enp1: "t14m-enp-1",
	enp2: "t14m-enp-2",
	subEnp: "t14m-sub-enp",
	secretary: "t14m-secretary",
	client1: "t14m-client-1",
	client2: "t14m-client-2",
	companyClient: "t14m-company-client",
}
const USER_IDS = Object.values(USERS)

type Snapshot = {
	users: unknown[]
	enps: unknown[]
	clients: unknown[]
	secretaries: unknown[]
	orgs: { id: string; owner_id: string; status: string; kind: string }[]
}

suite("enterprise link/unlink keeps every member in place (integration)", () => {
	let pg: Client
	let svc: { relocate: (input: { nodeId: string; parentId: string | null }) => Promise<unknown> }
	let network: {
		createLinkInvite: (
			input: { parentId: string; email: string },
			actor: string,
			ctx: unknown
		) => Promise<unknown>
		acceptLinkInvite: (token: string, userId: string) => Promise<unknown>
		unlink: (input: { id: string }, actor: string, ctx: unknown) => Promise<unknown>
	}
	const sentTokens: string[] = []

	async function cleanup() {
		await pg.query(`delete from enterprise_link_invites where parent_sub_org_id = any($1)`, [ORGS])
		await pg.query(`delete from audit_events where sub_org_id = any($1)`, [ORGS])
		await pg.query(`delete from secretary_sub_org_memberships where secretary_user_id = any($1)`, [
			USER_IDS,
		])
		await pg.query(`delete from enp_profiles where user_id = any($1)`, [USER_IDS])
		await pg.query(`delete from client_profiles where user_id = any($1)`, [USER_IDS])
		await pg.query(`update sub_orgs set parent_id = null where id = any($1)`, [ORGS])
		await pg.query(`delete from sub_orgs where id = any($1)`, [ORGS])
		await pg.query(`delete from users where id = any($1)`, [USER_IDS])
	}

	async function seed() {
		for (const [key, id] of Object.entries(USERS)) {
			const role = key.endsWith("Admin")
				? "sub_org_admin"
				: key === "secretary"
					? "secretary"
					: key.startsWith("enp") || key === "subEnp"
						? "enp"
						: "none"
			await pg.query(
				`insert into users (id, name, email, platform_role, active_workspace) values ($1, $1, $1 || '@t014.test', $2, 'firm')`,
				[id, role]
			)
		}
		const org = (id: string, owner: string, parent: string | null, path: string, tag: string) =>
			pg.query(
				`insert into sub_orgs (id, owner_id, name, kind, parent_id, path, status, enterprise_tag) values ($1, $2, $1, 'firm', $3, $4, 'active', $5)`,
				[id, owner, parent, path, tag]
			)
		await org(COMPANY, USERS.companyAdmin, null, `/${COMPANY}`, "company")
		await org(DEPT, USERS.deptAdmin, null, `/${DEPT}`, "department")
		await org(SUBDEPT, USERS.subAdmin, DEPT, `/${DEPT}/${SUBDEPT}`, "department")
		for (const [user, firm] of [
			[USERS.enp1, DEPT],
			[USERS.enp2, DEPT],
			[USERS.subEnp, SUBDEPT],
		] as const) {
			await pg.query(
				`insert into enp_profiles (user_id, sub_org_id, firm_sub_org_id, first_name, last_name) values ($1, $2, $2, 'Enp', $1)`,
				[user, firm]
			)
		}
		for (const [user, firm] of [
			[USERS.client1, DEPT],
			[USERS.client2, SUBDEPT],
			[USERS.companyClient, COMPANY],
		] as const) {
			await pg.query(
				`insert into client_profiles (user_id, firm_sub_org_id, first_name, last_name) values ($1, $2, 'Client', $1)`,
				[user, firm]
			)
		}
		await pg.query(
			`insert into secretary_sub_org_memberships (secretary_user_id, sub_org_id, kind, created_by_user_id) values ($1, $2, 'enterprise', $3)`,
			[USERS.secretary, DEPT, USERS.deptAdmin]
		)
	}

	async function snapshot(): Promise<Snapshot> {
		const q = async <T>(text: string): Promise<T[]> =>
			(await pg.query(text, [USER_IDS])).rows as T[]
		return {
			users: await q(
				`select id, platform_role, active_workspace, deleted_at from users where id = any($1) order by id`
			),
			enps: await q(
				`select user_id, sub_org_id, firm_sub_org_id from enp_profiles where user_id = any($1) order by user_id`
			),
			clients: await q(
				`select user_id, firm_sub_org_id, invited_by_enp_user_id from client_profiles where user_id = any($1) order by user_id`
			),
			secretaries: await q(
				`select secretary_user_id, sub_org_id, kind from secretary_sub_org_memberships where secretary_user_id = any($1) order by secretary_user_id`
			),
			orgs: (
				await pg.query(
					`select id, owner_id, status, kind, deleted_at from sub_orgs where id = any($1) order by id`,
					[ORGS]
				)
			).rows,
		}
	}

	async function tree() {
		const { rows } = await pg.query<{ id: string; parent_id: string | null; path: string }>(
			`select id, parent_id, path from sub_orgs where id = any($1) order by id`,
			[ORGS]
		)
		return Object.fromEntries(rows.map(r => [r.id, { parentId: r.parent_id, path: r.path }]))
	}

	// Restore what beforeAll overwrites so later specs in this worker see the original env.
	const ENV_KEYS = [
		"DATABASE_URL",
		"NODE_ENV",
		"CORS_ORIGINS",
		"BETTER_AUTH_SECRET",
		"BETTER_AUTH_TRUSTED_ORIGINS",
	] as const
	const savedEnv = Object.fromEntries(ENV_KEYS.map(k => [k, process.env[k]]))
	afterAll(() => {
		for (const k of ENV_KEYS) {
			if (savedEnv[k] === undefined) delete process.env[k]
			else process.env[k] = savedEnv[k]
		}
	})

	beforeAll(async () => {
		if (!qaUrl) return
		assertLocalTestUrl(qaUrl)
		process.env.DATABASE_URL = qaUrl
		process.env.NODE_ENV = "test"
		process.env.CORS_ORIGINS = "http://localhost"
		process.env.BETTER_AUTH_SECRET = "placeholder-not-a-secret-t014-membership-0000"
		process.env.BETTER_AUTH_TRUSTED_ORIGINS = "http://localhost"
		pg = new Client({ connectionString: qaUrl })
		await pg.connect()
		await cleanup()
		await seed()
		const { EnterprisesService } = await import("./enterprises.service")
		svc = new EnterprisesService({} as never, {} as never, {} as never)
		const { EnterpriseNetworkService } = await import("./enterprise-network.service")
		const email = {
			sendTransactional: async (_to: string, _template: string, vars: Record<string, string>) => {
				const token = vars.inviteUrl?.split("/").pop()
				if (token) sentTokens.push(token)
			},
		}
		network = new EnterpriseNetworkService(email as never, svc as never) as never
	})

	afterAll(async () => {
		if (!pg) return
		await cleanup()
		await pg.end()
		const { dbPool } = (await import("@/common/database/database.client")) as unknown as {
			dbPool?: { end: () => Promise<void> }
		}
		await dbPool?.end?.()
	})

	it("link then unlink changes only parent_id/path", async () => {
		const before = await snapshot()

		await svc.relocate({ nodeId: DEPT, parentId: COMPANY })
		expect(await tree()).toEqual({
			[COMPANY]: { parentId: null, path: `/${COMPANY}` },
			[DEPT]: { parentId: COMPANY, path: `/${COMPANY}/${DEPT}` },
			[SUBDEPT]: { parentId: DEPT, path: `/${COMPANY}/${DEPT}/${SUBDEPT}` },
		})
		expect(await snapshot()).toEqual(before)

		await svc.relocate({ nodeId: DEPT, parentId: null })
		expect(await tree()).toEqual({
			[COMPANY]: { parentId: null, path: `/${COMPANY}` },
			[DEPT]: { parentId: null, path: `/${DEPT}` },
			[SUBDEPT]: { parentId: DEPT, path: `/${DEPT}/${SUBDEPT}` },
		})
		expect(await snapshot()).toEqual(before)
	})

	it("invite accept (link) and leave (unlink) change only parent_id/path", async () => {
		const before = await snapshot()
		const companyCtx = {
			userId: USERS.companyAdmin,
			role: "sub_org_admin",
			subOrgIds: [COMPANY],
			adminSubOrgIds: [COMPANY],
		}
		await network.createLinkInvite(
			{ parentId: COMPANY, email: `${USERS.deptAdmin}@t014.test` },
			USERS.companyAdmin,
			companyCtx
		)
		const token = sentTokens.at(-1)!
		await network.acceptLinkInvite(token, USERS.deptAdmin)
		expect((await tree())[DEPT]).toEqual({ parentId: COMPANY, path: `/${COMPANY}/${DEPT}` })
		expect(await snapshot()).toEqual(before)

		const deptCtx = {
			userId: USERS.deptAdmin,
			role: "sub_org_admin",
			subOrgIds: [DEPT, SUBDEPT],
			adminSubOrgIds: [DEPT, SUBDEPT],
		}
		await network.unlink({ id: DEPT }, USERS.deptAdmin, deptCtx)
		expect((await tree())[DEPT]).toEqual({ parentId: null, path: `/${DEPT}` })
		expect((await tree())[SUBDEPT]).toEqual({ parentId: DEPT, path: `/${DEPT}/${SUBDEPT}` })
		expect(await snapshot()).toEqual(before)
	})
})
