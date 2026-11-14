/**
 * QUA-609: a sealed QSIGN act becomes Complete in the ENB registry.
 *
 * Runs against a real Postgres only. It skips unless QUA609_TEST_DATABASE_URL is a loopback
 * database named qlegal_qua609 (a fresh throwaway database, never a shared or hosted one). The
 * schema is pushed from the Drizzle schema (drizzle-kit push), as the project's own tooling does,
 * so the real tables, columns and constraints are what the code runs against. The password stays in the environment.
 * Nothing here touches S3 or any hosted service.
 *
 * AC1 seal path + idempotent re-seal, AC2 sync, AC3 repair, AC4 list, AC5 DocOnChain unchanged.
 */
import { Logger } from "@nestjs/common"
import { eq, sql } from "drizzle-orm"
import { Client } from "pg"

import type * as SchemaModule from "@repo/db/schema"

import type * as DatabaseClientModule from "@/common/database/database.client"

import type { QsignNotarizeSealService as SealServiceClass } from "../../qsign-signing/qsign-notarize-seal.service"
import type { RegistryService as RegistryServiceClass } from "../registry.service"
import type * as HelperModule from "./complete-registry-act-on-qsign-seal"

const url = process.env.QUA609_TEST_DATABASE_URL
const suite = url ? describe : describe.skip

function assertThrowawayDatabase(value: string) {
	const parsed = new URL(value)
	if (!["127.0.0.1", "localhost", "::1"].includes(parsed.hostname)) {
		throw new Error(`Refusing non-local database host ${parsed.hostname}`)
	}
	if (parsed.pathname !== "/qlegal_qua609") {
		throw new Error(`Refusing non-throwaway database ${parsed.pathname}`)
	}
}

async function assertSchemaPushed(client: Client) {
	const present = await client.query(
		`SELECT 1 FROM information_schema.columns WHERE table_name = 'quicksign_signers' AND column_name = 'role'`
	)
	if (!present.rowCount) {
		throw new Error(
			"qlegal_qua609 has no schema. Build it from the Drizzle schema first: " +
				"DATABASE_URL=<this url> pnpm -F @repo/db exec drizzle-kit push --force"
		)
	}
}

const SEALED_AT = new Date("2026-11-14T03:00:00.000Z")
const LATER = new Date("2026-11-15T09:30:00.000Z")
const SHA = "a".repeat(64)

