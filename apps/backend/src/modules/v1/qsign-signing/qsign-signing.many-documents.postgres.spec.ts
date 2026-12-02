/**
 * QUA-631: two documents in one appointment seal independently. One heavy, malformed or oversized
 * file never stalls the session lock, never stops the other document sealing, and says which file
 * failed and why.
 *
 * The real seal service and the real package builder run (repair, caps, the preflight before the
 * transaction, the compose timeout, the file name on the error). Only the PDF merge, stamp and
 * signing step is scripted per document, because a throwaway CA is not what is under test here.
 * That step is covered end to end in qsign-notarize-package.many-pages.spec.ts.
 *
 * Skips unless QUA631_TEST_DATABASE_URL is a loopback database named qlegal_qua631 whose schema was
 * pushed from the Drizzle schema (drizzle-kit push --force). Never a shared database.
 */
import { sql } from "drizzle-orm"
import { PDFDocument } from "pdf-lib"
import { Client, Pool } from "pg"

import type { SigningScope } from "@repo/contracts"
import { PdfSanitizeError, TrustAnchorStore } from "@repo/signing"

import { setOpenValidEnpKeystoreForTest, type HeldEnpKeystore } from "./qsign-signing.enp"

const url = process.env.QUA631_TEST_DATABASE_URL
const suite = url ? describe : describe.skip
const SCOPE_A: SigningScope = { kind: "quicksign", quicksignProjectId: "project-a" }
const SCOPE_B: SigningScope = { kind: "quicksign", quicksignProjectId: "project-b" }
const SHA = "a".repeat(64)
const TINY_PNG =
	"data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=="
const ENV_KEYS = [
	"QSIGN_SEAL_TIMEOUT_MS",
	"QSIGN_LOCK_WAIT_MS",
	"QSIGN_PDF_MAX_PAGES",
	"QSIGN_PDF_MAX_BYTES",
] as const

function assertThrowawayDatabase(value: string) {
	const parsed = new URL(value)
	if (!["127.0.0.1", "localhost", "::1"].includes(parsed.hostname)) {
		throw new Error(`Refusing non-local database host ${parsed.hostname}`)
	}
	if (parsed.pathname !== "/qlegal_qua631") {
		throw new Error(`Refusing non-throwaway database ${parsed.pathname}`)
	}
}

type SigningApi = {
	signAllSigningFields(
		userId: string,
		sessionId: string | null,
		input: {
			scope: SigningScope
			signatureType: "typed"
			signatureValue: string
			assentVersionId: string
		}
	): Promise<{ signedFieldIds: string[] }>
	completeSigning(
		userId: string,
		sessionId: string | null,
		input: {
			scope: SigningScope
			assentVersionId?: string
			p12Base64?: string
			passphrase?: string
		}
	): Promise<{ signedAt: string }>
	acceptSigningAssent(
		userId: string,
		input: { scope: SigningScope; assentVersionId: string }
	): Promise<unknown>
}

async function pdfWithPages(count: number): Promise<Buffer> {
	const pdf = await PDFDocument.create()
	for (let i = 0; i < count; i++) pdf.addPage([595.28, 841.89])
	return Buffer.from(await pdf.save())
}

type Behaviour = "seal" | "unusual" | "hang"

function held(): HeldEnpKeystore {
	return {
		signingKey: {
			certificatePem: "",
			chainPem: [],
			algorithm: "RSA-2048",
			sign: () => Promise.resolve(new Uint8Array()),
		},
		certificate: {
			subjectCommonName: "Elena Cruz",
			subjectDistinguishedName: "CN=Elena Cruz",
			issuerCommonName: "test anchor",
			issuerDistinguishedName: "CN=test anchor",
			serialNumber: "01",
			validFrom: new Date("2026-01-01T00:00:00.000Z"),
			validTo: new Date("2028-01-01T00:00:00.000Z"),
			keyAlgorithm: "RSA-2048",
			fingerprintSha256: "AA",
			ocspUrls: [],
			crlUrls: [],
			allowsDigitalSignature: true,
		},
		release: () => undefined,
	} as unknown as HeldEnpKeystore
}

