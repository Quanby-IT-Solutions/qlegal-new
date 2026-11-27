/**
 * T-014: department link invites, link impact, unlink, bookings field scoping, enterprise
 * clients (invite / revoke / remove / join link) and F3 transfer consent.
 * Runs against a disposable loopback *_test database; skips unless QA_PG_URL is set.
 * Email is a local stub; nothing leaves the machine.
 */
import { randomBytes } from "node:crypto"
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

const ORG = {
	company: "t14n-company",
	dept: "t14n-dept",
	subdept: "t14n-subdept",
	other: "t14n-other",
	deep1: "t14n-deep1",
	deep2: "t14n-deep2",
	deep3: "t14n-deep3",
	indepPersonal: "t14n-indep-personal",
}
const ORGS = Object.values(ORG)
const U = {
	cAdmin: "t14n-c-admin",
	dAdmin: "t14n-d-admin",
	sAdmin: "t14n-s-admin",
	oAdmin: "t14n-o-admin",
	deepAdmin: "t14n-deep-admin",
	nobody: "t14n-nobody",
	staff: "t14n-staff",
	dEnp: "t14n-d-enp",
	subEnp: "t14n-sub-enp",
	oEnp: "t14n-o-enp",
	indepEnp: "t14n-indep-enp",
	companyClient: "t14n-company-client",
	otherClient: "t14n-other-client",
}
const USER_IDS = Object.values(U)
const mail = (id: string) => `${id}@t014.test`

type Sent = { to: string; template: string; vars: Record<string, string> }