suite("QUA-609 sealed QSIGN act completes (Postgres)", () => {
	let client: Client
	let database: typeof DatabaseClientModule
	let schema: typeof SchemaModule
	let helper: typeof HelperModule
	let RegistryService: typeof RegistryServiceClass
	let SealService: typeof SealServiceClass

	beforeAll(async () => {
		if (!url) return
		assertThrowawayDatabase(url)
		process.env.DATABASE_URL = url
		process.env.NODE_ENV = "test"
		process.env.CORS_ORIGINS ??= "http://localhost:3001"
		process.env.BETTER_AUTH_SECRET ??= "qua609-registry-completion-test-secret"
		process.env.BETTER_AUTH_TRUSTED_ORIGINS ??= "http://localhost:3001"
		client = new Client({ connectionString: url })
		await client.connect()
		await assertSchemaPushed(client)
		database = await import("@/common/database/database.client")
		schema = await import("@repo/db/schema")
		helper = await import("./complete-registry-act-on-qsign-seal")
		RegistryService = (await import("../registry.service")).RegistryService
		SealService = (await import("../../qsign-signing/qsign-notarize-seal.service"))
			.QsignNotarizeSealService
	}, 180_000)

	afterAll(async () => {
		await client?.end()
		await database?.dbPool.end()
	})

	beforeEach(async () => {
		jest.restoreAllMocks()
		await client.query(`TRUNCATE users CASCADE`)
		await client.query(
			`INSERT INTO users (id, name, email) VALUES
				('enp-1', 'Elena Cruz', 'elena@notario.example'),
				('enp-2', 'Other Notary', 'other@notario.example'),
				('principal-1', 'Ada Lovelace', 'ada@example.com')`
		)
		await client.query(
			`INSERT INTO sub_orgs (id, owner_id, name, kind) VALUES ('sub-1', 'enp-1', 'Cruz Notary', 'personal')`
		)
		await client.query(
			`INSERT INTO enp_profiles (user_id, sub_org_id, first_name, last_name, prefix, directory_base_fee_php)
			 VALUES ('enp-1', 'sub-1', 'Elena', 'Cruz', 'Atty.', 500)`
		)
		for (const id of ["file-1", "file-2", "file-3", "sealed-1", "sealed-2", "sealed-3"]) {
			await client.query(
				`INSERT INTO file_objects (id, sub_org_id, owner_user_id, bucket, s3_key, mime, size_bytes, sha256, purpose)
				 VALUES ($1, 'sub-1', 'enp-1', 'local-test', $1, 'application/pdf', 10, $2, 'quicksign_document')`,
				[id, SHA]
			)
		}
		await client.query(
			`INSERT INTO appointments (id, client_user_id, enp_user_id, title, scheduled_at, notarization_type, session_mode, status)
			 VALUES ('appt-1', 'principal-1', 'enp-1', 'Special Power of Attorney', '2026-11-14T01:00:00Z',
			         'acknowledgment', 'remote', 'ended')`
		)
		await client.query(
			`INSERT INTO appointment_documents (appointment_id, file_object_id, display_name, document_type, notarization_type, fee_php, fee_remarks)
			 VALUES ('appt-1', 'file-1', 'Special Power of Attorney', 'Special Power of Attorney',
			         'acknowledgment', 800, 'Includes courier')`
		)
	})

	type ProjectSeed = {
		id?: string
		file?: string
		provider?: string | null
		status?: string
		sealed?: string | null
		enp?: string
		uuid?: string | null
		appointment?: string | null
	}

	async function seedProject(seed: ProjectSeed = {}) {
		const id = seed.id ?? "project-1"
		const sealed = seed.sealed === undefined ? null : seed.sealed
		await client.query(
			`INSERT INTO quicksign_projects (
				id, enp_user_id, document_file_object_id, appointment_id, signing_provider, status, title,
				doconchain_project_uuid, notarized_file_object_id, sealed_at, completed_at)
			 VALUES ($1, $2, $3, $4, $5, $6, 'Special Power of Attorney', $7, $8, $9, $9)`,
			[
				id,
				seed.enp ?? "enp-1",
				seed.file ?? "file-1",
				seed.appointment === undefined ? "appt-1" : seed.appointment,
				seed.provider === undefined ? "qsign" : seed.provider,
				seed.status ?? "pending_signatures",
				seed.uuid ?? null,
				sealed,
				sealed ? SEALED_AT : null,
			]
		)
		await client.query(
			`INSERT INTO quicksign_signers (id, project_id, first_name, last_name, email, role, sequence_order)
			 VALUES ($1, $2, 'Ada', 'Lovelace', 'ada@example.com', 'principal', 1)`,
			[`signer-${id}`, id]
		)
		return id
	}

	async function seedAct(
		over: {
			id?: string
			file?: string
			enp?: string
			status?: string
			reason?: string | null
			circumstances?: string | null
			title?: string
			parties?: unknown[]
			fee?: number | null
			description?: string
		} = {}
	) {
		const id = over.id ?? "act-1"
		await client.query(
			`INSERT INTO registry_acts (
				id, enp_user_id, appointment_id, act_number, act_type, title, parties, executed_at,
				storage_expires_at, description, completion_status, incomplete_reason,
				incomplete_circumstances, fee_php, book_no, page_no, entry_number)
			 VALUES ($1, $2, 'appt-1', $1, 'acknowledgment', $3, $4::jsonb, '2026-11-14T01:00:00Z',
			         '2033-11-14T01:00:00Z', $5, $6, $7, $8, $9, '11', '1', $1)`,
			[
				id,
				over.enp ?? "enp-1",
				over.title ?? "Document awaiting notarization",
				JSON.stringify(over.parties ?? []),
				over.description ?? `qlegal-file:${over.file ?? "file-1"}`,
				over.status ?? "incomplete",
				over.reason === undefined ? "Awaiting notarization session" : over.reason,
				over.circumstances ?? null,
				over.fee === undefined ? null : over.fee,
			]
		)
		return id
	}

	async function actRow(id = "act-1") {
		const [row] = await database.db
			.select()
			.from(schema.registryActs)
			.where(eq(schema.registryActs.id, id))
		return row!
	}

	function sealService() {
		return new SealService({} as never, {} as never, null)
	}

	async function seal(options: { signedAt?: Date; fail?: boolean; project?: string } = {}) {
		const projectId = options.project ?? "project-1"
		const [project] = await database.db
			.select()
			.from(schema.quicksignProjects)
			.where(eq(schema.quicksignProjects.id, projectId))
		const service = sealService() as unknown as {
			linkPackage(
				ctx: unknown,
				projects: unknown[],
				fileObjectId: string,
				sha256: string
			): Promise<void>
		}
		await database.db.transaction(async tx => {
			await service.linkPackage(
				{ tx, signedAt: options.signedAt ?? SEALED_AT, actorUserId: "enp-1" },
				[project],
				"sealed-1",
				SHA
			)
			if (options.fail) throw new Error("seal rolled back")
		})
	}

	// ---------------------------------------------------------------- AC1: seal path

	describe("AC1 the seal completes the act", () => {
		it("marks the act completed in the seal transaction and fills parties, fee and title", async () => {
			await seedProject()
			await seedAct()
			await seal()

			const act = await actRow()
			expect(act.completionStatus).toBe("completed")
			expect(act.incompleteReason).toBeNull()
			expect(act.incompleteCircumstances).toBeNull()
			expect(act.parties).toEqual([
				{
					name: "Ada Lovelace",
					role: "Principal",
					userId: "principal-1",
					email: "ada@example.com",
				},
				{ name: "Atty. Elena Cruz", role: "Notary", userId: "enp-1" },
			])
			expect(act.feePhp).toBe(800)
			expect(act.feeRemarks).toBe("Includes courier")
			expect(act.title).toBe("Special Power of Attorney")
			expect(act.documentUrl).toBe("/api/v1/quicksign/project-1/notarized-pdf")
			// A JS Date from the ceremony, not the database clock.
			expect(act.updatedAt.getTime()).toBe(SEALED_AT.getTime())
			// REN is unchanged: the appointment and the act type are not touched.
			expect(act.actType).toBe("acknowledgment")
			const [appointment] = await database.db
				.select()
				.from(schema.appointments)
				.where(eq(schema.appointments.id, "appt-1"))
			expect(appointment!.sessionMode).toBe("remote")
		})

		it("rolls the completion back with the seal when the transaction fails", async () => {
			await seedProject()
			await seedAct()
			await expect(seal({ fail: true })).rejects.toThrow("seal rolled back")

			const act = await actRow()
			expect(act.completionStatus).toBe("incomplete")
			expect(act.incompleteReason).toBe("Awaiting notarization session")
			expect(act.parties).toEqual([])
			expect(act.feePhp).toBeNull()
			const [project] = await database.db.select().from(schema.quicksignProjects)
			expect(project!.status).toBe("pending_signatures")
		})

		it("is idempotent: a re-seal or retry changes nothing and duplicates nothing", async () => {
			await seedProject()
			await seedAct()
			await seal()
			const first = await actRow()

			await seal({ signedAt: LATER })
			const second = await actRow()

			expect(second).toEqual(first)
			expect(second.updatedAt.getTime()).toBe(SEALED_AT.getTime())
			const count = await client.query(`SELECT count(*)::int AS n FROM registry_acts`)
			expect(count.rows[0].n).toBe(1)
		})

		it("never regresses a completed act or edits a void one", async () => {
			await seedProject()
			await seedAct({
				id: "act-done",
				status: "completed",
				reason: null,
				title: "Edited by the notary",
				fee: 1200,
				parties: [{ name: "Existing Party", role: "Principal" }],
			})
			await client.query(
				`UPDATE registry_acts SET fee_remarks = 'Notary remark', executed_at = '2026-11-12T05:00:00Z' WHERE id = 'act-done'`
			)
			await seedAct({
				id: "act-void",
				status: "void",
				reason: null,
				description: "qlegal-file:file-1|y",
			})
			const before = { done: await actRow("act-done"), void: await actRow("act-void") }

			await seal()

			const done = await actRow("act-done")
			expect({ ...done, updatedAt: null, documentUrl: null }).toEqual({
				...before.done,
				updatedAt: null,
				documentUrl: null,
			})
			expect(done.completionStatus).toBe("completed")
			expect(done.title).toBe("Edited by the notary")
			expect(done.feePhp).toBe(1200)
			// The package link is the existing behaviour for every act of the document; nothing else moves.
			const voided = await actRow("act-void")
			expect(voided.completionStatus).toBe("void")
			expect({ ...voided, documentUrl: null, updatedAt: null }).toEqual({
				...before.void,
				documentUrl: null,
				updatedAt: null,
			})
		})

		it("does not create an act when none was reserved, and does not touch another document's act", async () => {
			await seedProject()
			await seedAct({ id: "act-other", file: "file-2", description: "qlegal-file:file-2" })
			await seal()

			const rows = await database.db.select().from(schema.registryActs)
			expect(rows.map(r => r.id)).toEqual(["act-other"])
			expect((await actRow("act-other")).completionStatus).toBe("incomplete")
		})

		it("a registry write that fails does not fail the seal; the repair completes the act later", async () => {
			await seedProject()
			await seedAct()
			jest
				.spyOn(helper, "completeRegistryActsForSealedQsignProject")
				.mockImplementationOnce(async executor => {
					await (executor as unknown as { execute: (q: unknown) => Promise<unknown> }).execute(
						sql`SELECT * FROM table_that_does_not_exist`
					)
					return { completed: 0 }
				})
			const warn = jest.spyOn(Logger.prototype, "warn").mockImplementation(() => undefined)

			await seal()

			const [project] = await database.db.select().from(schema.quicksignProjects)
			expect(project!.status).toBe("completed")
			expect(project!.notarizedFileObjectId).toBe("sealed-1")
			expect((await actRow()).completionStatus).toBe("incomplete")
			expect(warn).toHaveBeenCalledWith(expect.stringContaining("the registry repair will"))

			await repair()
			expect((await actRow()).completionStatus).toBe("completed")
		})
	})

	// ---------------------------------------------------------------- AC3: repair

	function service(extra: Record<string, unknown> = {}) {
		const log = new Logger("test")
		jest.spyOn(log, "warn").mockImplementation(() => undefined)
		jest.spyOn(log, "log").mockImplementation(() => undefined)
		jest.spyOn(log, "debug").mockImplementation(() => undefined)
		return Object.assign(Object.create(RegistryService.prototype), { log }, extra) as InstanceType<
			typeof RegistryService
		>
	}

	async function repair(enp = "enp-1") {
		await (
			service() as unknown as { repairSealedQsignIncompleteActs(enp: string): Promise<void> }
		).repairSealedQsignIncompleteActs(enp)
	}

	describe("AC3 repair completes stuck acts only when a sealed package exists", () => {
		it("completes a stuck act whose QSIGN project is sealed", async () => {
			await seedProject({ status: "completed", sealed: "sealed-1" })
			await seedAct()
			await repair()

			const act = await actRow()
			expect(act.completionStatus).toBe("completed")
			expect(act.incompleteReason).toBeNull()
			expect(act.parties).toHaveLength(2)
			expect(act.feePhp).toBe(800)
			expect(act.title).toBe("Special Power of Attorney")
		})

		it("repairs acts stuck on the mid-session and session-ended reasons too", async () => {
			await seedProject({ status: "completed", sealed: "sealed-1" })
			await seedAct({ id: "act-a", reason: "Awaiting end of notarization session" })
			await seedAct({
				id: "act-b",
				reason: "Session ended without notarization",
				description: "qlegal-file:file-1|b",
			})
			await repair()
			expect((await actRow("act-a")).completionStatus).toBe("completed")
			expect((await actRow("act-b")).completionStatus).toBe("completed")
		})

		it("leaves an unsealed session incomplete", async () => {
			await seedProject({ status: "pending_signatures" })
			await seedAct()
			await repair()
			const act = await actRow()
			expect(act.completionStatus).toBe("incomplete")
			expect(act.incompleteReason).toBe("Awaiting notarization session")
		})

		it.each([
			["completed status but no package", { status: "completed", sealed: null }],
			["cancelled", { status: "cancelled", sealed: null }],
			["declined", { status: "declined", sealed: null }],
		])("leaves an abandoned session incomplete (%s)", async (_name, seed) => {
			await seedProject(seed)
			await seedAct()
			await repair()
			expect((await actRow()).completionStatus).toBe("incomplete")
		})

		it("needs the seal time as well as the package file", async () => {
			await seedProject({ status: "completed", sealed: "sealed-1" })
			await client.query(`UPDATE quicksign_projects SET sealed_at = NULL WHERE id = 'project-1'`)
			await seedAct()
			await repair()
			expect((await actRow()).completionStatus).toBe("incomplete")
		})

		it("repairs only the sealed document's act when the ENP has several", async () => {
			await seedProject({ status: "completed", sealed: "sealed-1" })
			await seedProject({ id: "project-2", file: "file-2", status: "pending_signatures" })
			await seedAct()
			await seedAct({ id: "act-2", file: "file-2" })
			await repair()
			expect((await actRow("act-1")).completionStatus).toBe("completed")
			expect((await actRow("act-2")).completionStatus).toBe("incomplete")
		})

		it("does not touch a reason a notary recorded, void acts, or another ENP's acts", async () => {
			await seedProject({ status: "completed", sealed: "sealed-1" })
			await seedAct({
				id: "act-manual",
				reason: "Principal could not sign",
				circumstances: "Left early",
			})
			await seedAct({
				id: "act-void",
				status: "void",
				reason: null,
				description: "qlegal-file:file-1|v",
			})
			await repair()
			expect((await actRow("act-manual")).completionStatus).toBe("incomplete")
			expect((await actRow("act-manual")).incompleteReason).toBe("Principal could not sign")
			expect((await actRow("act-void")).completionStatus).toBe("void")

			await seedAct({ id: "act-enp2", enp: "enp-2", description: "qlegal-file:file-1|e" })
			await repair()
			expect((await actRow("act-enp2")).completionStatus).toBe("incomplete")
		})

		it("never completes an act from a DocOnChain project, even one with a package", async () => {
			await seedProject({
				provider: "doconchain",
				status: "completed",
				sealed: "sealed-1",
				uuid: "uuid-1",
			})
			await seedAct()
			await repair()
			expect((await actRow()).completionStatus).toBe("incomplete")
		})

		it("is idempotent", async () => {
			await seedProject({ status: "completed", sealed: "sealed-1" })
			await seedAct()
			await repair()
			const first = await actRow()
			await new Promise(resolve => setTimeout(resolve, 15))
			await repair()
			expect(await actRow()).toEqual(first)
		})
	})

	// ---------------------------------------------------------------- AC2: sync

	function syncService() {
		const calls = { token: 0, details: 0 }
		const svc = service({
			dc: {
				getAccessToken: async () => {
					calls.token += 1
					return "test-token"
				},
				getProjectDetails: async () => {
					calls.details += 1
					return { projectStatus: "COMPLETED", signers: [] }
				},
				fetchVaultDocumentCode: async () => null,
			},
			docusign: { isConfigured: () => false },
			scheduleEnbBackup: () => undefined,
			tryPersistNotarizedPdfUrl: async () => undefined,
			tryScSyncRegistryActAfterInsert: async () => undefined,
			backfillMissingEnbBookPages: async () => undefined,
		})
		return { svc, calls }
	}

	function sync(svc: InstanceType<typeof RegistryService>) {
		return svc.syncActsFromEndedMeeting({
			appointmentId: "appt-1",
			enpUserId: "enp-1",
			meetingEndedAt: SEALED_AT,
		})
	}

	describe("AC2 sync accepts a sealed QSIGN project with no DocOnChain UUID", () => {
		it("completes the reserved act without asking DocOnChain, keeping the reserved description", async () => {
			await seedProject({ status: "completed", sealed: "sealed-1" })
			await seedAct()
			const { svc, calls } = syncService()

			const result = await sync(svc)

			expect(result.skipped).toBe(1) // an existing act is refreshed, which sync counts as skipped
			expect(calls.details).toBe(0)
			const act = await actRow()
			expect(act.completionStatus).toBe("completed")
			expect(act.incompleteReason).toBeNull()
			expect(act.description).toBe("qlegal-file:file-1")
			expect(act.parties.map(p => p.name)).toContain("Ada Lovelace")
			expect(act.feePhp).toBe(800)
			expect(act.actType).toBe("acknowledgment")
		})

		it("creates a completed act when none was reserved", async () => {
			await seedProject({ status: "completed", sealed: "sealed-1" })
			const { svc } = syncService()

			const result = await sync(svc)

			expect(result.created).toBe(1)
			const rows = await database.db.select().from(schema.registryActs)
			expect(rows).toHaveLength(1)
			expect(rows[0]!.completionStatus).toBe("completed")
			expect(rows[0]!.incompleteReason).toBeNull()
			expect(rows[0]!.description).toBe("qlegal-file:file-1")
		})

		it("is idempotent: syncing twice leaves one completed act", async () => {
			await seedProject({ status: "completed", sealed: "sealed-1" })
			await seedAct()
			const { svc } = syncService()
			await sync(svc)
			await sync(svc)
			const rows = await database.db.select().from(schema.registryActs)
			expect(rows).toHaveLength(1)
			expect(rows[0]!.completionStatus).toBe("completed")
		})

		it("still skips an unsealed QSIGN project with no UUID", async () => {
			await seedProject({ status: "pending_signatures" })
			await seedAct()
			const { svc } = syncService()
			const result = await sync(svc)
			expect(result).toEqual({ created: 0, skipped: 1 })
			expect((await actRow()).completionStatus).toBe("incomplete")
		})
	})

	// ------------------------------------------------ AC5: DocOnChain unchanged

	describe("AC5 DocOnChain behaviour is unchanged", () => {
		it("still skips a DocOnChain project with no UUID, even if it is completed with a package", async () => {
			await seedProject({ provider: "doconchain", status: "completed", sealed: "sealed-1" })
			await seedAct()
			const { svc, calls } = syncService()
			const result = await sync(svc)
			expect(result).toEqual({ created: 0, skipped: 1 })
			expect(calls.details).toBe(0)
			expect((await actRow()).completionStatus).toBe("incomplete")
		})

		it("still asks DocOnChain and keeps its description format for a project with a UUID", async () => {
			await seedProject({ provider: "doconchain", status: "pending_signatures", uuid: "uuid-1" })
			await seedAct()
			const { svc, calls } = syncService()
			await sync(svc)
			expect(calls.details).toBeGreaterThan(0) // DocOnChain is still consulted (twice today, as before)
			const act = await actRow()
			expect(act.completionStatus).toBe("completed")
			expect(act.description).toBe("qlegal-dc:uuid-1|qlegal-file:file-1|qlegal-mode:live")
		})

		it("the repair leaves a DocOnChain act alone", async () => {
			await seedProject({
				provider: "doconchain",
				status: "completed",
				sealed: "sealed-1",
				uuid: "uuid-1",
			})
			await seedAct({
				status: "completed",
				reason: null,
				title: "Kept",
				fee: 5,
				parties: [{ name: "Kept", role: "Principal" }],
			})
			const before = await actRow()
			await repair()
			expect(await actRow()).toEqual(before)
		})
	})

	// ---------------------------------------------------------------- AC4: list

	describe("AC4 the registry list shows Complete with no reason", () => {
		it("a previously stuck sealed act lists as completed with no reason, still REN", async () => {
			await seedProject({ status: "completed", sealed: "sealed-1" })
			await seedAct()
			const list = await service().findAllForEnp("enp-1", { runMaintenance: false })

			const act = list.find(a => a.id === "act-1")!
			expect(act).toBeDefined()
			expect(act.completionStatus).toBe("completed")
			expect(act.incompleteReason ?? null).toBeNull()
			expect(act.sessionMode).toBe("remote")
		})

		it("the detail of a sealed act is Complete with no reason straight after the seal", async () => {
			await seedProject()
			await seedAct()
			await seal()
			const svc = service()
			// The enrichment steps read other tables; the status and reason come from the stored row.
			for (const name of [
				"attachPrincipalEnbSignatures",
				"attachIenNotarialAttestations",
				"attachNotarizationLocations",
				"attachEnbAccessRequests",
				"attachSigningModes",
				"attachDocumentPasswords",
			]) {
				;(svc as unknown as Record<string, unknown>)[name] = async (...args: unknown[]) =>
					Array.isArray(args[args.length - 1]) ? args[args.length - 1] : args[0]
			}
			;(svc as unknown as Record<string, unknown>).assertActVisibleInNotarialBookAsync = async () =>
				undefined
			jest
				.spyOn(
					await import("./resolve-party-identity-evidence"),
					"resolvePartyIdentityEvidenceForActs"
				)
				.mockImplementation(async acts => acts as never)
			const act = await svc.findOneForEnp("enp-1", "act-1")
			expect(act.completionStatus).toBe("completed")
			expect(act.incompleteReason ?? null).toBeNull()
			expect(act.incompleteCircumstances ?? null).toBeNull()
		})

		it("an unsealed session still lists as incomplete with its reason", async () => {
			await seedProject({ status: "pending_signatures" })
			await seedAct()
			const list = await service().findAllForEnp("enp-1", { runMaintenance: false })
			const act = list.find(a => a.id === "act-1")!
			expect(act.completionStatus).toBe("incomplete")
			expect(act.incompleteReason).toBe("Awaiting notarization session")
		})
	})
})
