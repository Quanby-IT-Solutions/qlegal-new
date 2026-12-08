/**
 * QUA-614: the remaining ENB gaps for a sealed QSIGN act.
 *
 * Runs against a real Postgres only. It skips unless QUA614_TEST_DATABASE_URL is a loopback
 * database named qlegal_enbgaps (a fresh throwaway database, never a shared or hosted one). Build
 * its schema first with `DATABASE_URL=<url> pnpm -F @repo/db exec drizzle-kit push --force`.
 * Sealed packages are written to and read from a temporary local-disk store, so nothing touches
 * S3 or any hosted service.
 *
 * AC1 court upload bytes, AC2 monthly gate, AC3 executedAt, AC4 address and ID type,
 * AC5 missing ENB signatures, AC6 DocOnChain unchanged and the book render.
 */
import { BadRequestException, Logger } from "@nestjs/common"
import { spawnSync } from "node:child_process"
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { eq } from "drizzle-orm"
import { PDFDocument, StandardFonts } from "pdf-lib"
import { Client } from "pg"

import { notarialBookLocationLabel, type RegistryAct } from "@repo/contracts"
import type * as SchemaModule from "@repo/db/schema"

import type * as BuildBookModule from "@/services/sc-registry/enb-book-pdf"
import type * as DatabaseClientModule from "@/common/database/database.client"
import type { DiskFileStorageAdapter as DiskAdapterClass } from "@/modules/v1/files/file-storage.adapter"
import type { FilesService as FilesServiceType } from "@/modules/v1/files/files.service"

import type { QsignNotarizeSealService as SealServiceClass } from "../../qsign-signing/qsign-notarize-seal.service"
import type { RegistryService as RegistryServiceClass } from "../registry.service"
import type * as GateModule from "./monthly-book-upload-gate"

const url = process.env.QUA614_TEST_DATABASE_URL
const suite = url ? describe : describe.skip

function assertThrowawayDatabase(value: string) {
	const parsed = new URL(value)
	if (!["127.0.0.1", "localhost", "::1"].includes(parsed.hostname)) {
		throw new Error(`Refusing non-local database host ${parsed.hostname}`)
	}
	if (parsed.pathname !== "/qlegal_enbgaps") {
		throw new Error(`Refusing non-throwaway database ${parsed.pathname}`)
	}
}

const OUT_DIR = process.env.QUA614_RENDER_OUT_DIR ?? "/workspace/qsign-enb-gaps-out"
const SEALED_AT = new Date("2026-11-14T03:00:00.000Z")
const SCHEDULED_AT = new Date("2026-11-14T01:00:00.000Z")
const LATER = new Date("2026-11-15T09:30:00.000Z")
const SHA = "a".repeat(64)
const ADDRESS = { homeStreet: "12 Rizal St", barangay: "Poblacion", cityProvince: "Makati City" }
const SIGNATURE_FALLBACK = "[digital signature on the notarized electronic document]"

async function realPdf(label: string): Promise<Buffer> {
	const doc = await PDFDocument.create()
	const page = doc.addPage([300, 200])
	page.drawText(label, {
		x: 20,
		y: 100,
		size: 12,
		font: await doc.embedFont(StandardFonts.Helvetica),
	})
	return Buffer.from(await doc.save())
}