suite("QUA-631 two documents in one appointment (Postgres)", () => {
	let client: Client
	let external: Client
	let observer: Pool
	let SigningService: new (
		files: unknown,
		stepUp?: unknown,
		nextTurn?: unknown,
		anchors?: TrustAnchorStore,
		handoff?: unknown
	) => SigningApi
	let SealService: new (
		files: unknown,
		anchors: TrustAnchorStore,
		orgSeal: null,
		packages: unknown
	) => unknown
	let makeBuilder: (files: unknown, behaviour: Map<string, Behaviour>) => unknown
	let endPool: () => Promise<void> = async () => undefined
	let anchors: TrustAnchorStore
	const stored = new Map<string, Buffer>()
	const sealedBytes = new Map<string, Buffer>()
	let sealedCount = 0

	beforeAll(async () => {
		if (!url) return
		assertThrowawayDatabase(url)
		process.env.DATABASE_URL = url
		process.env.NODE_ENV = "test"
		process.env.CORS_ORIGINS ??= "http://localhost:3001"
		process.env.BETTER_AUTH_SECRET ??= "qua631-many-documents-test-secret"
		process.env.BETTER_AUTH_TRUSTED_ORIGINS ??= "http://localhost:3001"
		const database = await import("@/common/database/database.client")
		endPool = () => database.dbPool.end()
		SigningService = (await import("./qsign-signing.service")).QsignSigningService as never
		const seal = await import("./qsign-notarize-seal.service")
		SealService = seal.QsignNotarizeSealService as never
		const Base = seal.QsignNotarizedPackageBuilder
		class ScriptedBuilder extends Base {
			constructor(
				files: ConstructorParameters<typeof Base>[0],
				private readonly behaviour: Map<string, Behaviour>
			) {
				super(files)
			}
			protected override async readOriginal(_tx: unknown, fileObjectId: string) {
				return stored.get(fileObjectId)!
			}
			protected override async loadRenderInput() {
				return {
					enp: { signatureImage: TINY_PNG },
					affiants: [{}],
					actType: "acknowledgment",
				} as never
			}
			protected override async composePackage(input: { originalPdf: Uint8Array }) {
				const project = [...this.behaviour.keys()].find(id => this.current === id) ?? ""
				const mode = this.behaviour.get(project) ?? "seal"
				if (mode === "unusual") throw new PdfSanitizeError("PDF_UNUSUAL_STRUCTURE")
				if (mode === "hang") return new Promise<never>(() => undefined)
				const pages = (await PDFDocument.load(input.originalPdf)).getPageCount()
				return {
					bytes: new Uint8Array(
						Buffer.from(`%PDF-1.4\n%sealed ${project} pages=${pages}\n%%EOF\n`)
					),
					frameSkips: [],
					verificationCode: `QUA631-${project}`,
					padesLevel: "B-B" as const,
					padesNotes: [],
				}
			}
			current = ""
			override async compose(input: Parameters<InstanceType<typeof Base>["compose"]>[0]) {
				this.current = input.project.id
				return super.compose(input)
			}
		}
		makeBuilder = (files, behaviour) => new ScriptedBuilder(files as never, behaviour)
		const { createRequire } = await import("node:module")
		const { join } = await import("node:path")
		const requireFromSigning = createRequire(
			join(__dirname, "../../../../../../packages/signing/package.json")
		)
		const forge = requireFromSigning("node-forge")
		const keys = forge.pki.rsa.generateKeyPair(2048)
		const certificate = forge.pki.createCertificate()
		certificate.publicKey = keys.publicKey
		certificate.serialNumber = "01"
		certificate.validity.notBefore = new Date("2026-01-01T00:00:00.000Z")
		certificate.validity.notAfter = new Date("2028-01-01T00:00:00.000Z")
		const name = [{ shortName: "CN", value: "QUA-631 test anchor" }]
		certificate.setSubject(name)
		certificate.setIssuer(name)
		certificate.setExtensions([{ name: "basicConstraints", cA: true }])
		certificate.sign(keys.privateKey, forge.md.sha256.create())
		anchors = TrustAnchorStore.fromPem([forge.pki.certificateToPem(certificate)])
		client = new Client({ connectionString: url })
		await client.connect()
		external = new Client({ connectionString: url })
		await external.connect()
		observer = new Pool({ connectionString: url, max: 1 })
	}, 120_000)

	afterAll(async () => {
		setOpenValidEnpKeystoreForTest(null)
		await external?.query("ROLLBACK").catch(() => undefined)
		await client?.end()
		await external?.end()
		await observer?.end()
		await endPool()
	})

	beforeEach(async () => {
		setOpenValidEnpKeystoreForTest(async () => held())
		stored.clear()
		sealedBytes.clear()
		sealedCount = 0
		stored.set("file-a", await pdfWithPages(5))
		stored.set("file-b", await pdfWithPages(3))
		await client.query(`TRUNCATE users CASCADE`)
		await client.query(
			`INSERT INTO users (id, name, email) VALUES
				('enp-1', 'Elena Cruz', 'elena@notario.example'),
				('principal-1', 'Ada Lovelace', 'ada@example.com')`
		)
		await client.query(
			`INSERT INTO sub_orgs (id, owner_id, name, kind) VALUES ('sub-1', 'enp-1', 'Cruz Notary', 'personal')`
		)
		await client.query(
			`INSERT INTO enp_profiles (user_id, sub_org_id, first_name, last_name, prefix, directory_base_fee_php)
			 VALUES ('enp-1', 'sub-1', 'Elena', 'Cruz', 'Atty.', 500)`
		)
		await client.query(
			`INSERT INTO appointments (id, client_user_id, enp_user_id, title, scheduled_at, notarization_type, session_mode, status)
			 VALUES ('appt-1', 'principal-1', 'enp-1', 'Two deeds', '2026-11-14T01:00:00Z',
			         'acknowledgment', 'remote', 'in_session')`
		)
		for (const [file, project, title, signer, notary, p, n] of [
			["file-a", "project-a", "Deed A.pdf", "signer-a", "notary-a", "fa-p", "fa-n"],
			["file-b", "project-b", "Deed B.pdf", "signer-b", "notary-b", "fb-p", "fb-n"],
		] as const) {
			await client.query(
				`INSERT INTO file_objects (id, sub_org_id, owner_user_id, bucket, s3_key, mime, size_bytes, sha256, purpose)
				 VALUES ($1, 'sub-1', 'enp-1', 'local-test', $1, 'application/pdf', 10, $2, 'quicksign_document')`,
				[file, SHA]
			)
			await client.query(
				`INSERT INTO appointment_documents (appointment_id, file_object_id, display_name, document_type, notarization_type)
				 VALUES ('appt-1', $1, $2, 'Deed', 'acknowledgment')`,
				[file, title]
			)
			await client.query(
				`INSERT INTO quicksign_projects (
					id, enp_user_id, document_file_object_id, appointment_id, signing_provider, status, title)
				 VALUES ($1, 'enp-1', $2, 'appt-1', 'qsign', 'pending_signatures', $3)`,
				[project, file, title]
			)
			await client.query(
				`INSERT INTO quicksign_signers (id, project_id, first_name, last_name, email, role, sequence_order) VALUES
					($1, $3, 'Ada', 'Lovelace', 'ada@example.com', 'principal', 1),
					($2, $3, 'Elena', 'Cruz', 'elena@notario.example', 'notary', 2)`,
				[signer, notary, project]
			)
			for (const [id, who, role] of [
				[p, signer, "principal"],
				[n, notary, "notary"],
			] as const) {
				await client.query(
					`INSERT INTO signing_document_fields (id, quicksign_project_id, quicksign_signer_id, role, type, page, x, y, width, height, rotation, label)
					 VALUES ($1, $2, $3, $4, 'signature', 1, 72, 140, 160, 40, 0, 'Sign')`,
					[id, project, who, role]
				)
			}
		}
	})

	afterEach(async () => {
		for (const key of ENV_KEYS) delete process.env[key]
		await external.query("ROLLBACK").catch(() => undefined)
	})

	class RecordingFiles {
		async uploadNotarizedPdfBuffer(args: {
			buffer: Buffer
			tx?: { execute: (query: ReturnType<typeof sql>) => Promise<unknown> }
		}): Promise<{ fileObjectId: string }> {
			sealedCount += 1
			const id = `sealed-${sealedCount}`
			if (!args.tx) throw new Error("sealed file row must be written on the signing transaction")
			await args.tx.execute(
				sql`INSERT INTO file_objects (id, sub_org_id, owner_user_id, bucket, s3_key, mime, size_bytes, sha256, purpose)
				    VALUES (${id}, 'sub-1', 'enp-1', 'local-test', ${id}, 'application/pdf', 10, ${SHA}, 'quicksign_document')`
			)
			sealedBytes.set(id, args.buffer)
			return { fileObjectId: id }
		}
		async softDeleteById(): Promise<void> {}
		async readStoredFileBuffer(fileObjectId: string): Promise<Buffer> {
			return stored.get(fileObjectId)!
		}
	}

	function api(behaviour: Record<string, Behaviour>): SigningApi {
		const files = new RecordingFiles()
		const seal = new SealService(
			files,
			anchors,
			null,
			makeBuilder(files, new Map(Object.entries(behaviour)))
		)
		return new SigningService(files, undefined, undefined, anchors, seal)
	}

	/** Principal signs and completes; the ENP signs. Only the ENP's Complete is left. */
	async function readyForSeal(signing: SigningApi, scope: SigningScope) {
		const input = {
			scope,
			signatureType: "typed" as const,
			signatureValue: "Ada Lovelace",
			assentVersionId: "assent-1",
		}
		await signing.acceptSigningAssent("principal-1", { scope, assentVersionId: "assent-1" })
		await signing.signAllSigningFields("principal-1", null, input)
		await signing.completeSigning("principal-1", null, { scope, assentVersionId: "assent-1" })
		await signing.acceptSigningAssent("enp-1", { scope, assentVersionId: "assent-1" })
		await signing.signAllSigningFields("enp-1", null, { ...input, signatureValue: "Elena Cruz" })
	}

	const enpComplete = (signing: SigningApi, scope: SigningScope) =>
		signing.completeSigning("enp-1", null, {
			scope,
			assentVersionId: "assent-1",
			p12Base64: "AAAA-p12-bytes",
			passphrase: "enp-passphrase-value",
		})

	async function project(id: string) {
		const rows = await client.query(
			`SELECT status, notarized_file_object_id, notarized_pdf_sha256, sealed_at FROM quicksign_projects WHERE id = $1`,
			[id]
		)
		return rows.rows[0] as {
			status: string
			notarized_file_object_id: string | null
			notarized_pdf_sha256: string | null
			sealed_at: Date | null
		}
	}

	async function expectNotSealed(id: string) {
		const row = await project(id)
		expect(row.status).not.toBe("completed")
		expect(row.notarized_file_object_id).toBeNull()
		expect(row.notarized_pdf_sha256).toBeNull()
		expect(row.sealed_at).toBeNull()
	}

	async function expectSealed(id: string) {
		const row = await project(id)
		expect(row.status).toBe("completed")
		expect(row.notarized_file_object_id).toMatch(/^sealed-/)
		expect(row.sealed_at).toBeInstanceOf(Date)
	}

	async function openTransactions(): Promise<number> {
		const rows = await observer.query(
			`SELECT count(*)::int AS n FROM pg_stat_activity
			 WHERE datname = current_database() AND pid <> pg_backend_pid()
			   AND state IN ('idle in transaction', 'idle in transaction (aborted)')
			   AND pid <> $1`,
			[(await external.query("SELECT pg_backend_pid() AS pid")).rows[0].pid]
		)
		return rows.rows[0].n as number
	}

	async function holdAppointmentLock() {
		await external.query("BEGIN")
		await external.query(`SELECT id FROM appointments WHERE id = 'appt-1' FOR UPDATE`)
	}

	async function failureOf(run: () => Promise<unknown>) {
		try {
			await run()
		} catch (error) {
			return error as {
				code: string
				status: number
				message: string
				data: Record<string, unknown>
			}
		}
		throw new Error("expected the call to fail")
	}

	it("AC4 + AC5: one document that cannot be sealed fails by name, and the other still seals", async () => {
		const signing = api({ "project-a": "unusual", "project-b": "seal" })
		await readyForSeal(signing, SCOPE_A)
		await readyForSeal(signing, SCOPE_B)

		const [a, b] = await Promise.allSettled([
			enpComplete(signing, SCOPE_A),
			enpComplete(signing, SCOPE_B),
		])
		expect(a.status).toBe("rejected")
		expect(b.status).toBe("fulfilled")
		const failure = (a as PromiseRejectedResult).reason as {
			code: string
			status: number
			data: Record<string, unknown>
		}
		expect(failure).toMatchObject({ code: "BAD_REQUEST", status: 400 })
		expect(failure.data).toEqual({ code: "PDF_UNUSUAL_STRUCTURE", fileName: "Deed A.pdf" })
		await expectNotSealed("project-a")
		await expectSealed("project-b")
		expect(await openTransactions()).toBe(0)
		// Only B's file was stored; A's rolled back with the failed seal.
		const files = await client.query(
			`SELECT count(*)::int AS n FROM file_objects WHERE id LIKE 'sealed-%'`
		)
		expect(files.rows[0]?.n).toBe(1)
	}, 90_000)

	it("AC4: a failed document can be retried once the file is fixed, and then seals", async () => {
		const behaviour = new Map<string, Behaviour>([["project-a", "unusual"]])
		const files = new RecordingFiles()
		const seal = new SealService(files, anchors, null, makeBuilder(files, behaviour))
		const signing = new SigningService(files, undefined, undefined, anchors, seal)
		await readyForSeal(signing, SCOPE_A)
		await failureOf(() => enpComplete(signing, SCOPE_A))
		await expectNotSealed("project-a")
		behaviour.set("project-a", "seal")
		await enpComplete(signing, SCOPE_A)
		await expectSealed("project-a")
	}, 90_000)

	it("AC3: a file that never finishes is stopped at the cap, releases the lock, and the other document seals", async () => {
		process.env.QSIGN_SEAL_TIMEOUT_MS = "400"
		const signing = api({ "project-a": "hang", "project-b": "seal" })
		await readyForSeal(signing, SCOPE_A)
		await readyForSeal(signing, SCOPE_B)

		const started = Date.now()
		const [a, b] = await Promise.allSettled([
			enpComplete(signing, SCOPE_A),
			enpComplete(signing, SCOPE_B),
		])
		expect(Date.now() - started).toBeLessThan(15_000)
		expect(a.status).toBe("rejected")
		expect(b.status).toBe("fulfilled")
		const failure = (a as PromiseRejectedResult).reason as {
			status: number
			message: string
			data: Record<string, unknown>
		}
		expect(failure.status).toBe(422)
		expect(failure.data).toEqual({ code: "SEAL_TIMEOUT", fileName: "Deed A.pdf" })
		expect(failure.message).toMatch(/try again in a moment/i)
		await expectNotSealed("project-a")
		await expectSealed("project-b")
		expect(await openTransactions()).toBe(0)
	}, 90_000)

	it("AC3: a ceremony that waits too long for another document's lock gets a friendly 'try again', then seals", async () => {
		process.env.QSIGN_LOCK_WAIT_MS = "300"
		const signing = api({ "project-b": "seal" })
		await readyForSeal(signing, SCOPE_B)
		await holdAppointmentLock()

		const started = Date.now()
		const busy = await failureOf(() => enpComplete(signing, SCOPE_B))
		expect(Date.now() - started).toBeLessThan(10_000)
		expect(busy).toMatchObject({ code: "CONFLICT", status: 409 })
		expect(busy.data).toEqual({ code: "SIGNING_BUSY" })
		expect(busy.message).toBe(
			"Someone else is finishing a step on this document. Try again in a moment."
		)
		await expectNotSealed("project-b")

		await external.query("COMMIT")
		await enpComplete(signing, SCOPE_B)
		await expectSealed("project-b")
		expect(await openTransactions()).toBe(0)
	}, 90_000)

	it("AC1 + AC3 + AC5: an over-cap file is refused by name before any lock is taken, even while another document holds the lock", async () => {
		process.env.QSIGN_PDF_MAX_PAGES = "4"
		const signing = api({ "project-a": "seal", "project-b": "seal" })
		await readyForSeal(signing, SCOPE_A)
		await readyForSeal(signing, SCOPE_B)
		await holdAppointmentLock()

		const started = Date.now()
		const refused = await failureOf(() => enpComplete(signing, SCOPE_A))
		// Refused straight away: it never queued for the lock held above.
		expect(Date.now() - started).toBeLessThan(5_000)
		expect(refused).toMatchObject({ code: "BAD_REQUEST", status: 400 })
		expect(refused.data).toEqual({ code: "PDF_TOO_MANY_PAGES", fileName: "Deed A.pdf" })
		expect(refused.message).toMatch(/more than 4 pages/)
		await expectNotSealed("project-a")

		await external.query("COMMIT")
		await enpComplete(signing, SCOPE_B)
		await expectSealed("project-b")
	}, 90_000)

	it("AC7: two files in one appointment never share sealed bytes, file rows or page numbers", async () => {
		const signing = api({ "project-a": "seal", "project-b": "seal" })
		await readyForSeal(signing, SCOPE_A)
		await readyForSeal(signing, SCOPE_B)
		await enpComplete(signing, SCOPE_A)
		await enpComplete(signing, SCOPE_B)

		const a = await project("project-a")
		const b = await project("project-b")
		await expectSealed("project-a")
		await expectSealed("project-b")
		expect(a.notarized_file_object_id).not.toBe(b.notarized_file_object_id)
		expect(a.notarized_pdf_sha256).not.toBe(b.notarized_pdf_sha256)
		const bytesA = sealedBytes.get(a.notarized_file_object_id!)!.toString("latin1")
		const bytesB = sealedBytes.get(b.notarized_file_object_id!)!.toString("latin1")
		expect(bytesA).toContain("project-a pages=5")
		expect(bytesA).not.toContain("project-b")
		expect(bytesB).toContain("project-b pages=3")
		expect(bytesB).not.toContain("project-a")
	}, 90_000)
})
