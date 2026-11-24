/**
 * T-008 §3.5 / plan §5: professionals dossier against a real database. Role classification and
 * filters, no credential numbers or forbidden fields in the list, detail audited before return,
 * document links resolved from slots, audited, 60 s. Disposable loopback `*_test` database
 * (QA_PG_URL); skips without it.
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

const P = `t008p${Date.now().toString(36)}`
const IDS = { ops: `${P}_ops`, enp: `${P}_enp`, app: `${P}_app`, law: `${P}_law` }
const USERS = Object.values(IDS)
const ORG = `${P}_org`
const FILE = `${P}_f1`
const GONE = `${P}_f2`

type Service = {
	list: (i: Record<string, unknown>, now?: Date) => Promise<{ items: any[]; total: number }>
	get: (a: { userId: string; role: string }, id: string) => Promise<any>
	getDocumentAccess: (
		a: { userId: string; role: string },
		i: any
	) => Promise<{ url: string; expiresAt: string }>
}

suite("T-008 professionals dossier (local test database)", () => {
	let pg: Client
	let service: Service
	const signed: Record<string, unknown>[] = []
	const actor = { userId: IDS.ops, role: "maxwell" }

	beforeAll(async () => {
		if (!qaUrl) return
		assertLocalTestUrl(qaUrl)
		process.env.DATABASE_URL = qaUrl
		process.env.NODE_ENV = "test"
		process.env.CORS_ORIGINS = "http://localhost"
		process.env.BETTER_AUTH_SECRET = randomBytes(24).toString("hex")
		process.env.BETTER_AUTH_TRUSTED_ORIGINS = "http://localhost"
		pg = new Client({ connectionString: qaUrl })
		await pg.connect()
		const { AdminProfessionalsService } = await import("./admin-professionals.service")
		const storage = {
			getSignedGetUrl: async (p: Record<string, unknown>) => {
				signed.push(p)
				return "https://storage.invalid/signed"
			},
		}
		service = new (AdminProfessionalsService as unknown as new (s: unknown) => Service)(storage)
	})

	afterAll(async () => {
		if (!qaUrl) return
		await wipe()
		await pg.end()
		const { getDBPool } = require("@repo/db/client") as {
			getDBPool: (url: string) => { end: () => Promise<void> }
		}
		await getDBPool(qaUrl)
			.end()
			.catch(() => undefined)
	})

	beforeEach(async () => {
		if (!qaUrl) return
		await wipe()
		signed.length = 0
		for (const id of USERS) {
			await pg.query(
				`insert into users(id,name,email,platform_role) values($1,$1,$1||'@example.invalid',$2)`,
				[id, id === IDS.ops ? "maxwell" : "none"]
			)
		}
		await pg.query(`insert into sub_orgs(id,owner_id,name,kind) values($1,$2,'Org','personal')`, [
			ORG,
			IDS.enp,
		])
		const soon = new Date(Date.now() + 10 * 86_400_000).toISOString().slice(0, 10)
		await pg.query(
			`insert into enp_profiles(user_id,sub_org_id,first_name,last_name,commission_certificate_status,
			  roll_no,npn_commission_no,commission_valid_until,ptr_no,ibp_no,mcle_no,ulas_compliance,tin,
			  sc_commission_status,sc_commission_status_synced_at,commission_certificate_submitted_at)
			 values
			 ($1,$4,'Ana','Reyes','approved','12345','NPN-2026-001',$5::timestamp,'PTR1','IBP1','MCLE1','ULAS1','123-456-789','active',now(),now() - interval '9 days'),
			 ($2,$4,'Ben','Cruz','pending',null,null,null,null,null,null,null,null,null,null,now()),
			 ($3,$4,'Cara','Diaz','revoked','999',null,null,null,null,null,null,null,'suspended',now(),null)`,
			[IDS.enp, IDS.app, IDS.law, ORG, soon]
		)
		await pg.query(
			`insert into file_objects(id,sub_org_id,owner_user_id,bucket,s3_key,mime,size_bytes,sha256,purpose,deleted_at)
			 values($1,$3,$4,'qlegal-documents',$1||'/k','application/pdf',1,'x','commission_application',null),
			       ($2,$3,$4,'qlegal-documents',$2||'/k','image/jpeg',1,'x','commission_application',now())`,
			[FILE, GONE, ORG, IDS.enp]
		)
		await pg.query(
			`update enp_profiles set commission_certificate_file_object_id=$2, ibp_card_file_object_id=$3 where user_id=$1`,
			[IDS.enp, FILE, GONE]
		)
		await pg.query(
			`insert into audit_events(actor_user_id,event_type,target_table,target_id,payload,occurred_at)
			 values($1,'admin_enp_commission_certificate_approved','enp_profiles',$2,'{"revocationCleared":false}', now() - interval '8 days')`,
			[IDS.ops, IDS.enp]
		)
	})

	async function wipe() {
		await pg.query(
			`delete from audit_events where actor_user_id = any($1) or target_id = any($1) or target_id = any($2)`,
			[USERS, [FILE, GONE]]
		)
		await pg.query(
			`update enp_profiles set commission_certificate_file_object_id=null, ibp_card_file_object_id=null where user_id = any($1)`,
			[USERS]
		)
		await pg.query(`delete from file_objects where id = any($1)`, [[FILE, GONE]])
		await pg.query(`delete from enp_profiles where user_id = any($1)`, [USERS])
		await pg.query(`delete from sub_orgs where id=$1`, [ORG])
		await pg.query(`delete from users where id = any($1)`, [USERS])
	}

	async function audits(type: string) {
		const { rows } = await pg.query(
			`select target_id, payload from audit_events where actor_user_id=$1 and event_type=$2`,
			[IDS.ops, type]
		)
		return rows as { target_id: string; payload: Record<string, unknown> }[]
	}

	const mine = <T extends { userId: string }>(items: T[]) =>
		items.filter(i => USERS.includes(i.userId))

	it("classifies ENP / Applicant / Lawyer and never lists credential numbers or TIN", async () => {
		const { items } = await service.list({ search: P, page: 1, pageSize: 100 })
		const byId = Object.fromEntries(mine(items).map(i => [i.userId, i]))
		expect(byId[IDS.enp]).toMatchObject({ role: "enp", roleLabel: "ENP", validity: "expiring" })
		expect(byId[IDS.enp]?.credentials).toEqual({ present: 6, total: 6, missing: [] })
		expect(byId[IDS.app]).toMatchObject({ role: "applicant", certificateStatus: "pending" })
		expect(byId[IDS.law]).toMatchObject({
			role: "lawyer",
			notarization: { available: false, reason: "not_enp" },
		})
		const json = JSON.stringify(mine(items))
		for (const forbidden of ["12345", "NPN-2026-001", "PTR1", "123-456-789", "tin"]) {
			expect(json).not.toContain(forbidden)
		}
	})

	it("filters by role, SC status, expiring and missing credential; exact Roll search", async () => {
		const ids = async (i: Record<string, unknown>) =>
			mine((await service.list({ page: 1, pageSize: 100, ...i })).items)
				.map(x => x.userId)
				.sort()
		expect(await ids({ search: P, role: "applicant" })).toEqual([IDS.app])
		expect(await ids({ search: P, scStatus: "blocked" })).toEqual([IDS.law])
		expect(await ids({ search: P, scStatus: "never" })).toEqual([IDS.app])
		expect(await ids({ search: P, expiringSoon: true })).toEqual([IDS.enp])
		expect(await ids({ search: P, missingCredential: true })).toEqual([IDS.app, IDS.law].sort())
		expect(await ids({ search: "12345" })).toEqual([IDS.enp])
		expect(await ids({ search: "123" })).toEqual([])
	})

	it("audits a detail view before returning it, with credentials, history and slots", async () => {
		const dossier = await service.get(actor, IDS.enp)
		expect(dossier.credentials.roll).toMatchObject({ no: "12345" })
		expect(dossier.credentials.npn).toMatchObject({ no: "NPN-2026-001", validity: "expiring" })
		expect(dossier.history.map((h: { action: string }) => h.action)).toEqual([
			"approved",
			"submitted",
		])
		expect(dossier.history[0].actor).toEqual({
			kind: "staff",
			name: IDS.ops,
			roleLabel: "Operations Admin",
		})
		expect(dossier.historyComplete).toBe(true)
		const slots = Object.fromEntries(dossier.documents.map((d: any) => [d.slot, d.files]))
		expect(slots.commission_certificate).toEqual([
			expect.objectContaining({
				index: 0,
				fileName: "Commission-certificate.pdf",
				available: true,
			}),
		])
		expect(slots.ibp_card[0].available).toBe(false)
		expect(slots.mcle_card).toEqual([])
		expect(JSON.stringify(dossier)).not.toContain("123-456-789")
		const rows = await audits("professional_dossier.credentials_viewed")
		expect(rows).toHaveLength(1)
		expect(rows[0]).toMatchObject({
			target_id: IDS.enp,
			payload: { actorRole: "maxwell", targetUserId: IDS.enp },
		})
	})

	it("issues an audited 60-second link from the slot; NOT_FOUND empty, GONE deleted", async () => {
		const res = await service.getDocumentAccess(actor, {
			userId: IDS.enp,
			slot: "commission_certificate",
			index: 0,
			disposition: "attachment",
		})
		expect(res.url).toBe("https://storage.invalid/signed")
		expect(new Date(res.expiresAt).getTime() - Date.now()).toBeLessThanOrEqual(60_000)
		expect(signed[0]).toMatchObject({
			expiresSeconds: 60,
			responseContentDisposition: 'attachment; filename="Commission-certificate.pdf"',
			responseCacheControl: "no-store",
		})
		const rows = await audits("professional_dossier.document_link_issued")
		expect(rows[0]).toMatchObject({
			target_id: FILE,
			payload: { slot: "commission_certificate", action: "attachment", targetUserId: IDS.enp },
		})
		await expect(
			service.getDocumentAccess(actor, {
				userId: IDS.enp,
				slot: "mcle_card",
				index: 0,
				disposition: "inline",
			})
		).rejects.toMatchObject({ code: "NOT_FOUND" })
		await expect(
			service.getDocumentAccess(actor, {
				userId: IDS.enp,
				slot: "ibp_card",
				index: 0,
				disposition: "inline",
			})
		).rejects.toMatchObject({ code: "GONE" })
		expect(signed).toHaveLength(1)
	})

	it("NOT_FOUND for unknown users and writes no audit", async () => {
		await expect(service.get(actor, `${P}_nobody`)).rejects.toMatchObject({ code: "NOT_FOUND" })
		expect(await audits("professional_dossier.credentials_viewed")).toHaveLength(0)
	})
})