suite("QUA-614 sealed QSIGN act ENB gaps (Postgres)", () => {
	let client: Client
	let database: typeof DatabaseClientModule
	let schema: typeof SchemaModule
	let RegistryService: typeof RegistryServiceClass
	let SealService: typeof SealServiceClass
	let storageRoot: string
	let DiskAdapter: typeof DiskAdapterClass
	let FilesServiceClass: typeof FilesServiceType
	let buildBook: typeof BuildBookModule
	let gate: typeof GateModule

	beforeAll(async () => {
		if (!url) return
		assertThrowawayDatabase(url)
		process.env.DATABASE_URL = url
		process.env.NODE_ENV = "test"
		process.env.LOCAL_DISK_SIGNING_SECRET ??= "qua614-local-disk-test-secret"
		process.env.CORS_ORIGINS ??= "http://localhost:3001"
		process.env.BETTER_AUTH_SECRET ??= "qua614-enb-gaps-test-secret"
		process.env.BETTER_AUTH_TRUSTED_ORIGINS ??= "http://localhost:3001"
		client = new Client({ connectionString: url })
		await client.connect()
		const present = await client.query(
			`SELECT 1 FROM information_schema.columns WHERE table_name = 'quicksign_signers' AND column_name = 'role'`
		)
		if (!present.rowCount) {
			throw new Error(
				"qlegal_enbgaps has no schema. Build it first: DATABASE_URL=<this url> pnpm -F @repo/db exec drizzle-kit push --force"
			)
		}
		storageRoot = mkdtempSync(join(tmpdir(), "qua614-storage-"))
		database = await import("@/common/database/database.client")
		schema = await import("@repo/db/schema")
		RegistryService = (await import("../registry.service")).RegistryService
		SealService = (await import("../../qsign-signing/qsign-notarize-seal.service"))
			.QsignNotarizeSealService
		DiskAdapter = (await import("@/modules/v1/files/file-storage.adapter")).DiskFileStorageAdapter
		FilesServiceClass = (await import("@/modules/v1/files/files.service")).FilesService
		buildBook = await import("@/services/sc-registry/enb-book-pdf")
		gate = await import("./monthly-book-upload-gate")
		mkdirSync(OUT_DIR, { recursive: true })
	}, 180_000)

	afterAll(async () => {
		await client?.end()
		await database?.dbPool.end()
		if (storageRoot) rmSync(storageRoot, { recursive: true, force: true })
	})

	beforeEach(async () => {
		jest.restoreAllMocks()
		await client.query(`TRUNCATE users CASCADE`)
		await client.query(
			`INSERT INTO users (id, name, email) VALUES
				('enp-1', 'Elena Cruz', 'elena@notario.example'),
				('principal-1', 'Ada Lovelace', 'ada@example.com'),
				('principal-2', 'Grace Hopper', 'grace@example.com')`
		)
		await client.query(
			`INSERT INTO sub_orgs (id, owner_id, name, kind) VALUES ('sub-1', 'enp-1', 'Cruz Notary', 'personal')`
		)
		await client.query(
			`INSERT INTO enp_profiles (user_id, sub_org_id, first_name, last_name, prefix, directory_base_fee_php)
			 VALUES ('enp-1', 'sub-1', 'Elena', 'Cruz', 'Atty.', 500)`
		)
		await client.query(
			`INSERT INTO client_profiles (user_id, first_name, last_name, home_street, barangay, city_province)
			 VALUES ('principal-1', 'Ada', 'Lovelace', $1, $2, $3)`,
			[ADDRESS.homeStreet, ADDRESS.barangay, ADDRESS.cityProvince]
		)
		await client.query(
			`INSERT INTO client_profiles (user_id, first_name, last_name, government_id_type)
			 VALUES ('principal-2', 'Grace', 'Hopper', 'passport')`
		)
		for (const id of ["file-1", "file-2", "file-3", "sealed-1", "sealed-2"]) {
			await client.query(
				`INSERT INTO file_objects (id, sub_org_id, owner_user_id, bucket, s3_key, mime, size_bytes, sha256, purpose)
				 VALUES ($1, 'sub-1', 'enp-1', 'local-test', $1, 'application/pdf', 10, $2, 'quicksign_document')`,
				[id, SHA]
			)
		}
		await seedAppointment("appt-1", "file-1", SCHEDULED_AT)
	})

	async function seedAppointment(id: string, file: string, scheduled: Date, mode = "remote") {
		await client.query(
			`INSERT INTO appointments (id, client_user_id, enp_user_id, title, scheduled_at, notarization_type, session_mode, status)
			 VALUES ($1, 'principal-1', 'enp-1', 'Special Power of Attorney', $2, 'acknowledgment', $3, 'ended')`,
			[id, scheduled, mode]
		)
		await client.query(
			`INSERT INTO appointment_documents (appointment_id, file_object_id, display_name, document_type, notarization_type, fee_php, fee_remarks)
			 VALUES ($1, $2, 'Special Power of Attorney', 'Special Power of Attorney', 'acknowledgment', 800, 'Includes courier')`,
			[id, file]
		)
	}

	async function seedProject(
		seed: {
			id?: string
			file?: string
			appointment?: string
			provider?: string
			status?: string
			sealed?: string | null
			uuid?: string | null
			signerEmail?: string
			signerFirst?: string
			signerLast?: string
		} = {}
	) {
		const id = seed.id ?? "project-1"
		const sealed = seed.sealed === undefined ? null : seed.sealed
		await client.query(
			`INSERT INTO quicksign_projects (
				id, enp_user_id, document_file_object_id, appointment_id, signing_provider, status, title,
				doconchain_project_uuid, notarized_file_object_id, sealed_at, completed_at)
			 VALUES ($1, 'enp-1', $2, $3, $4, $5, 'Special Power of Attorney', $6, $7, $8, $8)`,
			[
				id,
				seed.file ?? "file-1",
				seed.appointment ?? "appt-1",
				seed.provider ?? "qsign",
				seed.status ?? "pending_signatures",
				seed.uuid ?? null,
				sealed,
				sealed ? SEALED_AT : null,
			]
		)
		await client.query(
			`INSERT INTO quicksign_signers (id, project_id, first_name, last_name, email, role, sequence_order)
			 VALUES ($1, $2, $3, $4, $5, 'principal', 1)`,
			[
				`signer-${id}`,
				id,
				seed.signerFirst ?? "Ada",
				seed.signerLast ?? "Lovelace",
				seed.signerEmail ?? "ada@example.com",
			]
		)
		return id
	}

	async function seedAct(
		over: {
			id?: string
			file?: string
			appointment?: string
			status?: string
			reason?: string | null
			parties?: unknown[]
			executedAt?: Date
			scStatus?: string
			scUploadStatus?: string | null
			scExternalRef?: string | null
			description?: string
			bookNo?: string
			pageNo?: string
		} = {}
	) {
		const id = over.id ?? "act-1"
		const executedAt = over.executedAt ?? SCHEDULED_AT
		await client.query(
			`INSERT INTO registry_acts (
				id, enp_user_id, appointment_id, act_number, act_type, title, parties, executed_at,
				storage_expires_at, description, completion_status, incomplete_reason,
				fee_php, book_no, page_no, entry_number, sc_status, sc_upload_status, sc_external_ref, created_at)
			 VALUES ($1, 'enp-1', $2, $1, 'acknowledgment', 'Document awaiting notarization', $3::jsonb, $4,
			         $5, $6, $7, $8, NULL, $9, $10, $1, $11, $12, $13, $4)`,
			[
				id,
				over.appointment ?? "appt-1",
				JSON.stringify(over.parties ?? []),
				executedAt,
				new Date(executedAt.getTime() + 90 * 86_400_000),
				over.description ?? `qlegal-file:${over.file ?? "file-1"}`,
				over.status ?? "incomplete",
				over.reason === undefined
					? over.status && over.status !== "incomplete"
						? null
						: "Awaiting notarization session"
					: over.reason,
				over.bookNo ?? "11",
				over.pageNo ?? "1",
				over.scStatus ?? "draft",
				over.scUploadStatus ?? null,
				over.scExternalRef ?? null,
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

	async function seal(options: { signedAt?: Date; project?: string } = {}) {
		const [project] = await database.db
			.select()
			.from(schema.quicksignProjects)
			.where(eq(schema.quicksignProjects.id, options.project ?? "project-1"))
		const service = new SealService({} as never, {} as never, null) as unknown as {
			linkPackage(
				ctx: unknown,
				projects: unknown[],
				fileObjectId: string,
				sha: string
			): Promise<void>
		}
		await database.db.transaction(async tx => {
			await service.linkPackage(
				{ tx, signedAt: options.signedAt ?? SEALED_AT, actorUserId: "enp-1" },
				[project],
				"sealed-1",
				SHA
			)
		})
	}

	function service(extra: Record<string, unknown> = {}) {
		const log = new Logger("test")
		for (const level of ["warn", "log", "debug"] as const) {
			jest.spyOn(log, level).mockImplementation(() => undefined)
		}
		return Object.assign(Object.create(RegistryService.prototype), { log }, extra) as InstanceType<
			typeof RegistryService
		>
	}

	/** A real FilesService reading a local-disk store, so no HTTP and no S3. */
	function localFiles() {
		const files = Object.create(FilesServiceClass.prototype) as Record<string, unknown>
		files.storage = new DiskAdapter(storageRoot)
		return files as unknown as InstanceType<typeof FilesServiceClass>
	}

	async function storeSealedPackage(fileId: string, bytes: Buffer) {
		const source = join(storageRoot, `${fileId}.src`)
		writeFileSync(source, bytes)
		await new DiskAdapter(storageRoot).putObjectFromFile({
			bucket: "qlegal-documents",
			key: `sub-1/${fileId}.pdf`,
			subOrgId: "sub-1",
			filePath: source,
			contentType: "application/pdf",
		})
		await client.query(
			`UPDATE file_objects SET bucket = 'qlegal-documents', s3_key = $2 WHERE id = $1`,
			[fileId, `sub-1/${fileId}.pdf`]
		)
	}

	// ---------------------------------------------------------------- AC1: court upload bytes

	describe("AC1 the court upload loads the sealed QSIGN bytes from local storage", () => {
		const loadPdf = (svc: InstanceType<typeof RegistryService>, row: unknown) =>
			(
				svc as unknown as {
					loadPdfBytesForRegistryAct(
						enp: string,
						row: unknown
					): Promise<{ bytes: Buffer; fileName: string } | null>
				}
			).loadPdfBytesForRegistryAct("enp-1", row)

		it("reads the sealed package bytes, not the relative URL, and names the file after the act", async () => {
			const bytes = await realPdf("sealed package")
			await storeSealedPackage("sealed-1", bytes)
			await seedProject()
			await seedAct()
			await seal()
			const row = await actRow()
			expect(row.documentUrl).toBe("/api/v1/quicksign/project-1/notarized-pdf")

			const fetchSpy = jest.spyOn(globalThis, "fetch")
			const loaded = await loadPdf(service({ files: localFiles() }), row)

			expect(loaded).not.toBeNull()
			expect(loaded!.bytes.equals(bytes)).toBe(true)
			expect(loaded!.fileName).toMatch(/\.pdf$/i)
			expect(fetchSpy).not.toHaveBeenCalled()
		})

		it("uploads to the court with the bytes and records uploaded, synced and the NRN", async () => {
			const bytes = await realPdf("sealed package")
			await storeSealedPackage("sealed-1", bytes)
			await seedProject()
			await seedAct()
			await seal()
			const submitAct = jest.fn(async (input: { pdf: { bytes: Buffer } | null }) => ({
				ok: true,
				stub: false,
				nrn: "NRN-1",
				externalReference: "NRID-1|NRN-1",
				upload: input.pdf
					? { status: "uploaded" as const, fileKeys: ["key-1"] }
					: { status: "missing_pdf" as const },
			}))
			const svc = service({
				files: localFiles(),
				scRegistry: { submitAct },
				scheduleEnbBackup: () => undefined,
			})

			const result = await (
				svc as unknown as {
					syncActToSupremeCourtInner(
						enp: string,
						creds: unknown,
						id: string
					): Promise<{
						success: boolean
						error: string | null
					}>
				}
			).syncActToSupremeCourtInner("enp-1", { rollNumber: "RN-1", npn: "NPN-1" }, "act-1")

			expect(result).toEqual({ actId: "act-1", success: true, error: null })
			expect(submitAct.mock.calls[0]![0].pdf!.bytes.equals(bytes)).toBe(true)
			const act = await actRow()
			expect(act.scUploadStatus).toBe("uploaded")
			expect(act.scStatus).toBe("synced")
			expect(act.scExternalRef).toBe("NRID-1|NRN-1")
		})

		it("an unreadable or non-PDF sealed package still yields no bytes (missing_pdf), never a throw", async () => {
			await storeSealedPackage("sealed-1", Buffer.from("not a pdf at all"))
			await seedProject()
			await seedAct()
			await seal()
			expect(await loadPdf(service({ files: localFiles() }), await actRow())).toBeNull()

			await client.query(
				`UPDATE file_objects SET s3_key = 'sub-1/missing.pdf' WHERE id = 'sealed-1'`
			)
			expect(await loadPdf(service({ files: localFiles() }), await actRow())).toBeNull()
		})

		it("an unsealed QSIGN project has nothing to upload", async () => {
			await seedProject({ status: "pending_signatures" })
			await seedAct()
			const read = jest.fn()
			expect(
				await loadPdf(service({ files: { readStoredFileBuffer: read } }), await actRow())
			).toBeNull()
			expect(read).not.toHaveBeenCalled()
		})

		it("DocOnChain is unchanged: it never reads file storage and still resolves a fresh DocOnChain link", async () => {
			await seedProject({
				provider: "doconchain",
				status: "completed",
				sealed: "sealed-1",
				uuid: "uuid-1",
			})
			await seedAct({ description: "qlegal-dc:uuid-1|qlegal-file:file-1|qlegal-mode:live" })
			const read = jest.fn()
			const fetchNotarizedPdfUrl = jest.fn(async () => null)
			const svc = service({
				files: { readStoredFileBuffer: read },
				dc: { getAccessToken: async () => "token", fetchNotarizedPdfUrl },
			})
			expect(await loadPdf(svc, await actRow())).toBeNull()
			expect(read).not.toHaveBeenCalled()
			expect(fetchNotarizedPdfUrl).toHaveBeenCalledTimes(1)
		})

		it("prefers the sealed twin when duplicate empty-provider projects share a document", async () => {
			const bytes = await realPdf("sealed twin")
			await storeSealedPackage("sealed-1", bytes)
			// Insert the empty completed twin first so a naive limit(1) would pick it.
			await seedProject({
				id: "empty-twin",
				status: "completed",
				sealed: null,
				provider: "",
			})
			await seedProject({
				id: "sealed-twin",
				status: "completed",
				sealed: "sealed-1",
				provider: "",
			})
			await seedAct({ status: "completed" })

			const loaded = await loadPdf(service({ files: localFiles() }), await actRow())
			expect(loaded).not.toBeNull()
			expect(loaded!.bytes.equals(bytes)).toBe(true)
		})

		it("upload-only retry restores synced after a live NRN when the sealed PDF becomes available", async () => {
			const bytes = await realPdf("retry upload")
			await storeSealedPackage("sealed-1", bytes)
			await seedProject({ status: "completed", sealed: "sealed-1", provider: "" })
			await seedAct({
				status: "completed",
				scStatus: "sync_failed",
				scUploadStatus: "missing_pdf",
				scExternalRef: "NRID-1|NRN-1",
			})
			const uploadActDocument = jest.fn(async () => ({
				status: "uploaded" as const,
				fileKeys: ["key-retry"],
			}))
			const svc = service({
				files: localFiles(),
				scRegistry: { uploadActDocument },
				scheduleEnbBackup: () => undefined,
			})

			const result = await (
				svc as unknown as {
					syncActToSupremeCourtInner(
						enp: string,
						creds: unknown,
						id: string
					): Promise<{ success: boolean; error: string | null }>
				}
			).syncActToSupremeCourtInner("enp-1", { rollNumber: "RN-1", npn: "NPN-1" }, "act-1")

			expect(result).toEqual({ actId: "act-1", success: true, error: null })
			expect(uploadActDocument).toHaveBeenCalledTimes(1)
			expect(uploadActDocument.mock.calls[0]![0].pdf!.bytes.equals(bytes)).toBe(true)
			const act = await actRow()
			expect(act.scUploadStatus).toBe("uploaded")
			expect(act.scStatus).toBe("synced")
			expect(act.scRejectionReason).toBeNull()
		})
	})

	// ---------------------------------------------------------------- AC2: monthly gate

	describe("AC2 the monthly book refuses acts whose document upload failed or is missing", () => {
		async function submit(svc = service()) {
			const acts = await svc.findAllForEnp("enp-1", { runMaintenance: false })
			return (
				svc as unknown as {
					submitMonthlyBookToSupremeCourt(
						enp: string,
						book: string,
						acts: RegistryAct[],
						meta: { bookLabel: string; pendingSyncCount: number }
					): Promise<unknown>
				}
			).submitMonthlyBookToSupremeCourt("enp-1", "2026-11", acts, {
				bookLabel: "November 2026",
				pendingSyncCount: 0,
			})
		}

		it.each(["failed", "missing_pdf"])(
			"refuses a completed synced act with upload %s",
			async status => {
				await seedProject({ status: "completed", sealed: "sealed-1" })
				await seedAct({
					status: "completed",
					scStatus: "synced",
					scUploadStatus: status,
					scExternalRef: "NRID-1|NRN-1",
				})
				await expect(submit()).rejects.toThrow(BadRequestException)
				await expect(submit()).rejects.toThrow(/no uploaded notarized document/)
				await expect(submit()).rejects.toThrow(/Retry the document upload/)
			}
		)

		it("names the entry in the refusal", async () => {
			await seedAct({
				status: "completed",
				scStatus: "synced",
				scUploadStatus: "missing_pdf",
				scExternalRef: "NRID-1|NRN-1",
			})
			await expect(submit()).rejects.toThrow(/act-1/)
		})

		it("does not block on an uploaded, an unknown, a void or an incomplete act", async () => {
			await seedAct({
				id: "ok-uploaded",
				status: "completed",
				scStatus: "synced",
				scUploadStatus: "uploaded",
				pageNo: "1",
			})
			await seedAct({
				id: "ok-null",
				status: "completed",
				scStatus: "synced",
				scUploadStatus: null,
				pageNo: "2",
				description: "qlegal-file:file-2",
			})
			await seedAct({
				id: "void-failed",
				status: "void",
				scStatus: "synced",
				scUploadStatus: "failed",
				pageNo: "3",
				description: "qlegal-file:file-3",
			})
			await seedAct({
				id: "inc-missing",
				status: "incomplete",
				scStatus: "synced",
				scUploadStatus: "missing_pdf",
				pageNo: "4",
				description: "qlegal-file:file-9",
			})
			// The gate passes, so the next refusal is the unconfigured court API, not the upload gate.
			await expect(submit()).rejects.toThrow(/not configured/)
		})

		it("a DocOnChain act with a failed upload is held back too; one with an uploaded document is not", async () => {
			await seedAct({ status: "completed", scStatus: "synced", scUploadStatus: "uploaded" })
			await expect(submit()).rejects.toThrow(/not configured/)
			await client.query(`UPDATE registry_acts SET sc_upload_status = 'failed' WHERE id = 'act-1'`)
			await expect(submit()).rejects.toThrow(/no uploaded notarized document/)
			expect(gate.MONTHLY_BOOK_BLOCKING_UPLOAD_STATUSES).toEqual(["failed", "missing_pdf"])
		})
	})

	// ---------------------------------------------------------------- AC3: executedAt

	describe("AC3 the seal sets executedAt to the ceremony's sealedAt", () => {
		it("moves the reserved date to sealedAt and the free-storage window with it", async () => {
			await seedProject()
			await seedAct()
			await seal()
			const act = await actRow()
			expect(act.executedAt.getTime()).toBe(SEALED_AT.getTime())
			expect(act.storageExpiresAt.getTime()).toBe(SEALED_AT.getTime() + 90 * 86_400_000)
			expect(act.updatedAt.getTime()).toBe(SEALED_AT.getTime())
			// Book, page and entry number were allocated at reservation and do not move.
			expect([act.bookNo, act.pageNo, act.entryNumber]).toEqual(["11", "1", "act-1"])
		})

		it("keeps a date the notary set", async () => {
			const notarySet = new Date("2026-11-10T05:00:00.000Z")
			await seedProject()
			await seedAct({ executedAt: notarySet })
			await seal()
			expect((await actRow()).executedAt.getTime()).toBe(notarySet.getTime())
		})

		it("is idempotent: a re-seal at a later time keeps the first sealedAt", async () => {
			await seedProject()
			await seedAct()
			await seal()
			const first = await actRow()
			await seal({ signedAt: LATER })
			expect(await actRow()).toEqual(first)
		})

		it("stays in the reserved month when the seal falls in the next Manila month", async () => {
			await client.query(
				`UPDATE appointments SET scheduled_at = '2026-10-31T10:00:00Z' WHERE id = 'appt-1'`
			)
			const october = new Date("2026-10-31T10:00:00.000Z")
			await seedProject()
			await seedAct({ executedAt: october, bookNo: "10" })
			await seal({ signedAt: new Date("2026-10-31T17:00:00.000Z") }) // 1 Nov 01:00 in Manila
			expect((await actRow()).executedAt.getTime()).toBe(october.getTime())
		})

		it("the repair uses the project's sealedAt, not the time it runs", async () => {
			await seedProject({ status: "completed", sealed: "sealed-1" })
			await seedAct()
			await (
				service() as unknown as { repairSealedQsignIncompleteActs(enp: string): Promise<void> }
			).repairSealedQsignIncompleteActs("enp-1")
			const act = await actRow()
			expect(act.completionStatus).toBe("completed")
			expect(act.executedAt.getTime()).toBe(SEALED_AT.getTime())
		})
	})

	// ---------------------------------------------------------------- AC4: address and ID type

	describe("AC4 addresses and ID types come from the QSIGN signers' evidence", () => {
		it("fills a principal's home address from their profile at seal, never the notary's", async () => {
			await seedProject()
			await seedAct()
			await seal()
			const act = await actRow()
			const principal = act.parties.find(p => p.role === "Principal")!
			expect(principal.address).toEqual(ADDRESS)
			expect(act.parties.find(p => p.role === "Notary")!.address ?? null).toBeNull()
		})

		it("fills a missing address on a party already on the act, and keeps one a notary entered", async () => {
			await seedProject()
			const entered = {
				homeStreet: "Typed by notary",
				barangay: "Typed",
				cityProvince: "Typed City",
			}
			await seedAct({
				parties: [
					{
						name: "Ada Lovelace",
						role: "Principal",
						userId: "principal-1",
						email: "ada@example.com",
					},
				],
			})
			await seedAct({
				id: "act-typed",
				file: "file-1",
				description: "qlegal-file:file-1|typed",
				parties: [{ name: "Ada Lovelace", role: "Principal", address: entered }],
			})
			await seal()
			expect((await actRow("act-1")).parties[0]!.address).toEqual(ADDRESS)
			expect((await actRow("act-typed")).parties[0]!.address).toEqual(entered)
		})

		it("is idempotent for addresses", async () => {
			await seedProject()
			await seedAct()
			await seal()
			const first = await actRow()
			await seal({ signedAt: LATER })
			expect((await actRow()).parties).toEqual(first.parties)
		})

		it("leaves the address empty when no profile has one", async () => {
			await seedProject({
				signerEmail: "grace@example.com",
				signerFirst: "Grace",
				signerLast: "Hopper",
			})
			await seedAct()
			await seal()
			const principal = (await actRow()).parties.find(p => p.role === "Principal")!
			expect(principal.address ?? null).toBeNull()
		})

		async function evidenceFor(actId: string) {
			const list = await service().findAllForEnp("enp-1", { runMaintenance: false })
			return list.find(a => a.id === actId)!.partyIdentityEvidence
		}

		it("reads the ID type for QSIGN signers from their HyperVerge verification", async () => {
			await client.query(
				`INSERT INTO hyperverge_transactions (id, user_id, hv_transaction_id, status, raw_response_json, ocr_json)
				 VALUES ('txn-1', 'principal-1', 'hv-1', 'success', '{"documentType":"umid"}', '{"idNumber":"CRN-2026-00012345"}')`
			)
			await seedProject({ status: "completed", sealed: "sealed-1" })
			await seedAct({ status: "completed", reason: null })
			expect(await evidenceFor("act-1")).toEqual([
				{
					name: "Ada Lovelace",
					role: "principal",
					governmentIdType: "Unified Multi-purpose ID (UMID)",
					governmentIdNumber: "CRN-2026-00012345",
				},
			])
		})

		it("QUA-621 has no ID number when the verification stored none", async () => {
			await client.query(
				`INSERT INTO hyperverge_transactions (id, user_id, hv_transaction_id, status, raw_response_json)
				 VALUES ('txn-1', 'principal-1', 'hv-1', 'success', '{"documentType":"umid"}')`
			)
			await seedProject({ status: "completed", sealed: "sealed-1" })
			await seedAct({ status: "completed", reason: null })
			expect((await evidenceFor("act-1"))[0]).toMatchObject({
				governmentIdType: "Unified Multi-purpose ID (UMID)",
				governmentIdNumber: null,
			})
		})

		it("QUA-622 returns the appointment's location on the act, or null when it is empty", async () => {
			await seedProject({ status: "completed", sealed: "sealed-1" })
			await seedAct({ status: "completed", reason: null })
			const read = async () =>
				(await service().findAllForEnp("enp-1", { runMaintenance: false })).find(
					a => a.id === "act-1"
				)!.appointmentLocation
			expect(await read()).toBeNull()
			await client.query(`UPDATE appointments SET location = '  Makati City  '`)
			expect(await read()).toBe("Makati City")
			await client.query(`UPDATE appointments SET location = '   '`)
			expect(await read()).toBeNull()
		})

		it("falls back to the ID type on the signer's profile when there is no verification", async () => {
			await seedProject({
				status: "completed",
				sealed: "sealed-1",
				signerEmail: "grace@example.com",
				signerFirst: "Grace",
				signerLast: "Hopper",
			})
			await seedAct({ status: "completed", reason: null })
			const [evidence] = await evidenceFor("act-1")
			expect(evidence!.name).toBe("Grace Hopper")
			expect(evidence!.governmentIdType).toMatch(/passport/i)
		})

		it("shows no ID type, as before, when neither source has one", async () => {
			await seedProject({ status: "completed", sealed: "sealed-1" })
			await seedAct({ status: "completed", reason: null })
			expect((await evidenceFor("act-1"))[0]!.governmentIdType).toBe("—")
		})

		it("DocOnChain is unchanged: signers come from the meeting rows and the profile type is not used", async () => {
			await seedProject({
				provider: "doconchain",
				status: "completed",
				uuid: "uuid-1",
				signerEmail: "grace@example.com",
			})
			await seedAct({ status: "completed", reason: null })
			await client.query(
				`INSERT INTO meeting_signature_requests (id, appointment_id, document_file_object_id, signer_user_id, signer_role, status)
				 VALUES ('msr-1', 'appt-1', 'file-1', 'principal-2', 'principal', 'signed')`
			)
			const [evidence] = await evidenceFor("act-1")
			expect(evidence).toEqual({
				name: "Grace Hopper",
				role: "principal",
				governmentIdType: "—",
				governmentIdNumber: null,
			})
		})
	})

	// ---------------------------------------------------------------- AC5/AC6: book render

	async function renderBook(acts: RegistryAct[], name: string) {
		const bytes = await buildBook.buildEnbBookPdf(acts, {
			enpName: "Atty. Elena Cruz",
			rollNumber: "RN-12345",
			notaryPublicNumber: "NPN-2026-001",
			commissionValidUntil: new Date("2027-12-31T00:00:00Z"),
			notaryFacilityNumber: "NFN-1",
			bookNumber: 11,
			year: 2026,
			month: 11,
		})
		const pdfPath = join(OUT_DIR, `${name}.pdf`)
		writeFileSync(pdfPath, bytes)
		spawnSync("pdftoppm", ["-png", "-r", "110", pdfPath, join(OUT_DIR, name)])
		const text = spawnSync("pdftotext", ["-raw", pdfPath, "-"], {
			encoding: "utf8",
		}).stdout.replace(/\s+/g, " ")
		return { bytes, text }
	}

	function syncService() {
		return service({
			dc: {
				getAccessToken: async () => "test-token",
				getProjectDetails: async () => ({ projectStatus: "COMPLETED", signers: [] }),
				fetchVaultDocumentCode: async () => null,
			},
			docusign: { isConfigured: () => false },
			scheduleEnbBackup: () => undefined,
			tryPersistNotarizedPdfUrl: async () => undefined,
			tryScSyncRegistryActAfterInsert: async () => undefined,
			backfillMissingEnbBookPages: async () => undefined,
		})
	}

	describe("AC5/AC6 a sealed QSIGN row in the ENB book matches a DocOnChain row", () => {
		async function seedBothActs() {
			await client.query(
				`INSERT INTO hyperverge_transactions (id, user_id, hv_transaction_id, status, raw_response_json)
				 VALUES ('txn-1', 'principal-1', 'hv-1', 'success', '{"documentType":"umid"}')`
			)
			// QSIGN: reserved at quote payment, then sealed.
			await seedProject()
			await seedAct()
			await seal()
			// DocOnChain: the same person, document type, fee and quote, completed by the meeting sync.
			await seedAppointment("appt-2", "file-2", SCHEDULED_AT)
			await seedProject({
				id: "project-2",
				file: "file-2",
				appointment: "appt-2",
				provider: "doconchain",
				status: "completed",
				uuid: "uuid-2",
			})
			await client.query(
				`INSERT INTO meeting_signature_requests (id, appointment_id, document_file_object_id, signer_user_id, signer_role, status, signed_at)
				 VALUES ('msr-2', 'appt-2', 'file-2', 'principal-1', 'principal', 'signed', $1)`,
				[SEALED_AT]
			)
			await client.query(`UPDATE quicksign_projects SET completed_at = $1 WHERE id = 'project-2'`, [
				SEALED_AT,
			])
			await syncService().syncActsFromEndedMeeting({
				appointmentId: "appt-2",
				enpUserId: "enp-1",
				meetingEndedAt: SEALED_AT,
			})
			const list = await service().findAllForEnp("enp-1", { runMaintenance: false })
			const qsign = list.find(a => a.id === "act-1")!
			const doconchain = list.find(a => a.documentFileObjectId === "file-2")!
			expect(doconchain).toBeDefined()
			return { qsign, doconchain }
		}

		const comparable = (a: RegistryAct) => ({
			completionStatus: a.completionStatus,
			incompleteReason: a.incompleteReason,
			incompleteCircumstances: a.incompleteCircumstances,
			actType: a.actType,
			title: a.title,
			executedAt: a.executedAt,
			feePhp: a.feePhp,
			feeRemarks: a.feeRemarks,
			sessionMode: a.sessionMode,
			principals: a.parties
				.filter(p => p.role === "Principal")
				.map(p => ({ name: p.name, role: p.role, address: p.address ?? null })),
			notaryRoles: a.parties.filter(p => p.role === "Notary").length,
			identity: a.partyIdentityEvidence,
			enbSignatures: a.principalEnbSignatures.length,
		})

		it("has the same fields, the same party cell, and the same signature text", async () => {
			const { qsign, doconchain } = await seedBothActs()

			expect(comparable(qsign)).toEqual(comparable(doconchain))
			expect(qsign.executedAt).toBe(SEALED_AT.toISOString())
			expect(qsign.parties.find(p => p.role === "Principal")!.address).toEqual(ADDRESS)
			expect(buildBook.partiesWithEvidence(qsign, false)).toBe(
				buildBook.partiesWithEvidence(doconchain, false)
			)
			expect(buildBook.partiesWithEvidence(qsign, false)).toContain(
				"Ada Lovelace, 12 Rizal St, Poblacion, Makati City (Unified Multi-purpose ID (UMID))"
			)
			expect(buildBook.documentDescription(qsign)).toBe(buildBook.documentDescription(doconchain))

			const both = await renderBook([qsign, doconchain], "enb-book-qsign-vs-doconchain")
			await renderBook([qsign], "enb-book-qsign-sealed")
			await renderBook([doconchain], "enb-book-doconchain")
			// Neither has an ENB acknowledgement signature, so both print the same fallback (AC5).
			expect(qsign.principalEnbSignatures).toEqual([])
			expect(doconchain.principalEnbSignatures).toEqual([])
			const occurrences = both.text.split("digital signature on the notarized").length - 1
			expect(occurrences).toBeGreaterThanOrEqual(2)
			expect(both.text).toContain("Makati City")
			expect(both.text).not.toContain("Address not on file")
			expect(both.text).not.toContain("[pending signature]")
		})

		it("prints the same signed-electronically line for both once an acknowledgement signature exists", async () => {
			const { qsign, doconchain } = await seedBothActs()
			for (const [id, act] of [
				["enbsig-1", qsign.id],
				["enbsig-2", doconchain.id],
			] as const) {
				await client.query(
					`INSERT INTO meeting_enb_signature_requests (id, appointment_id, registry_act_id, signer_user_id, signer_name, entry_number, document_title, signer_role, status, signed_at)
					 VALUES ($1, $2, $3, 'principal-1', 'Ada Lovelace', 'E-1', 'Special Power of Attorney', 'principal', 'signed', $4)`,
					[id, act === qsign.id ? "appt-1" : "appt-2", act, SEALED_AT]
				)
			}
			const list = await service().findAllForEnp("enp-1", { runMaintenance: false })
			const a = list.find(x => x.id === qsign.id)!
			const b = list.find(x => x.id === doconchain.id)!
			expect(a.principalEnbSignatures.map(s => s.signerName)).toEqual(["Ada Lovelace"])
			expect(b.principalEnbSignatures.map(s => s.signerName)).toEqual(["Ada Lovelace"])
			const { text } = await renderBook([a, b], "enb-book-with-ack-signatures")
			expect(text.split("Signed electronically by Ada Lovelace").length - 1).toBe(2)
			expect(text).not.toContain("digital signature on the notarized")
		})

		it("an incomplete act still prints [pending signature] for both providers", async () => {
			await seedProject()
			await seedAct({ parties: [{ name: "Ada Lovelace", role: "Principal" }] })
			const list = await service().findAllForEnp("enp-1", { runMaintenance: false })
			const { text } = await renderBook(list, "enb-book-incomplete")
			expect(text).toContain("[pending signature]")
			expect(text).not.toContain(SIGNATURE_FALLBACK)
		})

		// ---------------------------------------------------------------- QUA-622: one location everywhere

		describe("QUA-622 every book surface names the same location", () => {
			const PH = "All parties are within the Philippines"
			const LOBBY = "Within the Philippines (Cebu City, Cebu)"

			async function addLobbyAudit(appointment = "appt-1") {
				await client.query(
					`INSERT INTO audit_events (actor_user_id, event_type, target_table, target_id, payload, occurred_at)
				 VALUES ('principal-1', 'session_location_verify', 'appointments', $1, $2::jsonb, $3)`,
					[
						appointment,
						JSON.stringify({
							appointmentId: appointment,
							allowed: true,
							details: { formattedAddress: "Cebu City, Cebu", countryCode: "PH" },
						}),
						SEALED_AT,
					]
				)
			}

			async function sealedQsignAct() {
				await seedProject()
				await seedAct()
				await seal()
			}

			async function repairedQsignAct() {
				await seedProject({ status: "completed", sealed: "sealed-1" })
				await seedAct()
				await (
					service() as unknown as { repairSealedQsignIncompleteActs(enp: string): Promise<void> }
				).repairSealedQsignIncompleteActs("enp-1")
				expect((await actRow()).completionStatus).toBe("completed")
			}

			/** The act as the registry list, the detail endpoint, and the monthly book each load it. */
			async function loadEverywhere(id = "act-1") {
				const svc = service()
				const list = await svc.findAllForEnp("enp-1", { runMaintenance: false })
				const fromList = list.find(a => a.id === id)!
				const one = await svc.findOneForEnp("enp-1", id)
				return { fromList, one }
			}

			/** The book PDF's location cell, read back as text. */
			async function bookText(acts: RegistryAct[], name: string) {
				const { text } = await renderBook(acts, name)
				return text
			}

			function dumpForWeb(name: string, acts: RegistryAct[]) {
				writeFileSync(join(OUT_DIR, `${name}.acts.json`), JSON.stringify(acts, null, 2))
			}

			it("seals a QSIGN act with appointments.location and no lobby audit: detail data and book PDF agree", async () => {
				await client.query(`UPDATE appointments SET location = '  Makati City '`)
				await sealedQsignAct()
				const { fromList, one } = await loadEverywhere()
				for (const act of [fromList, one]) {
					expect(act.notarizationLocation ?? null).toBeNull()
					expect(act.appointmentLocation).toBe("Makati City")
					expect(notarialBookLocationLabel(act)).toBe("Makati City")
				}
				const text = await bookText([fromList], "qua622-qsign-appointment-location")
				expect(text).toContain(`${PH}; Makati City`)
				expect(buildBook.partiesLocation(fromList)).toBe(`${PH}; Makati City`)
				dumpForWeb("qua622-qsign-appointment-location", [fromList])
			})

			it("a repaired stuck act (QUA-609 repair path) shows the same location", async () => {
				await client.query(`UPDATE appointments SET location = 'Makati City'`)
				await repairedQsignAct()
				const { fromList, one } = await loadEverywhere()
				expect(one.appointmentLocation).toBe("Makati City")
				expect(buildBook.partiesLocation(one)).toBe(buildBook.partiesLocation(fromList))
				const text = await bookText([one], "qua622-repaired-appointment-location")
				expect(text).toContain(`${PH}; Makati City`)
				dumpForWeb("qua622-repaired-appointment-location", [one])
			})

			it("a meeting (DocOnChain) act carries the location too", async () => {
				await client.query(`UPDATE appointments SET location = 'Makati City'`)
				await seedAppointment("appt-2", "file-2", SCHEDULED_AT)
				await client.query(`UPDATE appointments SET location = 'Pasig City' WHERE id = 'appt-2'`)
				await seedProject({
					id: "project-2",
					file: "file-2",
					appointment: "appt-2",
					provider: "doconchain",
					status: "completed",
					uuid: "uuid-2",
				})
				await client.query(
					`INSERT INTO meeting_signature_requests (id, appointment_id, document_file_object_id, signer_user_id, signer_role, status, signed_at)
				 VALUES ('msr-2', 'appt-2', 'file-2', 'principal-1', 'principal', 'signed', $1)`,
					[SEALED_AT]
				)
				await client.query(
					`UPDATE quicksign_projects SET completed_at = $1 WHERE id = 'project-2'`,
					[SEALED_AT]
				)
				await syncService().syncActsFromEndedMeeting({
					appointmentId: "appt-2",
					enpUserId: "enp-1",
					meetingEndedAt: SEALED_AT,
				})
				const list = await service().findAllForEnp("enp-1", { runMaintenance: false })
				const act = list.find(a => a.documentFileObjectId === "file-2")!
				expect(act.appointmentLocation).toBe("Pasig City")
				const one = await service().findOneForEnp("enp-1", act.id)
				expect(one.appointmentLocation).toBe("Pasig City")
				expect(await bookText([act], "qua622-meeting-appointment-location")).toContain(
					`${PH}; Pasig City`
				)
			})

			it("the lobby geolocation beats the appointment location on every loader and in the book", async () => {
				await client.query(`UPDATE appointments SET location = 'Quezon City'`)
				await sealedQsignAct()
				await addLobbyAudit()
				const { fromList, one } = await loadEverywhere()
				for (const act of [fromList, one]) {
					expect(act.notarizationLocation).toBe(LOBBY)
					expect(notarialBookLocationLabel(act)).toBe(LOBBY)
				}
				const text = await bookText([fromList], "qua622-lobby-precedence")
				expect(text).toContain(`${PH}; ${LOBBY}`)
				expect(text).not.toContain("Quezon City")
				dumpForWeb("qua622-lobby-precedence", [fromList])
			})

			it("with no location anywhere every surface falls back to the Philippines statement alone", async () => {
				await client.query(`UPDATE appointments SET location = '   '`)
				await sealedQsignAct()
				const { fromList, one } = await loadEverywhere()
				for (const act of [fromList, one]) {
					expect(act.appointmentLocation ?? null).toBeNull()
					expect(notarialBookLocationLabel(act)).toBe(PH)
				}
				expect(buildBook.partiesLocation(fromList)).toBe(PH)
				expect(await bookText([fromList], "qua622-empty-location")).toContain(PH)
				dumpForWeb("qua622-empty-location", [fromList])
			})
		})
	})
})
