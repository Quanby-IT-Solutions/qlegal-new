/**
 * T-007 revoke, end to end against a disposable loopback `*_test` database: the compare-and-swap,
 * the audit row in the same transaction, the one notice email, superadmin-only re-approval, and
 * that a revoked ENP is a non-ENP everywhere (notarial gates, room admission, public profile,
 * directory, Users & Roles) while consultations stay open.
 *
 * Skips unless QA_PG_URL is set. No email provider, no Supreme Court and no LiveKit is called.
 */
import { randomBytes } from "node:crypto"
import { Client } from "pg"

const qaUrl = process.env.QA_PG_URL
// Loading AdminService and SessionsService pulls in most of the backend.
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

const P = `t007${Date.now().toString(36)}`
const IDS = {
	superAdmin: `${P}_sa`,
	enp: `${P}_enp`,
	client: `${P}_cli`,
	stranger: `${P}_str`,
	org: `${P}_org`,
	notarization: `${P}_apt_n`,
	consultation: `${P}_apt_c`,
	reviewN: `${P}_drr_n`,
	reviewC: `${P}_drr_c`,
}

type Lib = typeof import("./enp-commission-certificates")

suite("T-007 commission certificate revocation (local test database)", () => {
	let pg: Client
	let lib: Lib
	let sentEmails: { to: string; template: string; vars: Record<string, string> }[]
	let failNextEmail = false
	let admin: {
		revokeEnpCommissionCertificate: (
			input: { userId: string; reason: string; expectedRevision: string },
			actor: string
		) => Promise<{ status: string; revision: string }>
		listUsers: (
			input: Record<string, unknown>
		) => Promise<{ items: { id: string; role: string }[] }>
	}

	beforeAll(async () => {
		if (!qaUrl) return
		assertLocalTestUrl(qaUrl)
		process.env.DATABASE_URL = qaUrl
		process.env.NODE_ENV = "test"
		process.env.CORS_ORIGINS = "http://localhost"
		// A throwaway value for this process only: the auth package refuses placeholder-looking ones.
		process.env.BETTER_AUTH_SECRET = randomBytes(24).toString("hex")
		process.env.BETTER_AUTH_TRUSTED_ORIGINS = "http://localhost"
		process.env.TZ = "UTC"
		lib = await import("./enp-commission-certificates")
		const { AdminService } = await import("../admin.service")
		const email = {
			sendTransactional: async (to: string, template: string, vars: Record<string, string>) => {
				if (failNextEmail) {
					failNextEmail = false
					throw new Error("provider down")
				}
				sentEmails.push({ to, template, vars })
			},
		}
		const noop = new Proxy({}, { get: () => () => undefined })
		admin = new AdminService(
			noop as never,
			noop as never,
			noop as never,
			noop as never,
			noop as never,
			noop as never,
			noop as never,
			email as never,
			noop as never,
			noop as never,
			noop as never
		) as never
		pg = new Client({ connectionString: qaUrl })
		await pg.connect()
		await seed()
	})

	afterAll(async () => {
		if (!qaUrl) return
		await pg.query("DROP TRIGGER IF EXISTS qa_fail_t007_audit ON audit_events")
		await pg.query("DROP FUNCTION IF EXISTS qa_fail_t007_audit()")
		await wipe()
		await pg.end()
		const { getDBPool } = require("@repo/db/client") as {
			getDBPool: (url: string) => { end: () => Promise<void> }
		}
		await getDBPool(qaUrl)
			.end()
			.catch(() => undefined)
	})

	beforeEach(() => {
		sentEmails = []
		failNextEmail = false
	})

	async function wipe() {
		const users = Object.values(IDS).filter(
			id => !id.includes("_apt_") && !id.includes("_drr_") && id !== IDS.org
		)
		await pg.query(`delete from document_review_requests where id = any($1)`, [
			[IDS.reviewN, IDS.reviewC],
		])
		await pg.query(`delete from audit_events where target_id = any($1)`, [users])
		await pg.query(`delete from session_rooms where appointment_id = any($1)`, [
			[IDS.notarization, IDS.consultation],
		])
		await pg.query(`delete from appointments where id = any($1)`, [
			[IDS.notarization, IDS.consultation],
		])
		await pg.query(`delete from enp_profiles where user_id = any($1)`, [users])
		await pg.query(`delete from sub_orgs where id = $1`, [IDS.org])
		await pg.query(`delete from users where id = any($1)`, [users])
	}

	async function seed() {
		await wipe()
		for (const id of [IDS.superAdmin, IDS.enp, IDS.client, IDS.stranger]) {
			await pg.query(
				`insert into users(id,name,email,platform_role) values($1,$1,$1||'@example.invalid',$2)`,
				[id, id === IDS.superAdmin ? "super_admin" : "none"]
			)
		}
		await pg.query(
			`insert into sub_orgs(id,owner_id,name,kind) values($1,$2,'T007 solo','personal')`,
			[IDS.org, IDS.enp]
		)
		await pg.query(
			`insert into enp_profiles(user_id,sub_org_id,first_name,last_name,roll_no,npn_commission_no,
				commission_valid_until,commission_certificate_status,sc_commission_status,certificate_status,
				course_completed_at,commission_certificate_reviewed_at,commission_certificate_reviewed_by_user_id,
				commission_certificate_revision,services_provided,city_province)
			 values($1,$2,'Ana','Cruz','65432','NPN-2025-012345',now() + interval '2 years','approved','active',
				'certified',now() - interval '1 year',now() - interval '10 days',$3,4,'[]'::jsonb,'Makati')`,
			[IDS.enp, IDS.org, IDS.superAdmin]
		)
		for (const [id, purpose] of [
			[IDS.notarization, "notarization"],
			[IDS.consultation, "consultation"],
		] as const) {
			await pg.query(
				`insert into appointments(id,client_user_id,enp_user_id,title,scheduled_at,notarization_type,
					session_mode,status,workspace_sub_org_id,duration_minutes,appointment_purpose)
				 values($1,$2,$3,'T007',now(),'acknowledgment','remote','in_session',$4,30,$5)`,
				[id, IDS.client, IDS.enp, IDS.org, purpose]
			)
			await pg.query(
				`insert into session_rooms(id,appointment_id,livekit_room_name,meeting_ends_at,time_blocks_charged)
				 values($1,$2,$1,now() + interval '30 minutes',0)`,
				[`${id}_room`, id]
			)
		}
	}

	async function certificate() {
		const { rows } = await pg.query(
			`select commission_certificate_status as status, commission_certificate_revision as revision,
				commission_certificate_revoked_at as revoked_at, commission_certificate_revoked_by_user_id as revoked_by,
				commission_certificate_revocation_reason as reason,
				commission_certificate_revocation_notified_at as notified_at,
				commission_certificate_file_object_id as file_id, commission_certificate_reviewed_by_user_id as reviewed_by
			 from enp_profiles where user_id = $1`,
			[IDS.enp]
		)
		return rows[0]
	}

	async function revokeAudits() {
		const { rows } = await pg.query(
			`select actor_user_id, payload, occurred_at from audit_events
			 where event_type = 'admin_enp_commission_certificate_revoked' and target_id = $1
			 order by occurred_at`,
			[IDS.enp]
		)
		return rows
	}

	async function resetApproved(revision = 4) {
		await pg.query(
			`update enp_profiles set commission_certificate_status='approved', commission_certificate_revision=$2,
				commission_certificate_revoked_at=null, commission_certificate_revoked_by_user_id=null,
				commission_certificate_revocation_reason=null, commission_certificate_revocation_notified_at=null
			 where user_id=$1`,
			[IDS.enp, revision]
		)
		await pg.query(
			`delete from audit_events where target_id=$1 and event_type like 'admin_enp_commission_certificate_%'`,
			[IDS.enp]
		)
	}

	async function errorOf(promise: Promise<unknown>) {
		try {
			await promise
		} catch (error) {
			return error as { code?: string; message?: string; data?: Record<string, unknown> }
		}
		throw new Error("expected a rejection")
	}

	describe("revoke transition, audit and conflicts", () => {
		beforeEach(() => resetApproved())

		it("withdraws the ENP's active offers on notarial reviews in the same transaction, not consultations", async () => {
			for (const [id, purpose] of [
				[IDS.reviewN, "notarization"],
				[IDS.reviewC, "consultation"],
			] as const) {
				await pg.query(
					`insert into document_review_requests(id,client_user_id,title,status,appointment_purpose)
					 values($1,$2,'T007 offer','open',$3)`,
					[id, IDS.client, purpose]
				)
				await pg.query(
					`insert into document_review_offers(id,review_request_id,enp_user_id,status,payload_json)
					 values($1,$1,$2,'active','{}'::jsonb)`,
					[id, IDS.enp]
				)
			}
			try {
				await lib.revokeEnpCommissionCertificate({
					userId: IDS.enp,
					reason: "Does not match the SC record",
					expectedRevision: "4",
					actorUserId: IDS.superAdmin,
				})
				const { rows } = await pg.query(
					`select id, status from document_review_offers where id = any($1) order by id`,
					[[IDS.reviewC, IDS.reviewN]]
				)
				expect(Object.fromEntries(rows.map(r => [r.id, r.status]))).toEqual({
					[IDS.reviewN]: "withdrawn",
					[IDS.reviewC]: "active",
				})
				const [audit] = await revokeAudits()
				expect(audit.payload.withdrawnOfferIds).toEqual([IDS.reviewN])
			} finally {
				await pg.query(`delete from document_review_requests where id = any($1)`, [
					[IDS.reviewN, IDS.reviewC],
				])
			}
		})

		it("moves approved → revoked with actor, reason and time, and writes one audit row", async () => {
			const result = await lib.revokeEnpCommissionCertificate({
				userId: IDS.enp,
				reason: "  Does not match the SC record  ",
				expectedRevision: "4",
				actorUserId: IDS.superAdmin,
			})
			expect(result.revision).toBe(5)
			expect(result.certificate).toMatchObject({
				status: "revoked",
				revision: "5",
				revokedByEmail: `${IDS.superAdmin}@example.invalid`,
				revocationReason: "Does not match the SC record",
				revokedLineage: true,
				// The approval evidence is kept.
				reviewedByEmail: `${IDS.superAdmin}@example.invalid`,
			})
			const row = await certificate()
			expect(row).toMatchObject({
				status: "revoked",
				revision: 5,
				revoked_by: IDS.superAdmin,
				reason: "Does not match the SC record",
				notified_at: null,
				reviewed_by: IDS.superAdmin,
			})
			expect(row.revoked_at).toBeInstanceOf(Date)
			const audits = await revokeAudits()
			expect(audits).toHaveLength(1)
			expect(audits[0].actor_user_id).toBe(IDS.superAdmin)
			expect(audits[0].payload).toMatchObject({
				actorId: IDS.superAdmin,
				oldStatus: "approved",
				newStatus: "revoked",
				reason: "Does not match the SC record",
				previousRevision: 4,
				revision: 5,
				approvedByUserId: IDS.superAdmin,
			})
			expect(typeof audits[0].payload.revokedAt).toBe("string")
		})

		it("refuses a stale revision with the current status and revision, and changes nothing", async () => {
			const error = await errorOf(
				lib.revokeEnpCommissionCertificate({
					userId: IDS.enp,
					reason: "Stale",
					expectedRevision: "3",
					actorUserId: IDS.superAdmin,
				})
			)
			expect(error.code).toBe("CONFLICT")
			expect(error.data).toEqual({ currentStatus: "approved", currentRevision: "4" })
			expect(await certificate()).toMatchObject({ status: "approved", revision: 4 })
			expect(await revokeAudits()).toHaveLength(0)
		})

		it("answers a repeat with CONFLICT revoked, never rewriting the reason or auditing twice", async () => {
			const first = { userId: IDS.enp, expectedRevision: "4", actorUserId: IDS.superAdmin }
			await lib.revokeEnpCommissionCertificate({ ...first, reason: "First" })
			const error = await errorOf(
				lib.revokeEnpCommissionCertificate({ ...first, reason: "Second" })
			)
			expect(error.code).toBe("CONFLICT")
			expect(error.data).toEqual({ currentStatus: "revoked", currentRevision: "5" })
			expect((await certificate()).reason).toBe("First")
			expect(await revokeAudits()).toHaveLength(1)
		})

		it("lets exactly one of two simultaneous revokes win", async () => {
			const attempt = (reason: string) =>
				lib.revokeEnpCommissionCertificate({
					userId: IDS.enp,
					reason,
					expectedRevision: "4",
					actorUserId: IDS.superAdmin,
				})
			const results = await Promise.allSettled([attempt("A"), attempt("B")])
			expect(results.filter(r => r.status === "fulfilled")).toHaveLength(1)
			const rejected = results.find(r => r.status === "rejected") as PromiseRejectedResult
			expect(rejected.reason.code).toBe("CONFLICT")
			expect(await revokeAudits()).toHaveLength(1)
			expect((await certificate()).revision).toBe(5)
		})

		it("rolls the revoke back when its audit row can not be written", async () => {
			await pg.query(`
				CREATE OR REPLACE FUNCTION qa_fail_t007_audit() RETURNS trigger AS $fn$
				BEGIN
					IF NEW.event_type = 'admin_enp_commission_certificate_revoked' THEN
						RAISE EXCEPTION 'injected audit failure';
					END IF;
					RETURN NEW;
				END
				$fn$ LANGUAGE plpgsql
			`)
			await pg.query(`CREATE TRIGGER qa_fail_t007_audit BEFORE INSERT ON audit_events
				FOR EACH ROW EXECUTE FUNCTION qa_fail_t007_audit()`)
			try {
				await expect(
					lib.revokeEnpCommissionCertificate({
						userId: IDS.enp,
						reason: "Will fail",
						expectedRevision: "4",
						actorUserId: IDS.superAdmin,
					})
				).rejects.toThrow(/injected audit failure|Failed query/)
			} finally {
				await pg.query("DROP TRIGGER IF EXISTS qa_fail_t007_audit ON audit_events")
				await pg.query("DROP FUNCTION IF EXISTS qa_fail_t007_audit()")
			}
			expect(await certificate()).toMatchObject({
				status: "approved",
				revision: 4,
				revoked_at: null,
			})
		})
	})

	describe("the one notice email", () => {
		beforeEach(() => resetApproved())

		it("sends one email per committed revoke, and none on a repeat", async () => {
			const input = { userId: IDS.enp, reason: "Mismatch", expectedRevision: "4" }
			const dto = await admin.revokeEnpCommissionCertificate(input, IDS.superAdmin)
			expect(dto.status).toBe("revoked")
			expect(sentEmails).toHaveLength(1)
			expect(sentEmails[0]).toMatchObject({
				to: `${IDS.enp}@example.invalid`,
				template: "enp_commission_certificate_revoked",
				vars: { name: "Ana", reason: "Mismatch" },
			})
			expect((await certificate()).notified_at).toBeInstanceOf(Date)

			await expect(
				admin.revokeEnpCommissionCertificate(input, IDS.superAdmin)
			).rejects.toMatchObject({
				code: "CONFLICT",
			})
			expect(sentEmails).toHaveLength(1)
		})

		it("keeps the revoke when the email fails, and a retry sends it exactly once", async () => {
			failNextEmail = true
			const input = { userId: IDS.enp, reason: "Mismatch", expectedRevision: "4" }
			await admin.revokeEnpCommissionCertificate(input, IDS.superAdmin)
			expect(sentEmails).toHaveLength(0)
			expect(await certificate()).toMatchObject({ status: "revoked", notified_at: null })

			// The superadmin retries: the CAS refuses, the pending notice goes out once.
			await expect(
				admin.revokeEnpCommissionCertificate(input, IDS.superAdmin)
			).rejects.toMatchObject({
				code: "CONFLICT",
			})
			expect(sentEmails).toHaveLength(1)
			await expect(
				admin.revokeEnpCommissionCertificate(input, IDS.superAdmin)
			).rejects.toMatchObject({
				code: "CONFLICT",
			})
			expect(sentEmails).toHaveLength(1)
		})
	})

	describe("re-approval of a revoked lineage", () => {
		beforeEach(async () => {
			await resetApproved()
			await lib.revokeEnpCommissionCertificate({
				userId: IDS.enp,
				reason: "Mismatch",
				expectedRevision: "4",
				actorUserId: IDS.superAdmin,
			})
			// What a replacement upload does: pending, next revision, revocation marker kept.
			await pg.query(
				`update enp_profiles set commission_certificate_status='pending',
					commission_certificate_revision = commission_certificate_revision + 1 where user_id=$1`,
				[IDS.enp]
			)
		})

		it("lists the replacement under Pending, as a revoked lineage", async () => {
			const page = await lib.listEnpCommissionCertificates({
				status: "pending",
				search: IDS.enp,
				page: 1,
				pageSize: 50,
			} as never)
			const row = page.items.find(item => item.userId === IDS.enp)
			expect(row).toMatchObject({ status: "pending", revokedLineage: true })
			const revoked = await lib.listEnpCommissionCertificates({
				status: "revoked",
				search: IDS.enp,
				page: 1,
				pageSize: 50,
			} as never)
			expect(revoked.items.find(item => item.userId === IDS.enp)).toBeUndefined()
		})

		it("refuses an admin, and lets a superadmin re-approve and clear the marker", async () => {
			const refused = await errorOf(
				lib.approveEnpCommissionCertificate(IDS.enp, IDS.superAdmin, { actorRole: "admin" })
			)
			expect(refused.code).toBe("FORBIDDEN")
			expect((await certificate()).status).toBe("pending")

			const dto = await lib.approveEnpCommissionCertificate(IDS.enp, IDS.superAdmin, {
				actorRole: "super_admin",
				expectedRevision: "6",
			})
			expect(dto).toMatchObject({ status: "approved", revokedLineage: false, revokedAt: null })
			expect(await certificate()).toMatchObject({
				status: "approved",
				revoked_at: null,
				reason: null,
			})
		})
	})

	describe("a revoked ENP is a non-ENP everywhere; consultations stay open", () => {
		beforeAll(async () => {
			if (!qaUrl) return
			await resetApproved()
			await lib.revokeEnpCommissionCertificate({
				userId: IDS.enp,
				reason: "Mismatch",
				expectedRevision: "4",
				actorUserId: IDS.superAdmin,
			})
		})

		it("fails the notarial-acts gate and the booking gate", async () => {
			const { assertEnpCommissionAllowsNotarialActs } =
				await import("../../auth-profile/lib/assert-enp-commission-active")
			const { assertEnpCanNotarize } =
				await import("../../appointments/lib/assert-enp-can-notarize")
			const gate = await assertEnpCommissionAllowsNotarialActs(IDS.enp)
			expect(gate.ok).toBe(false)
			await expect(assertEnpCanNotarize(IDS.enp)).rejects.toMatchObject({ code: "BAD_REQUEST" })
		})

		it("freezes notarization execution for anyone, but never a consultation", async () => {
			const { assertAppointmentNotarizationNotFrozen } =
				await import("../../auth-profile/lib/assert-notarization-not-frozen")
			await expect(
				assertAppointmentNotarizationNotFrozen({
					enpUserId: IDS.enp,
					appointmentPurpose: "notarization",
					kind: "standard",
				})
			).rejects.toMatchObject({ code: "FORBIDDEN" })
			await expect(
				assertAppointmentNotarizationNotFrozen({
					enpUserId: IDS.enp,
					appointmentPurpose: "consultation",
					kind: "standard",
				})
			).resolves.toBeUndefined()
		})

		it("refuses room admission to the notarization meeting, not to the consultation", async () => {
			const { SessionsService } = await import("../../sessions/sessions.service")
			const noop = new Proxy({}, { get: () => () => undefined })
			const sessions = new SessionsService(
				...(Array.from({ length: 10 }, () => noop) as never as ConstructorParameters<
					typeof SessionsService
				>)
			)
			const ctx = (userId: string) =>
				({ userId, role: "client", subOrgIds: [], activeSubOrgId: null }) as never
			for (const userId of [IDS.enp, IDS.client]) {
				await expect(
					sessions.lobbyCheck(ctx(userId), { appointmentId: IDS.notarization })
				).resolves.toEqual({
					kind: "notarization_unavailable",
					detail: "Notarization is unavailable for this appointment right now. Contact support.",
				})
				const consult = await sessions.lobbyCheck(ctx(userId), { appointmentId: IDS.consultation })
				expect(consult.kind).not.toBe("notarization_unavailable")
			}
			// A stranger learns nothing about the freeze.
			await expect(
				sessions.lobbyCheck(ctx(IDS.stranger), { appointmentId: IDS.notarization })
			).resolves.toEqual({ kind: "forbidden" })
		})

		it("shows as a consultation-only Lawyer on the public profile", async () => {
			const { PublicProfileService } = await import("../../public-profile/public-profile.service")
			const profile = await new PublicProfileService({
				liveWorkspaceByUser: async () => new Map<string, string>(),
			} as never).get(IDS.enp)
			expect(profile.kind).toBe("lawyer")
			expect(profile.offers).toEqual({ notarization: false, consultation: true })
			expect(profile.commission).toBeNull()
			const json = JSON.stringify(profile)
			expect(json).not.toContain("Mismatch")
			expect(json).not.toContain(IDS.superAdmin)
		})

		it("is in the lawyers directory listing, not the notarization one", async () => {
			const { and, eq } = await import("drizzle-orm")
			const { enpProfiles, users } = await import("@repo/db/schema")
			const { db } = await import("@/common/database/database.client")
			const { buildDirectorySearchConditions } =
				await import("../../appointments/lib/directory-search-filters")
			const find = async (input: Record<string, unknown>) =>
				db
					.select({ id: enpProfiles.userId })
					.from(enpProfiles)
					.innerJoin(users, eq(users.id, enpProfiles.userId))
					.where(
						and(eq(enpProfiles.userId, IDS.enp), ...buildDirectorySearchConditions(input as never))
					)
			expect(await find({ purpose: "notarization" })).toHaveLength(0)
			expect(await find({ listing: "lawyers" })).toHaveLength(1)
		})

		it("reads as Lawyer in Users & Roles and is not in the ENP filter", async () => {
			const all = await admin.listUsers({ search: IDS.enp, limit: 5 })
			expect(all.items.find(u => u.id === IDS.enp)?.role).toBe("lawyer")
			const enps = await admin.listUsers({ search: IDS.enp, role: "enp", limit: 5 })
			expect(enps.items.find(u => u.id === IDS.enp)).toBeUndefined()
			const lawyers = await admin.listUsers({ search: IDS.enp, role: "lawyer", limit: 5 })
			expect(lawyers.items.find(u => u.id === IDS.enp)).toBeDefined()
		})
	})
})