suite("T-014 enterprise network (integration)", () => {
	let pg: Client
	const sent: Sent[] = []
	const attach = jest.fn(async () => true)
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	let svc: any
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	let network: any
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	let clients: any

	const platform = { userId: U.staff, role: "admin", subOrgIds: [] as string[] }
	const companyCtx = {
		userId: U.cAdmin,
		role: "sub_org_admin",
		subOrgIds: [ORG.company, ORG.dept, ORG.subdept],
		adminSubOrgIds: [ORG.company, ORG.dept, ORG.subdept],
	}
	const deptCtx = {
		userId: U.dAdmin,
		role: "sub_org_admin",
		subOrgIds: [ORG.dept, ORG.subdept],
		adminSubOrgIds: [ORG.dept, ORG.subdept],
	}
	const otherCtx = {
		userId: U.oAdmin,
		role: "sub_org_admin",
		subOrgIds: [ORG.other],
		adminSubOrgIds: [ORG.other],
	}

	async function cleanup() {
		await pg.query(`delete from appointments where client_user_id = any($1)`, [USER_IDS])
		await pg.query(`delete from enterprise_link_invites where parent_sub_org_id = any($1)`, [ORGS])
		await pg.query(`delete from enterprise_enp_invites where sub_org_id = any($1)`, [ORGS])
		await pg.query(`delete from firm_client_invites where sub_org_id = any($1)`, [ORGS])
		await pg.query(
			`delete from audit_events where sub_org_id = any($1) or actor_user_id = any($2)`,
			[ORGS, USER_IDS]
		)
		await pg.query(`delete from enp_profiles where user_id = any($1)`, [USER_IDS])
		await pg.query(`delete from client_profiles where user_id = any($1)`, [USER_IDS])
		await pg.query(`update sub_orgs set parent_id = null where id = any($1)`, [ORGS])
		await pg.query(`delete from sub_orgs where id = any($1)`, [ORGS])
		await pg.query(`delete from users where id = any($1) or lower(email) like 't14n-%'`, [USER_IDS])
	}

	async function seed() {
		const roles: Record<string, string> = {
			[U.cAdmin]: "sub_org_admin",
			[U.dAdmin]: "sub_org_admin",
			[U.sAdmin]: "sub_org_admin",
			[U.oAdmin]: "sub_org_admin",
			[U.deepAdmin]: "sub_org_admin",
			[U.staff]: "admin",
		}
		for (const id of USER_IDS) {
			await pg.query(
				`insert into users (id, name, email, platform_role, email_verified) values ($1, $1, $2, $3, true)`,
				[id, mail(id), roles[id] ?? "none"]
			)
		}
		const org = (id: string, owner: string, parent: string | null, path: string, kind = "firm") =>
			pg.query(
				`insert into sub_orgs (id, owner_id, name, kind, parent_id, path, status) values ($1, $2, $1, $3, $4, $5, 'active')`,
				[id, owner, kind, parent, path]
			)
		await org(ORG.company, U.cAdmin, null, `/${ORG.company}`)
		await org(ORG.dept, U.dAdmin, null, `/${ORG.dept}`)
		await org(ORG.subdept, U.sAdmin, ORG.dept, `/${ORG.dept}/${ORG.subdept}`)
		await org(ORG.other, U.oAdmin, null, `/${ORG.other}`)
		await org(ORG.deep1, U.deepAdmin, null, `/${ORG.deep1}`)
		await org(ORG.deep2, U.deepAdmin, ORG.deep1, `/${ORG.deep1}/${ORG.deep2}`)
		await org(ORG.deep3, U.deepAdmin, ORG.deep2, `/${ORG.deep1}/${ORG.deep2}/${ORG.deep3}`)
		await org(ORG.indepPersonal, U.indepEnp, null, `/${ORG.indepPersonal}`, "personal")
		for (const [user, sub, firm] of [
			[U.dEnp, ORG.dept, ORG.dept],
			[U.subEnp, ORG.subdept, ORG.subdept],
			[U.oEnp, ORG.other, ORG.other],
			[U.indepEnp, ORG.indepPersonal, null],
		] as const) {
			await pg.query(
				`insert into enp_profiles (user_id, sub_org_id, firm_sub_org_id, first_name, last_name) values ($1, $2, $3, 'Enp', $1)`,
				[user, sub, firm]
			)
		}
		for (const [user, firm] of [
			[U.companyClient, ORG.company],
			[U.otherClient, ORG.other],
		] as const) {
			await pg.query(
				`insert into client_profiles (user_id, firm_sub_org_id, first_name, last_name) values ($1, $2, 'Client', $1)`,
				[user, firm]
			)
		}
	}

	const lastToken = () => sent.at(-1)!.vars.inviteUrl!.split("/").pop()!

	async function rejection(promise: Promise<unknown>) {
		try {
			await promise
		} catch (error) {
			const e = error as { getStatus?: () => number; message: string }
			return { status: e.getStatus?.(), message: e.message }
		}
		throw new Error("expected a rejection")
	}

	/** Company admin asks the Other-enterprise ENP for consent; returns the emailed token. */
	async function sendConsent(): Promise<string> {
		const result = await svc.transferMember(
			{ id: ORG.company, email: mail(U.oEnp), sendConsentInvite: true },
			U.cAdmin,
			companyCtx
		)
		expect(result.outcome).toBe("consent_sent")
		expect(sent.at(-1)).toMatchObject({
			to: mail(U.oEnp),
			template: "enterprise_enp_transfer_consent",
		})
		return lastToken()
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
		process.env.BETTER_AUTH_SECRET = "placeholder-not-a-secret-t014-network-00000000"
		process.env.BETTER_AUTH_TRUSTED_ORIGINS = "http://localhost"
		pg = new Client({ connectionString: qaUrl })
		await pg.connect()
		await cleanup()
		await seed()
		const email = {
			sendTransactional: async (to: string, template: string, vars: Record<string, string>) => {
				sent.push({ to, template, vars })
			},
		}
		const { EnterprisesService } = await import("./enterprises.service")
		const { EnterpriseNetworkService } = await import("./enterprise-network.service")
		const { FirmClientInviteService } =
			await import("../firm-client-invite/firm-client-invite.service")
		svc = new EnterprisesService(
			email as never,
			{ attachExistingEnpByEmail: attach } as never,
			{} as never
		)
		network = new EnterpriseNetworkService(email as never, svc)
		clients = new FirmClientInviteService(email as never)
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

	describe("link invites", () => {
		it("refuses emails without a linkable root enterprise", async () => {
			await expect(
				network.createLinkInvite(
					{ parentId: ORG.company, email: mail(U.nobody) },
					U.cAdmin,
					companyCtx
				)
			).rejects.toThrow("No root enterprise is registered to this admin email.")
			await expect(
				network.createLinkInvite(
					{ parentId: ORG.company, email: "missing@t014.test" },
					U.cAdmin,
					companyCtx
				)
			).rejects.toThrow("No root enterprise is registered to this admin email.")
			await expect(
				network.createLinkInvite(
					{ parentId: ORG.company, email: mail(U.cAdmin) },
					U.cAdmin,
					companyCtx
				)
			).rejects.toThrow("already in your tree")
			await expect(
				network.createLinkInvite(
					{ parentId: ORG.company, email: mail(U.deepAdmin) },
					U.cAdmin,
					companyCtx
				)
			).rejects.toThrow("deeper than 3 levels")
			// A sub-enterprise owner (not a root) can't be pulled out of another tree.
			await expect(
				network.createLinkInvite(
					{ parentId: ORG.company, email: mail(U.sAdmin) },
					U.cAdmin,
					companyCtx
				)
			).rejects.toThrow("No root enterprise is registered to this admin email.")
		})

		it("an out-of-scope admin can't invite for another enterprise", async () => {
			await expect(
				network.createLinkInvite(
					{ parentId: ORG.company, email: mail(U.dAdmin) },
					U.oAdmin,
					otherCtx
				)
			).rejects.toThrow("You cannot manage this enterprise")
		})

		it("only the invited root owner can accept, once", async () => {
			const invite = await network.createLinkInvite(
				{ parentId: ORG.company, email: mail(U.dAdmin) },
				U.cAdmin,
				companyCtx
			)
			expect(invite).toMatchObject({
				status: "pending",
				childId: ORG.dept,
				parentName: ORG.company,
			})
			expect(sent.at(-1)).toMatchObject({ to: mail(U.dAdmin), template: "enterprise_link_invite" })
			const token = lastToken()
			expect(sent.at(-1)!.vars.inviteUrl).toContain("/join/enterprise-link/")

			await expect(
				network.createLinkInvite(
					{ parentId: ORG.company, email: mail(U.dAdmin) },
					U.cAdmin,
					companyCtx
				)
			).rejects.toThrow("pending invite already exists")

			const wrong = await network.resolveLinkInvite(token, U.oAdmin)
			expect(wrong.canAccept).toBe(false)
			expect(wrong.reason).toContain("signed in as")
			await expect(network.acceptLinkInvite(token, U.oAdmin)).rejects.toThrow("signed in as")

			const ok = await network.resolveLinkInvite(token, U.dAdmin)
			expect(ok).toMatchObject({ canAccept: true, childId: ORG.dept, parentName: ORG.company })

			await expect(network.acceptLinkInvite(token, U.dAdmin)).resolves.toMatchObject({
				parentName: ORG.company,
				childName: ORG.dept,
			})
			const { rows } = await pg.query(`select parent_id, path from sub_orgs where id = $1`, [
				ORG.subdept,
			])
			expect(rows[0]).toEqual({
				parent_id: ORG.dept,
				path: `/${ORG.company}/${ORG.dept}/${ORG.subdept}`,
			})
			await expect(network.acceptLinkInvite(token, U.dAdmin)).rejects.toThrow(
				"This invite is no longer valid."
			)
		})

		it("expired invites can't be accepted; decline works for the invitee", async () => {
			const invite = await network.createLinkInvite(
				{ parentId: ORG.company, email: mail(U.oAdmin) },
				U.cAdmin,
				companyCtx
			)
			const token = lastToken()
			// Timestamps are stored without a zone, in UTC (the app's convention).
			await pg.query(
				`update enterprise_link_invites set expires_at = (now() at time zone 'utc') - interval '1 minute' where id = $1`,
				[invite.id]
			)
			await expect(network.acceptLinkInvite(token, U.oAdmin)).rejects.toThrow("expired")
			const resent = await network.resendLinkInvite(invite.id, U.cAdmin, companyCtx)
			expect(resent.status).toBe("pending")
			const fresh = lastToken()
			expect(fresh).not.toBe(token)
			await expect(network.declineLinkInvite(fresh, U.dAdmin)).rejects.toThrow("another account")
			await expect(network.declineLinkInvite(fresh, U.oAdmin)).resolves.toMatchObject({ ok: true })
			const list = await network.listLinkInvites(ORG.company, companyCtx)
			expect(list.find((row: { id: string }) => row.id === invite.id)?.status).toBe("declined")
		})
	})

	describe("impact, bookings and unlink", () => {
		beforeAll(async () => {
			const appt = (id: string, status: string, scheduled: string) =>
				pg.query(
					`insert into appointments (id, client_user_id, enp_user_id, workspace_sub_org_id, enp_firm_sub_org_id, pairing_basis, title, status, scheduled_at, notarization_type, session_mode)
					 values ($1, $2, $3, $4, $5, 'enterprise_pool', 'T14 booking', $6, $7, 'acknowledgment', 'remote')`,
					[id, U.companyClient, U.dEnp, ORG.company, ORG.dept, status, scheduled]
				)
			await appt("00000000-0000-4000-8000-000000014001", "confirmed", "2026-12-01T02:00:00Z")
			await appt("00000000-0000-4000-8000-000000014002", "ended", "2026-11-20T02:00:00Z")
		})

		it("link-impact counts clients, notaries and in-flight pool jobs", async () => {
			const impact = await network.linkImpact({ id: ORG.dept }, platform)
			expect(impact).toMatchObject({
				childId: ORG.dept,
				currentParentId: ORG.company,
				parentId: null,
				clientCount: 1,
				notaryCount: 2,
				inFlight: { appointments: 1, reviews: 0 },
				allowed: true,
			})
			const cycle = await network.linkImpact({ id: ORG.dept, parentId: ORG.subdept }, platform)
			expect(cycle).toMatchObject({ allowed: false, reason: "This move would create a cycle." })
			const deep = await network.linkImpact({ id: ORG.deep1, parentId: ORG.company }, platform)
			expect(deep).toMatchObject({
				allowed: false,
				reason: "This move would go deeper than 3 levels.",
			})
		})

		it("department admins get booking fields only; company admins may see the client email", async () => {
			const dept = await network.listBookings({}, deptCtx)
			expect(dept.departmentView).toBe(true)
			expect(dept.parentName).toBe(ORG.company)
			expect(dept.items).toHaveLength(2)
			for (const item of dept.items) {
				expect(item.clientEmail).toBeNull()
				expect(item.clientName).toBe(`Client ${U.companyClient}`)
				expect(item.companyName).toBe(ORG.company)
				expect(item.notaryEnterpriseName).toBe(ORG.dept)
			}
			expect(JSON.stringify(dept)).not.toContain(mail(U.companyClient))
			expect(Object.keys(dept.items[0]).sort()).toEqual(
				[
					"clientEmail",
					"clientName",
					"companyName",
					"id",
					"notaryEnterpriseName",
					"notaryName",
					"pool",
					"scheduledAt",
					"status",
					"type",
				].sort()
			)

			const inProgress = await network.listBookings({ filter: "in_progress" }, deptCtx)
			expect(inProgress.items.map((i: { status: string }) => i.status)).toEqual(["confirmed"])

			const company = await network.listBookings({}, companyCtx)
			expect(company.departmentView).toBe(false)
			expect(company.items[0].clientEmail).toBe(mail(U.companyClient))

			const other = await network.listBookings({}, otherCtx)
			expect(other.items).toHaveLength(0)
		})

		it("unlink is refused out of scope, and leaves in-flight jobs untouched", async () => {
			await expect(network.unlink({ id: ORG.dept }, U.oAdmin, otherCtx)).rejects.toThrow(
				"You cannot manage this enterprise"
			)
			const subCtx = {
				userId: U.sAdmin,
				role: "sub_org_admin",
				subOrgIds: [ORG.subdept],
				adminSubOrgIds: [ORG.subdept],
			}
			// The sub-department owner can leave its own parent (department), not unlink the department.
			await expect(network.unlink({ id: ORG.dept }, U.sAdmin, subCtx)).rejects.toThrow(
				"You cannot manage this enterprise"
			)
			const result = await network.unlink({ id: ORG.dept }, U.dAdmin, deptCtx)
			expect(result).toEqual({ ok: true, inFlight: { appointments: 1, reviews: 0 } })
			const { rows } = await pg.query(
				`select status, workspace_sub_org_id, enp_firm_sub_org_id, pairing_basis from appointments where client_user_id = $1 order by scheduled_at`,
				[U.companyClient]
			)
			expect(rows).toEqual([
				{
					status: "ended",
					workspace_sub_org_id: ORG.company,
					enp_firm_sub_org_id: ORG.dept,
					pairing_basis: "enterprise_pool",
				},
				{
					status: "confirmed",
					workspace_sub_org_id: ORG.company,
					enp_firm_sub_org_id: ORG.dept,
					pairing_basis: "enterprise_pool",
				},
			])
			const { rows: audit } = await pg.query(
				`select event_type, payload from audit_events where sub_org_id = $1 and event_type = 'enterprise_unlinked'`,
				[ORG.dept]
			)
			expect(audit[0].payload).toMatchObject({ fromParentId: ORG.company, mode: "leave" })
			await expect(network.unlink({ id: ORG.dept }, U.dAdmin, deptCtx)).rejects.toThrow(
				"not under a parent"
			)
		})
	})

	describe("enterprise clients", () => {
		it("refuses staff, ENP and other-enterprise emails", async () => {
			await expect(
				clients.invite({ subOrgId: ORG.company, email: mail(U.staff) }, companyCtx)
			).rejects.toThrow("This email belongs to a staff account")
			await expect(
				clients.invite({ subOrgId: ORG.company, email: mail(U.cAdmin) }, companyCtx)
			).rejects.toThrow("This email belongs to a staff account")
			await expect(
				clients.invite({ subOrgId: ORG.company, email: mail(U.dEnp) }, companyCtx)
			).rejects.toThrow("ENPs join as notaries")
			await expect(
				clients.invite({ subOrgId: ORG.company, email: mail(U.otherClient) }, companyCtx)
			).rejects.toThrow("already belongs to another enterprise")
			await expect(
				clients.invite({ subOrgId: ORG.company, email: "x@t014.test" }, deptCtx)
			).rejects.toThrow("You can only invite clients to your own firm")
		})

		it("lists pending, expired, revoked and joined clients with the inviting admin", async () => {
			const a = await clients.invite(
				{ subOrgId: ORG.company, email: "t14n-new-a@t014.test", name: "New A" },
				companyCtx,
				{ invitedByUserId: U.cAdmin }
			)
			const b = await clients.invite(
				{ subOrgId: ORG.company, email: "t14n-new-b@t014.test" },
				companyCtx,
				{ invitedByUserId: U.cAdmin }
			)
			const c = await clients.invite(
				{ subOrgId: ORG.company, email: "t14n-new-c@t014.test" },
				companyCtx,
				{ invitedByUserId: U.cAdmin }
			)
			await clients.revoke(b.id, companyCtx)
			await pg.query(
				`update firm_client_invites set expires_at = (now() at time zone 'utc') - interval '1 hour' where id = $1`,
				[c.id]
			)
			const rows = await clients.listForEnterprise(ORG.company, companyCtx)
			const byEmail = Object.fromEntries(
				rows.map((row: { email: string }) => [row.email, row])
			) as Record<string, { status: string; invitedByName: string | null }>
			expect(byEmail["t14n-new-a@t014.test"]).toMatchObject({
				status: "pending",
				invitedByName: U.cAdmin,
			})
			expect(byEmail["t14n-new-b@t014.test"]!.status).toBe("revoked")
			expect(byEmail["t14n-new-c@t014.test"]!.status).toBe("expired")
			expect(byEmail[mail(U.companyClient)]!.status).toBe("joined")
			await expect(clients.resend(b.id, companyCtx)).rejects.toThrow("This invite was revoked")
			await expect(clients.resend(c.id, companyCtx)).resolves.toMatchObject({ ok: true })
			expect(a.email).toBe("t14n-new-a@t014.test")
		})

		it("removes a member without touching other data, and rotates the join link", async () => {
			await expect(
				clients.removeClient({ subOrgId: ORG.company, userId: U.otherClient }, companyCtx)
			).rejects.toThrow("not a member")
			await clients.removeClient({ subOrgId: ORG.company, userId: U.companyClient }, companyCtx)
			const { rows } = await pg.query(
				`select firm_sub_org_id from client_profiles where user_id = $1`,
				[U.companyClient]
			)
			expect(rows[0].firm_sub_org_id).toBeNull()
			expect(sent.at(-1)).toMatchObject({
				to: mail(U.companyClient),
				template: "firm_client_removed",
			})

			const first = await clients.ensureEnterpriseJoinLink(ORG.company, companyCtx)
			const again = await clients.ensureEnterpriseJoinLink(ORG.company, companyCtx)
			expect(again.inviteUrl).toBe(first.inviteUrl)
			const rotated = await clients.ensureEnterpriseJoinLink(ORG.company, companyCtx, {
				rotate: true,
			})
			expect(rotated.inviteUrl).not.toBe(first.inviteUrl)
			const oldToken = first.inviteUrl.split("/").pop()
			await expect(clients.resolve(oldToken)).rejects.toThrow()
			await expect(clients.resolve(rotated.inviteUrl.split("/").pop())).resolves.toMatchObject({
				kind: "qr",
				orgName: ORG.company,
			})
		})
	})

	describe("H1: staff can't take over a firm by joining as a client", () => {
		it("a sub_org_admin, platform admin or ENP joining through a client link is refused, unchanged", async () => {
			const link = await clients.ensureEnterpriseJoinLink(ORG.company, companyCtx)
			const token = link.inviteUrl.split("/").pop()!
			for (const userId of [U.oAdmin, U.staff, U.dEnp]) {
				expect(
					await rejection(
						clients.accept(
							{ token, firstName: "Try", lastName: "Join", email: mail(userId) },
							{ userId }
						)
					)
				).toEqual({ status: 403, message: "This join link is for clients." })
			}
			const { rows } = await pg.query(
				`select user_id from client_profiles where user_id = any($1)`,
				[[U.oAdmin, U.staff, U.dEnp]]
			)
			expect(rows).toEqual([])
			const { rows: users } = await pg.query(
				`select id, platform_role, active_workspace from users where id = any($1) order by id`,
				[[U.oAdmin, U.staff]]
			)
			expect(users.map((u: { platform_role: string }) => u.platform_role).sort()).toEqual([
				"admin",
				"sub_org_admin",
			])
		})

		it("enterprise scope ignores the active workspace / client firm in subOrgIds", async () => {
			// As if the Other admin's session had the Company in subOrgIds through a client membership.
			const hijacked = {
				userId: U.oAdmin,
				role: "sub_org_admin",
				subOrgIds: [ORG.other, ORG.company],
				adminSubOrgIds: [ORG.other],
				activeSubOrgId: ORG.company,
			}
			expect(await rejection(svc.requireEnterprise(ORG.company, hijacked))).toMatchObject({
				status: 403,
			})
			await expect(
				clients.invite({ subOrgId: ORG.company, email: "t14n-h1@t014.test" }, hijacked)
			).rejects.toThrow("You can only invite clients to your own firm")
			const pending = await clients.invite(
				{ subOrgId: ORG.company, email: "t14n-h1b@t014.test" },
				companyCtx,
				{ invitedByUserId: U.cAdmin }
			)
			expect(await rejection(clients.revoke(pending.id, hijacked))).toMatchObject({ status: 403 })
			expect(await rejection(clients.resend(pending.id, hijacked))).toMatchObject({ status: 403 })
			await expect(svc.requireEnterprise(ORG.other, hijacked)).resolves.toMatchObject({
				id: ORG.other,
			})
		})
	})

	describe("LOW: client invite CAS and resend audit", () => {
		const joiner = "t14n-cas-joiner"
		const joinerEmail = `${joiner}@t014.test`

		async function clearJoiner() {
			await pg.query(`delete from client_profiles where user_id = $1`, [joiner])
			await pg.query(`delete from firm_client_invites where lower(email) = $1`, [joinerEmail])
			await pg.query(`delete from users where id = $1`, [joiner])
		}

		afterEach(clearJoiner)

		it("a revoke racing an accept never leaves an invite both accepted and revoked", async () => {
			for (let i = 0; i < 4; i++) {
				await clearJoiner()
				await pg.query(
					`insert into users (id, name, email, platform_role, email_verified) values ($1, $1, $2, 'none', true)`,
					[joiner, joinerEmail]
				)
				const invite = await clients.invite(
					{ subOrgId: ORG.company, email: joinerEmail },
					companyCtx,
					{ invitedByUserId: U.cAdmin }
				)
				const token = lastToken()
				await Promise.allSettled([
					clients.revoke(invite.id, companyCtx),
					clients.accept(
						{ token, firstName: "Cas", lastName: "Joiner", email: joinerEmail },
						{ userId: joiner }
					),
				])
				const { rows } = await pg.query(
					`select accepted_at is not null as accepted, revoked_at is not null as revoked
					 from firm_client_invites where id = $1`,
					[invite.id]
				)
				expect(rows[0].accepted && rows[0].revoked).toBe(false)
				const { rows: profiles } = await pg.query(
					`select firm_sub_org_id from client_profiles where user_id = $1`,
					[joiner]
				)
				// Joined iff accepted.
				expect(profiles.length > 0 && profiles[0].firm_sub_org_id === ORG.company).toBe(
					rows[0].accepted
				)
			}
		})

		it("revoking an accepted invite is refused; resending a revoked one is refused", async () => {
			const invite = await clients.invite(
				{ subOrgId: ORG.company, email: joinerEmail },
				companyCtx,
				{ invitedByUserId: U.cAdmin }
			)
			await pg.query(`update firm_client_invites set accepted_at = now() where id = $1`, [
				invite.id,
			])
			expect(await rejection(clients.revoke(invite.id, companyCtx))).toEqual({
				status: 400,
				message: "This invite has already been accepted",
			})
			await pg.query(`delete from firm_client_invites where id = $1`, [invite.id])
			const second = await clients.invite(
				{ subOrgId: ORG.company, email: joinerEmail },
				companyCtx,
				{ invitedByUserId: U.cAdmin }
			)
			await clients.revoke(second.id, companyCtx)
			expect(await rejection(clients.resend(second.id, companyCtx))).toMatchObject({
				status: 400,
			})
		})

		it("resending a client invite through the route writes an audit event", async () => {
			const invite = await clients.invite(
				{ subOrgId: ORG.company, email: joinerEmail },
				companyCtx,
				{ invitedByUserId: U.cAdmin }
			)
			const { EnterprisesController } = await import("./enterprises.controller")
			const { call } = await import("@orpc/server")
			const controller = new EnterprisesController(svc, network, clients)
			const procedure = await controller.resendClientInvite({
				qlegalSessionContext: companyCtx,
			} as never)
			await expect(call(procedure as never, { inviteId: invite.id } as never)).resolves.toEqual({
				ok: true,
				email: joinerEmail,
			})
			const { rows } = await pg.query(
				`select actor_user_id, sub_org_id, payload->>'inviteId' as "inviteId" from audit_events
				 where event_type = 'enterprise_client_invite_resent' and payload->>'inviteId' = $1`,
				[invite.id]
			)
			expect(rows).toEqual([
				{ actor_user_id: U.cAdmin, sub_org_id: ORG.company, inviteId: invite.id },
			])
			// Loading the controller module graph is slow under a full parallel run.
		}, 30_000)
	})

	describe("MED1: QR-created invites are never auto-claimed", () => {
		const victim = "t14n-med1-victim"
		const victimEmail = `${victim}@t014.test`

		async function clearVictim() {
			await pg.query(`delete from client_profiles where user_id = $1`, [victim])
			await pg.query(`delete from firm_client_invites where lower(email) = $1`, [victimEmail])
			await pg.query(`delete from users where id = $1`, [victim])
		}

		afterEach(clearVictim)

		it("a QR submit with a victim's email doesn't enrol them on OTP / first profile", async () => {
			await clearVictim()
			const link = await clients.ensureEnterpriseJoinLink(ORG.company, companyCtx)
			const qrToken = link.inviteUrl.split("/").pop()!
			await expect(
				clients.accept({ token: qrToken, firstName: "M", lastName: "A", email: victimEmail })
			).resolves.toMatchObject({ status: "check_email" })
			const { rows } = await pg.query(
				`select source from firm_client_invites where lower(email) = $1 and accepted_at is null`,
				[victimEmail]
			)
			expect(rows).toEqual([{ source: "qr" }])

			// The victim later signs up and proves the email (OTP): nothing is attached.
			await pg.query(
				`insert into users (id, name, email, platform_role, email_verified) values ($1, $1, $2, 'none', true)`,
				[victim, victimEmail]
			)
			await clients.claimPendingInvitesForUser(victim, victimEmail)
			const { rows: profiles } = await pg.query(
				`select firm_sub_org_id from client_profiles where user_id = $1`,
				[victim]
			)
			expect(profiles).toEqual([])
		})

		it("an admin's pending invite keeps its token through a QR submit and is auto-claimed", async () => {
			await clearVictim()
			await clients.invite({ subOrgId: ORG.company, email: victimEmail }, companyCtx, {
				invitedByUserId: U.cAdmin,
			})
			const adminToken = lastToken()
			const before = await pg.query(
				`select token_hash, source from firm_client_invites where lower(email) = $1`,
				[victimEmail]
			)
			expect(before.rows[0].source).toBe("admin")
			const link = await clients.ensureEnterpriseJoinLink(ORG.company, companyCtx)
			const sentBefore = sent.length
			await clients.accept({
				token: link.inviteUrl.split("/").pop()!,
				firstName: "M",
				lastName: "A",
				email: victimEmail,
			})
			const after = await pg.query(
				`select token_hash from firm_client_invites where lower(email) = $1`,
				[victimEmail]
			)
			expect(after.rows[0].token_hash).toBe(before.rows[0].token_hash)
			expect(sent.length).toBe(sentBefore)
			await expect(clients.resolve(adminToken)).resolves.toMatchObject({ kind: "email" })

			await pg.query(
				`insert into users (id, name, email, platform_role, email_verified) values ($1, $1, $2, 'none', true)`,
				[victim, victimEmail]
			)
			await clients.claimPendingInvitesForUser(victim, victimEmail)
			const { rows } = await pg.query(
				`select firm_sub_org_id from client_profiles where user_id = $1`,
				[victim]
			)
			expect(rows).toEqual([{ firm_sub_org_id: ORG.company }])
		})

		it.each([["admin"], [null]])(
			"LOW: a QR submit behind an expired %s invite expires it and emails a fresh QR invite",
			async source => {
				await clearVictim()
				await clients.invite({ subOrgId: ORG.company, email: victimEmail }, companyCtx, {
					invitedByUserId: U.cAdmin,
				})
				await pg.query(
					// Shift relative to the stored value (timestamp without time zone, written by the app).
					`update firm_client_invites set source = $2, expires_at = expires_at - interval '365 days'
					 where lower(email) = $1`,
					[victimEmail, source]
				)
				const link = await clients.ensureEnterpriseJoinLink(ORG.company, companyCtx)
				const sentBefore = sent.length
				await expect(
					clients.accept({
						token: link.inviteUrl.split("/").pop()!,
						firstName: "M",
						lastName: "A",
						email: victimEmail,
					})
				).resolves.toMatchObject({ status: "check_email" })
				const { rows } = await pg.query(
					`select source, revoked_at is not null as revoked, expires_at > created_at as live
					 from firm_client_invites where lower(email) = $1 order by created_at, source nulls first`,
					[victimEmail]
				)
				expect(rows).toEqual([
					{ source, revoked: true, live: false },
					{ source: "qr", revoked: false, live: true },
				])
				expect(sent.slice(sentBefore)).toEqual([
					expect.objectContaining({ to: victimEmail, template: "firm_client_invite" }),
				])
				await expect(clients.resolve(lastToken())).resolves.toMatchObject({ kind: "email" })
			}
		)
	})

	describe("F3 transfer consent", () => {
		beforeEach(() => attach.mockClear())

		it("assigns independent ENPs directly", async () => {
			const result = await svc.transferMember(
				{ id: ORG.company, email: mail(U.indepEnp) },
				U.cAdmin,
				companyCtx
			)
			expect(result).toEqual({ ok: true, outcome: "assigned", currentEnterpriseName: null })
			expect(attach).toHaveBeenCalledWith(mail(U.indepEnp), ORG.company)
		})

		it("enterprise admins need the ENP's consent for a foreign ENP", async () => {
			const first = await svc.transferMember(
				{ id: ORG.company, email: mail(U.oEnp) },
				U.cAdmin,
				companyCtx
			)
			expect(first).toEqual({
				ok: true,
				outcome: "consent_required",
				currentEnterpriseName: ORG.other,
			})
			const second = await svc.transferMember(
				{ id: ORG.company, email: mail(U.oEnp), sendConsentInvite: true },
				U.cAdmin,
				companyCtx
			)
			expect(second.outcome).toBe("consent_sent")
			expect(attach).not.toHaveBeenCalled()
			expect(sent.at(-1)).toMatchObject({
				to: mail(U.oEnp),
				template: "enterprise_enp_transfer_consent",
				vars: { currentName: ORG.other, orgName: ORG.company },
			})
			expect(sent.at(-1)!.vars.inviteUrl).toContain("/join/enterprise/")
		})

		it("when the ENP consents through the link, the move happens and the losing admin is emailed", async () => {
			await svc.transferMember(
				{ id: ORG.company, email: mail(U.oEnp), sendConsentInvite: true },
				U.cAdmin,
				companyCtx
			)
			const consent = sent.at(-1)!
			expect(consent).toMatchObject({
				to: mail(U.oEnp),
				template: "enterprise_enp_transfer_consent",
			})
			const token = consent.vars.inviteUrl!.split("/").pop()!
			const before = sent.length

			const result = await svc.claimEnpInvite(token, U.oEnp)

			expect(result).toEqual({ ok: true, enterpriseName: ORG.company })
			expect(attach).toHaveBeenCalledWith(mail(U.oEnp), ORG.company)
			const notices = sent.slice(before)
			expect(notices).toEqual([
				{
					to: mail(U.oAdmin),
					template: "enterprise_enp_moved",
					vars: { enpName: U.oEnp, targetName: ORG.company, orgName: ORG.other },
				},
			])
			const { rows } = await pg.query(
				`select payload->>'fromFirmId' as "fromFirmId" from audit_events
				 where event_type = 'enterprise_enp_invite_claimed' and actor_user_id = $1
				 order by occurred_at desc limit 1`,
				[U.oEnp]
			)
			expect(rows[0]).toEqual({ fromFirmId: ORG.other })

			// One-time: the same consent can't be used again.
			expect(await rejection(svc.claimEnpInvite(token, U.oEnp))).toEqual({
				status: 404,
				message: "This invite link is invalid or has already been used",
			})
			expect((await svc.resolveEnpInvite(token, U.oEnp)).consent).toMatchObject({
				state: "used",
				forThisAccount: true,
			})
		})

		it("the consent link is not the standing join link and only works for the invited ENP", async () => {
			const standing = await svc.ensureEnpInvite(ORG.company, U.cAdmin, companyCtx)
			const token = await sendConsent()
			expect(token).not.toBe(standing.token)
			const attachCalls = attach.mock.calls.length

			for (const wrong of [U.dEnp, U.indepEnp, U.cAdmin]) {
				expect(await rejection(svc.claimEnpInvite(token, wrong))).toEqual({
					status: 403,
					message: "This invite is for another account.",
				})
			}
			expect(attach.mock.calls.length).toBe(attachCalls)
			// LOW: another account holding the link never sees the ENP's email.
			expect((await svc.resolveEnpInvite(token, U.dEnp)).consent).toMatchObject({
				state: "pending",
				forThisAccount: false,
				inviteEmail: null,
			})
			expect((await svc.resolveEnpInvite(token, U.oEnp)).consent).toMatchObject({
				forThisAccount: true,
				inviteEmail: mail(U.oEnp),
			})
			// Signed out: no email or account hint.
			expect((await svc.resolveEnpInvite(token, null)).consent).toMatchObject({
				state: "pending",
				forThisAccount: null,
				inviteEmail: null,
			})
		})

		it("an expired consent can't be claimed", async () => {
			const token = await sendConsent()
			await pg.query(
				`update enterprise_enp_transfer_consents
				 set expires_at = (now() at time zone 'utc') - interval '1 minute'
				 where enp_user_id = $1 and status = 'pending'`,
				[U.oEnp]
			)
			expect((await svc.resolveEnpInvite(token, U.oEnp)).consent?.state).toBe("expired")
			expect(await rejection(svc.claimEnpInvite(token, U.oEnp))).toEqual({
				status: 400,
				message: "This invite has expired. Ask the enterprise admin to send a new one.",
			})
		})

		it("a failed move gives the consent back so the ENP can retry once", async () => {
			const token = await sendConsent()
			const before = sent.length
			attach.mockRejectedValueOnce(new Error("db down"))
			await expect(svc.claimEnpInvite(token, U.oEnp)).rejects.toThrow("db down")
			expect((await svc.resolveEnpInvite(token, U.oEnp)).consent?.state).toBe("pending")
			attach.mockResolvedValueOnce(false)
			expect(await rejection(svc.claimEnpInvite(token, U.oEnp))).toEqual({
				status: 400,
				message: "Your notary account could not be assigned to this enterprise",
			})
			expect((await svc.resolveEnpInvite(token, U.oEnp)).consent?.state).toBe("pending")
			expect(sent.slice(before)).toEqual([])
			await expect(svc.claimEnpInvite(token, U.oEnp)).resolves.toEqual({
				ok: true,
				enterpriseName: ORG.company,
			})
			expect(await rejection(svc.claimEnpInvite(token, U.oEnp))).toMatchObject({ status: 404 })
		})

		it("a new transfer for the same ENP revokes the older consent", async () => {
			const first = await sendConsent()
			const second = await sendConsent()
			expect(first).not.toBe(second)
			expect((await svc.resolveEnpInvite(first, U.oEnp)).consent?.state).toBe("revoked")
			expect(await rejection(svc.claimEnpInvite(first, U.oEnp))).toEqual({
				status: 404,
				message: "This invite link is invalid or has already been used",
			})
			const { rows } = await pg.query(
				`select count(*)::int as n from enterprise_enp_transfer_consents
				 where enp_user_id = $1 and status = 'pending'`,
				[U.oEnp]
			)
			expect(rows[0]).toEqual({ n: 1 })
			await expect(svc.claimEnpInvite(second, U.oEnp)).resolves.toEqual({
				ok: true,
				enterpriseName: ORG.company,
			})
		})

		it("the standing join link still works, repeatedly, for brand-new ENPs", async () => {
			const standing = await svc.ensureEnpInvite(ORG.company, U.cAdmin, companyCtx)
			const resolved = await svc.resolveEnpInvite(standing.token, U.indepEnp)
			expect(resolved).toMatchObject({ name: ORG.company, status: "active" })
			expect(resolved.consent ?? null).toBeNull()
			const before = sent.length
			await expect(svc.claimEnpInvite(standing.token, U.indepEnp)).resolves.toEqual({
				ok: true,
				enterpriseName: ORG.company,
			})
			await expect(svc.claimEnpInvite(standing.token, U.indepEnp)).resolves.toEqual({
				ok: true,
				enterpriseName: ORG.company,
			})
			expect(attach).toHaveBeenCalledWith(mail(U.indepEnp), ORG.company)
			// An independent ENP has no losing enterprise, so no notice.
			expect(sent.slice(before)).toEqual([])
		})

		async function pendingConsents(): Promise<Array<{ sub_org_id: string }>> {
			const { rows } = await pg.query(
				`select sub_org_id from enterprise_enp_transfer_consents
				 where enp_user_id = $1 and status = 'pending' order by sub_org_id`,
				[U.oEnp]
			)
			return rows
		}

		async function revokeAllConsents() {
			await pg.query(
				`update enterprise_enp_transfer_consents set status = 'revoked' where enp_user_id = $1 and status = 'pending'`,
				[U.oEnp]
			)
		}

		it("LOW: a new consent revokes only the same enterprise's pending consent for that ENP", async () => {
			await revokeAllConsents()
			const companyToken = await sendConsent()
			await svc.transferMember(
				{ id: ORG.dept, email: mail(U.oEnp), sendConsentInvite: true },
				U.dAdmin,
				deptCtx
			)
			const deptToken = lastToken()
			expect(await pendingConsents()).toEqual(
				[{ sub_org_id: ORG.company }, { sub_org_id: ORG.dept }].sort((a, b) =>
					a.sub_org_id.localeCompare(b.sub_org_id)
				)
			)
			expect((await svc.resolveEnpInvite(companyToken, U.oEnp)).consent?.state).toBe("pending")
			expect((await svc.resolveEnpInvite(deptToken, U.oEnp)).consent?.state).toBe("pending")
			const newerCompany = await sendConsent()
			expect((await svc.resolveEnpInvite(companyToken, U.oEnp)).consent?.state).toBe("revoked")
			expect((await svc.resolveEnpInvite(newerCompany, U.oEnp)).consent?.state).toBe("pending")
			expect((await svc.resolveEnpInvite(deptToken, U.oEnp)).consent?.state).toBe("pending")
			await revokeAllConsents()
		})

		it("LOW: concurrent consent requests are a clean 409, never a 500, with one pending", async () => {
			await revokeAllConsents()
			for (let i = 0; i < 3; i++) {
				const results = await Promise.allSettled([
					svc.transferMember(
						{ id: ORG.company, email: mail(U.oEnp), sendConsentInvite: true },
						U.cAdmin,
						companyCtx
					),
					svc.transferMember(
						{ id: ORG.company, email: mail(U.oEnp), sendConsentInvite: true },
						U.cAdmin,
						companyCtx
					),
				])
				for (const result of results) {
					if (result.status === "rejected") {
						expect((result.reason as { getStatus?: () => number }).getStatus?.()).toBe(409)
					}
				}
				expect(await pendingConsents()).toEqual([{ sub_org_id: ORG.company }])
			}
			await revokeAllConsents()
		})

		it("LOW: a failed move doesn't revive a consent that a newer transfer replaced", async () => {
			await revokeAllConsents()
			const older = await sendConsent()
			let newer = ""
			attach.mockImplementationOnce(async () => {
				// While the older consent is being claimed, the admin sends a fresh request.
				newer = await sendConsent()
				throw new Error("db down")
			})
			await expect(svc.claimEnpInvite(older, U.oEnp)).rejects.toThrow("db down")
			expect((await svc.resolveEnpInvite(older, U.oEnp)).consent?.state).toBe("revoked")
			expect((await svc.resolveEnpInvite(newer, U.oEnp)).consent?.state).toBe("pending")
			expect(await pendingConsents()).toEqual([{ sub_org_id: ORG.company }])
			await expect(svc.claimEnpInvite(newer, U.oEnp)).resolves.toMatchObject({ ok: true })
			expect(await rejection(svc.claimEnpInvite(older, U.oEnp))).toMatchObject({ status: 404 })
		})

		it("platform admins confirm before moving a foreign ENP, and the losing owner is told", async () => {
			const first = await svc.transferMember(
				{ id: ORG.company, email: mail(U.oEnp) },
				U.staff,
				platform
			)
			expect(first.outcome).toBe("confirm_required")
			expect(attach).not.toHaveBeenCalled()
			const second = await svc.transferMember(
				{ id: ORG.company, email: mail(U.oEnp), confirmMoveFromOtherEnterprise: true },
				U.staff,
				platform
			)
			expect(second).toEqual({ ok: true, outcome: "assigned", currentEnterpriseName: ORG.other })
			expect(attach).toHaveBeenCalledWith(mail(U.oEnp), ORG.company)
			expect(sent.at(-1)).toMatchObject({ to: mail(U.oAdmin), template: "enterprise_enp_moved" })
		})
	})

	describe("T-014 H1 residual: admin scope, staff promotion and ENP claims", () => {
		const SEC = { company: "t14n-h1-sec-company", other: "t14n-h1-sec-other" }
		// The H1 session shape: a company admin who is also a client of Other, with Other active.
		const foreignCtx = {
			userId: U.cAdmin,
			sessionId: "t14n-h1",
			role: "sub_org_admin",
			subOrgIds: [ORG.company, ORG.other],
			adminSubOrgIds: [ORG.company],
			complianceAuditAccess: false,
			activeContext: "firm",
			activeSubOrgId: ORG.other,
			availableContexts: { personal: true, firm: { subOrgId: ORG.other, name: ORG.other } },
		}
		// Literal copies: the service module loads only after the test env is set.
		const STAFF_FOREIGN_FIRM =
			"This person is a client or notary of another firm. Use a different admin email."
		const ENP_JOIN_ONLY = "This invite is for notaries."
		const STAFF_NOT_ENP = "Staff accounts can't be assigned as an enterprise's notary."
		// eslint-disable-next-line @typescript-eslint/no-explicit-any
		let admin: any

		beforeEach(() => attach.mockClear())

		beforeAll(async () => {
			// AdminService loads @repo/auth, which refuses placeholder secrets: use a throwaway
			// random one for this process only.
			process.env.BETTER_AUTH_SECRET = randomBytes(32).toString("hex")
			const { AdminService } = await import("../admin/admin.service")
			const none = {} as never
			admin = new AdminService(none, none, none, none, none, none, none, none, none, none, none)
			for (const [id, org] of [
				[SEC.company, ORG.company],
				[SEC.other, ORG.other],
			] as const) {
				await pg.query(
					`insert into users (id, name, email, platform_role, email_verified) values ($1, $1, $2, 'secretary', true)`,
					[id, mail(id)]
				)
				await pg.query(
					`insert into secretary_sub_org_memberships (secretary_user_id, sub_org_id, kind, created_by_user_id) values ($1, $2, 'enterprise', $3)`,
					[id, org, U.staff]
				)
			}
		}, 30_000)

		afterAll(async () => {
			await pg.query(`delete from users where id = any($1)`, [Object.values(SEC)])
		})

		async function credential(userId: string) {
			await pg.query(
				`insert into accounts (id, account_id, provider_id, user_id, created_at, updated_at)
				 values ($1, $2, 'credential', $2, now(), now()) on conflict do nothing`,
				[`t14n-h1-acct-${userId}`, userId]
			)
		}

		async function dropH1Orgs() {
			await pg.query(
				`delete from sub_org_admin_invites where sub_org_id in (select id from sub_orgs where name like 't14n-h1-%')`
			)
			await pg.query(`delete from sub_orgs where name like 't14n-h1-%'`)
		}

		const newDept = (name: string, adminEmail: string) => ({
			name,
			address: "Makati",
			tag: "department",
			adminName: "H1 Admin",
			adminEmail,
			parentId: ORG.company,
		})

		it("admin.service never scopes a sub_org_admin to a foreign active client firm", async () => {
			const subOrgs = (await admin.listSubOrgs(foreignCtx)) as Array<{ id: string }>
			expect(subOrgs.map(row => row.id)).toEqual([ORG.company])
			expect(
				await rejection(
					admin.updateSubOrg({ id: ORG.other, name: "hijacked" }, U.cAdmin, foreignCtx)
				)
			).toMatchObject({ status: 403 })
			const { rows } = await pg.query(`select name from sub_orgs where id = $1`, [ORG.other])
			expect(rows[0].name).toBe(ORG.other)
			// Secretary scope ignores the active foreign firm and falls back to the owned firm.
			const secretaries = (await admin.listSecretaries(foreignCtx)) as Array<{ id: string }>
			expect(secretaries.map(row => row.id)).toEqual([SEC.company])
		})

		it.each([
			["client", U.otherClient],
			["ENP", U.oEnp],
		])(
			"reserveAdmin refuses to promote a %s of a firm outside the new tree; the account is unchanged",
			async (_kind, userId) => {
				await credential(userId)
				const name = `t14n-h1-${userId}`
				expect(
					await rejection(svc.create(newDept(name, mail(userId)), U.cAdmin, companyCtx))
				).toEqual({ status: 400, message: STAFF_FOREIGN_FIRM })
				const { rows } = await pg.query(
					`select u.platform_role, (select count(*)::int from sub_orgs where name = $2) as orgs
					 from users u where u.id = $1`,
					[userId, name]
				)
				expect(rows[0]).toEqual({ platform_role: "none", orgs: 0 })
			}
		)

		it("L-b: a client of parent X can be made admin of X's new child", async () => {
			await credential(U.companyClient)
			try {
				const created = await svc.create(
					newDept("t14n-h1-child-of-company", mail(U.companyClient)),
					U.cAdmin,
					companyCtx
				)
				const { rows } = await pg.query(
					`select u.platform_role, s.owner_id from users u, sub_orgs s where u.id = $1 and s.id = $2`,
					[U.companyClient, created.id]
				)
				expect(rows[0]).toEqual({ platform_role: "sub_org_admin", owner_id: U.companyClient })
			} finally {
				await dropH1Orgs()
				await pg.query(`update users set platform_role = 'none' where id = $1`, [U.companyClient])
			}
		})

		it("L-b: an ENP of a sibling under the same parent is still foreign", async () => {
			await credential(U.subEnp)
			expect(
				await rejection(
					svc.create(
						{ ...newDept("t14n-h1-sibling", mail(U.subEnp)), parentId: ORG.dept },
						U.dAdmin,
						deptCtx
					)
				)
			).toEqual({ status: 400, message: STAFF_FOREIGN_FIRM })
			const { rows } = await pg.query(`select platform_role from users where id = $1`, [U.subEnp])
			expect(rows[0].platform_role).toBe("none")
		})

		it("reserveAdmin still promotes an account with no firm membership", async () => {
			const plain = "t14n-h1-plain"
			await pg.query(
				`insert into users (id, name, email, platform_role, email_verified) values ($1, $1, $2, 'none', true)`,
				[plain, mail(plain)]
			)
			await credential(plain)
			try {
				const created = await svc.create(
					newDept("t14n-h1-plain-dept", mail(plain)),
					U.cAdmin,
					companyCtx
				)
				const { rows } = await pg.query(
					`select u.platform_role, s.owner_id from users u, sub_orgs s where u.id = $1 and s.id = $2`,
					[plain, created.id]
				)
				expect(rows[0]).toEqual({ platform_role: "sub_org_admin", owner_id: plain })
			} finally {
				await dropH1Orgs()
				await pg.query(`delete from users where id = $1`, [plain])
			}
		})

		it.each([
			["platform admin", U.staff],
			["sub_org_admin", U.dAdmin],
		])("a %s can't join an enterprise through its ENP link", async (_kind, userId) => {
			const standing = await svc.ensureEnpInvite(ORG.company, U.cAdmin, companyCtx)
			expect(await rejection(svc.claimEnpInvite(standing.token, userId))).toEqual({
				status: 403,
				message: ENP_JOIN_ONLY,
			})
			expect(attach).not.toHaveBeenCalled()
		})

		it("a staff ENP account can't claim a transfer consent; the consent stays pending", async () => {
			const token = await sendConsent()
			await pg.query(`update users set platform_role = 'sub_org_admin' where id = $1`, [U.oEnp])
			try {
				expect(await rejection(svc.claimEnpInvite(token, U.oEnp))).toEqual({
					status: 403,
					message: ENP_JOIN_ONLY,
				})
			} finally {
				await pg.query(`update users set platform_role = 'none' where id = $1`, [U.oEnp])
			}
			expect(attach).not.toHaveBeenCalled()
			expect((await svc.resolveEnpInvite(token, U.oEnp)).consent?.state).toBe("pending")
		})

		it("MED-1: transferMember never assigns a staff ENP directly", async () => {
			await pg.query(`update users set platform_role = 'secretary' where id = $1`, [U.indepEnp])
			try {
				expect(
					await rejection(
						svc.transferMember({ id: ORG.company, email: mail(U.indepEnp) }, U.cAdmin, companyCtx)
					)
				).toEqual({ status: 403, message: STAFF_NOT_ENP })
			} finally {
				await pg.query(`update users set platform_role = 'none' where id = $1`, [U.indepEnp])
			}
			expect(attach).not.toHaveBeenCalled()
		})

		it("MED-1: the DocOnChain attach refuses a staff ENP; a plain ENP still attaches", async () => {
			const { DoconchainInviteService } =
				await import("../doconchain-invite/doconchain-invite.service")
			const docs = new DoconchainInviteService({} as never)
			const firmOf = async () =>
				(
					await pg.query(
						`select sub_org_id, firm_sub_org_id from enp_profiles where user_id = $1`,
						[U.indepEnp]
					)
				).rows[0]
			try {
				await pg.query(`update users set platform_role = 'sub_org_admin' where id = $1`, [
					U.indepEnp,
				])
				await expect(docs.attachExistingEnpByEmail(mail(U.indepEnp), ORG.company)).resolves.toBe(
					false
				)
				expect(await firmOf()).toEqual({ sub_org_id: ORG.indepPersonal, firm_sub_org_id: null })

				await pg.query(`update users set platform_role = 'none' where id = $1`, [U.indepEnp])
				await expect(docs.attachExistingEnpByEmail(mail(U.indepEnp), ORG.company)).resolves.toBe(
					true
				)
				expect(await firmOf()).toEqual({
					sub_org_id: ORG.indepPersonal,
					firm_sub_org_id: ORG.company,
				})
			} finally {
				await pg.query(
					`update users set platform_role = 'none', active_workspace = 'personal' where id = $1`,
					[U.indepEnp]
				)
				await pg.query(
					`update enp_profiles set sub_org_id = $2, firm_sub_org_id = null where user_id = $1`,
					[U.indepEnp, ORG.indepPersonal]
				)
			}
		})
	})
})
