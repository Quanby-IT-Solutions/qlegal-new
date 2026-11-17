/**
 * T-007 review: approve and reject each commit the status change and its audit row in one
 * transaction, and reject takes `expectedRevision` (a stale one is a CONFLICT). Against a
 * disposable loopback `*_test` database (QA_PG_URL); skips without it.
 */
import { randomBytes } from "node:crypto"
import { Client } from "pg"

const qaUrl = process.env.QA_PG_URL
jest.setTimeout(240_000)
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

const P = `t007t${Date.now().toString(36)}`
const IDS = { admin: `${P}_adm`, enp: `${P}_enp`, org: `${P}_org` }
const USERS = [IDS.admin, IDS.enp]

type Lib = typeof import("./enp-commission-certificates")

suite("T-007 approve/reject: status and audit in one transaction (local test database)", () => {
	let pg: Client
	let lib: Lib

	beforeAll(async () => {
		if (!qaUrl) return
		assertLocalTestUrl(qaUrl)
		process.env.DATABASE_URL = qaUrl
		process.env.NODE_ENV = "test"
		process.env.CORS_ORIGINS = "http://localhost"
		process.env.BETTER_AUTH_SECRET = randomBytes(24).toString("hex")
		process.env.BETTER_AUTH_TRUSTED_ORIGINS = "http://localhost"
		process.env.TZ = "UTC"
		lib = await import("./enp-commission-certificates")
		pg = new Client({ connectionString: qaUrl })
		await pg.connect()
		await wipe()
		for (const id of USERS) {
			await pg.query(
				`insert into users(id,name,email,platform_role) values($1,$1,$1||'@example.invalid',$2)`,
				[id, id === IDS.admin ? "admin" : "none"]
			)
		}
		await pg.query(
			`insert into sub_orgs(id,owner_id,name,kind) values($1,$2,'T007 solo','personal')`,
			[IDS.org, IDS.enp]
		)
		await pg.query(
			`insert into enp_profiles(user_id,sub_org_id,first_name,last_name,certificate_status,
				services_provided,city_province) values($1,$2,'Ana','Cruz','none','[]'::jsonb,'Makati')`,
			[IDS.enp, IDS.org]
		)
	})

	afterAll(async () => {
		if (!qaUrl) return
		await dropTrigger()
		await wipe()
		await pg.end()
		const { getDBPool } = require("@repo/db/client") as {
			getDBPool: (url: string) => { end: () => Promise<void> }
		}
		await getDBPool(qaUrl)
			.end()
			.catch(() => undefined)
	})

	async function wipe() {
		await pg.query(`delete from audit_events where target_id = any($1)`, [USERS])
		await pg.query(`delete from enp_profiles where user_id = any($1)`, [USERS])
		await pg.query(`delete from sub_orgs where id = $1`, [IDS.org])
		await pg.query(`delete from users where id = any($1)`, [USERS])
	}

	async function pending(revision: number) {
		await pg.query(
			`update enp_profiles set commission_certificate_status='pending', commission_certificate_revision=$2,
				commission_certificate_reviewed_at=null, commission_certificate_rejection_reason=null
			 where user_id=$1`,
			[IDS.enp, revision]
		)
		await pg.query(`delete from audit_events where target_id=$1`, [IDS.enp])
	}

	async function state() {
		const { rows } = await pg.query(
			`select commission_certificate_status as status, commission_certificate_revision as revision
			 from enp_profiles where user_id=$1`,
			[IDS.enp]
		)
		return rows[0]
	}

	async function audits(eventType: string) {
		const { rows } = await pg.query(
			`select actor_user_id, payload from audit_events where target_id=$1 and event_type=$2`,
			[IDS.enp, eventType]
		)
		return rows
	}

	async function failAudits() {
		await pg.query(`
			CREATE OR REPLACE FUNCTION qa_fail_t007t_audit() RETURNS trigger AS $fn$
			BEGIN
				IF NEW.target_id LIKE '${P}%' THEN RAISE EXCEPTION 'injected audit failure'; END IF;
				RETURN NEW;
			END
			$fn$ LANGUAGE plpgsql
		`)
		await pg.query(`CREATE TRIGGER qa_fail_t007t_audit BEFORE INSERT ON audit_events
			FOR EACH ROW EXECUTE FUNCTION qa_fail_t007t_audit()`)
	}

	async function dropTrigger() {
		await pg.query("DROP TRIGGER IF EXISTS qa_fail_t007t_audit ON audit_events")
		await pg.query("DROP FUNCTION IF EXISTS qa_fail_t007t_audit()")
	}

	it("approve writes the status and its audit row together", async () => {
		await pending(2)
		await lib.approveEnpCommissionCertificate(IDS.enp, IDS.admin, { expectedRevision: "2" })
		expect(await state()).toMatchObject({ status: "approved", revision: 3 })
		const [audit, ...extra] = await audits("admin_enp_commission_certificate_approved")
		expect(extra).toHaveLength(0)
		expect(audit).toMatchObject({
			actor_user_id: IDS.admin,
			payload: expect.objectContaining({ oldStatus: "pending", previousRevision: 2, revision: 3 }),
		})
	})

	it("reject writes the status and its trimmed reason to the audit row together", async () => {
		await pending(4)
		await lib.rejectEnpCommissionCertificate(IDS.enp, "  Blurry scan \n", IDS.admin, {
			expectedRevision: "4",
		})
		expect(await state()).toMatchObject({ status: "rejected", revision: 5 })
		const [audit] = await audits("admin_enp_commission_certificate_rejected")
		expect(audit.payload).toMatchObject({ reason: "Blurry scan", previousRevision: 4, revision: 5 })
	})

	it.each(["approve", "reject"] as const)(
		"%s leaves the certificate untouched when its audit row can't be written",
		async action => {
			await pending(6)
			await failAudits()
			try {
				const run =
					action === "approve"
						? lib.approveEnpCommissionCertificate(IDS.enp, IDS.admin)
						: lib.rejectEnpCommissionCertificate(IDS.enp, "Blurry scan", IDS.admin, {
								expectedRevision: "6",
							})
				await expect(run).rejects.toThrow(/injected audit failure|Failed query/)
			} finally {
				await dropTrigger()
			}
			expect(await state()).toMatchObject({ status: "pending", revision: 6 })
		}
	)

	it("reject refuses a stale expectedRevision with a 409 and changes nothing", async () => {
		await pending(8)
		await expect(
			lib.rejectEnpCommissionCertificate(IDS.enp, "Blurry scan", IDS.admin, {
				expectedRevision: "7",
			})
		).rejects.toMatchObject({
			code: "CONFLICT",
			status: 409,
			message: "This certificate changed since you opened it. Refresh and review it again.",
			data: {
				code: "commission_certificate_changed",
				currentStatus: "pending",
				currentRevision: "8",
			},
		})
		expect(await state()).toMatchObject({ status: "pending", revision: 8 })
		expect(await audits("admin_enp_commission_certificate_rejected")).toHaveLength(0)
	})

	it("two rejects of the same revision: one wins, the other gets the 409", async () => {
		await pending(10)
		const results = await Promise.allSettled([
			lib.rejectEnpCommissionCertificate(IDS.enp, "First", IDS.admin, { expectedRevision: "10" }),
			lib.rejectEnpCommissionCertificate(IDS.enp, "Second", IDS.admin, { expectedRevision: "10" }),
		])
		expect(results.filter(r => r.status === "fulfilled")).toHaveLength(1)
		expect(results.find(r => r.status === "rejected")).toMatchObject({
			reason: expect.objectContaining({ code: "CONFLICT" }),
		})
		expect(await audits("admin_enp_commission_certificate_rejected")).toHaveLength(1)
	})
})
