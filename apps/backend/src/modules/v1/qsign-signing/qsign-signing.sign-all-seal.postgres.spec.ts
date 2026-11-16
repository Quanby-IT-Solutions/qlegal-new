/**
 * QUA-620 regression: principal and ENP both sign with "sign all my fields", then the ENP
 * Complete must seal within a timeout and write the registry row. It must not wait on itself.
 *
 * Root cause covered: the seal called reserveEnbEntriesForPaidQuote(appointmentId) on a
 * SEPARATE pool connection while the completion transaction held `SELECT ... FOR UPDATE` on the
 * appointment row. When the appointment had no ENB draft act yet, that call inserted into
 * registry_acts (appointment_id FK needs FOR KEY SHARE on the locked appointment), waited on the
 * completion transaction's xid, and the completion transaction waited on that call. Idle in
 * transaction on quicksign_projects, insert waiting on transactionid.
 *
 * Skips unless QUA620_TEST_DATABASE_URL is a loopback database named qlegal_qua620hang whose
 * schema was pushed from the Drizzle schema (drizzle-kit push --force). Never a shared database.
 */
import { sql } from "drizzle-orm"
import { Client, Pool } from "pg"

import type { SigningScope } from "@repo/contracts"
import { TrustAnchorStore } from "@repo/signing"

import { withPriorAssent } from "./qsign-signing.assent-test-support"
import { setOpenValidEnpKeystoreForTest, type HeldEnpKeystore } from "./qsign-signing.enp"

const url = process.env.QUA620_TEST_DATABASE_URL
const suite = url ? describe : describe.skip
const SCOPE: SigningScope = { kind: "quicksign", quicksignProjectId: "project-1" }
const SHA = "a".repeat(64)
const SEAL_TIMEOUT_MS = 15_000

function assertThrowawayDatabase(value: string) {
	const parsed = new URL(value)
	if (!["127.0.0.1", "localhost", "::1"].includes(parsed.hostname)) {
		throw new Error(`Refusing non-local database host ${parsed.hostname}`)
	}
	if (parsed.pathname !== "/qlegal_qua620hang") {
		throw new Error(`Refusing non-throwaway database ${parsed.pathname}`)
	}
}

type PerFieldApi = {
	signSigningField(
		userId: string,
		input: { scope: SigningScope; fieldId: string; signatureType: "typed"; signatureValue: string }
	): Promise<unknown>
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
}

class FakeFiles {
	stored = 0
	async uploadNotarizedPdfBuffer(args: {
		tx?: { execute: (query: ReturnType<typeof sql>) => Promise<unknown> }
	}): Promise<{ fileObjectId: string }> {
		this.stored += 1
		const id = `sealed-${this.stored}`
		if (!args.tx) throw new Error("sealed file row must be written on the signing transaction")
		await args.tx.execute(
			sql`INSERT INTO file_objects (id, sub_org_id, owner_user_id, bucket, s3_key, mime, size_bytes, sha256, purpose)
			    VALUES (${id}, 'sub-1', 'enp-1', 'local-test', ${id}, 'application/pdf', 10, ${SHA}, 'quicksign_document')`
		)
		return { fileObjectId: id }
	}
	async softDeleteById(): Promise<void> {}
	async readStoredFileBuffer(): Promise<Buffer> {
		return Buffer.from("%PDF-1.4")
	}
}

/**
 * Stands in only for PDF composition and signing. It runs the same real render-adapter lookup
 * (`loadNotarialRenderInput` -> `notarialRenderInputFor` -> `loadRegistryAct`) the production
 * builder runs, on the seal's transaction, and refuses with the production 422 when the act the
 * seal reserved is not visible. QUA-623: a pool read there could not see the uncommitted act.
 */
class RenderLookupBuilder {
	rendered: unknown[] = []
	async compose(input: {
		tx: unknown
		ctx: { scope: SigningScope; signedAt: Date }
		project: { id: string }
	}): Promise<Uint8Array> {
		const { loadNotarialRenderInput } = await import("./qsign-notarize-package")
		const render = await loadNotarialRenderInput(
			input.ctx.scope,
			input.project.id,
			input.ctx.signedAt,
			undefined,
			input.tx as never
		)
		this.rendered.push(render)
		return new Uint8Array(Buffer.from("%PDF-1.4\n%qua620\n%%EOF\n"))
	}
}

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

suite("QUA-620 sign-all by principal and ENP, then ENP Complete seals (Postgres)", () => {
	let client: Client
	let observer: Pool
	let SigningService: new (
		files: unknown,
		stepUp?: unknown,
		nextTurn?: unknown,
		anchors?: TrustAnchorStore,
		handoff?: unknown
	) => SigningApi
	let SealService: new (
		files: FakeFiles,
		anchors: TrustAnchorStore,
		orgSeal: null,
		packages: RenderLookupBuilder
	) => unknown
	let endPool: () => Promise<void> = async () => undefined
	let anchors: TrustAnchorStore

	beforeAll(async () => {
		if (!url) return
		assertThrowawayDatabase(url)
		process.env.DATABASE_URL = url
		process.env.NODE_ENV = "test"
		process.env.CORS_ORIGINS ??= "http://localhost:3001"
		process.env.BETTER_AUTH_SECRET ??= "qua620-sign-all-seal-test-secret"
		process.env.BETTER_AUTH_TRUSTED_ORIGINS ??= "http://localhost:3001"
		const database = await import("@/common/database/database.client")
		endPool = () => database.dbPool.end()
		SigningService = (await import("./qsign-signing.service")).QsignSigningService as never
		SealService = (await import("./qsign-notarize-seal.service")).QsignNotarizeSealService as never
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
		const name = [{ shortName: "CN", value: "QUA-620 test anchor" }]
		certificate.setSubject(name)
		certificate.setIssuer(name)
		certificate.setExtensions([{ name: "basicConstraints", cA: true }])
		certificate.sign(keys.privateKey, forge.md.sha256.create())
		anchors = TrustAnchorStore.fromPem([forge.pki.certificateToPem(certificate)])
		client = new Client({ connectionString: url })
		await client.connect()
		observer = new Pool({ connectionString: url, max: 1 })
	}, 120_000)

	afterAll(async () => {
		setOpenValidEnpKeystoreForTest(null)
		await client?.end()
		await observer?.end()
		await endPool()
	})

	beforeEach(async () => {
		setOpenValidEnpKeystoreForTest(async () => held())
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
			`INSERT INTO file_objects (id, sub_org_id, owner_user_id, bucket, s3_key, mime, size_bytes, sha256, purpose)
			 VALUES ('file-1', 'sub-1', 'enp-1', 'local-test', 'file-1', 'application/pdf', 10, $1, 'quicksign_document')`,
			[SHA]
		)
		await client.query(
			`INSERT INTO appointments (id, client_user_id, enp_user_id, title, scheduled_at, notarization_type, session_mode, status)
			 VALUES ('appt-1', 'principal-1', 'enp-1', 'Special Power of Attorney', '2026-11-14T01:00:00Z',
			         'acknowledgment', 'remote', 'in_session')`
		)
		await client.query(
			`INSERT INTO appointment_documents (appointment_id, file_object_id, display_name, document_type, notarization_type)
			 VALUES ('appt-1', 'file-1', 'Special Power of Attorney', 'Special Power of Attorney', 'acknowledgment')`
		)
		await client.query(
			`INSERT INTO quicksign_projects (
				id, enp_user_id, document_file_object_id, appointment_id, signing_provider, status, title)
			 VALUES ('project-1', 'enp-1', 'file-1', 'appt-1', 'qsign', 'pending_signatures', 'Special Power of Attorney')`
		)
		await client.query(
			`INSERT INTO quicksign_signers (id, project_id, first_name, last_name, email, role, sequence_order) VALUES
				('signer-1', 'project-1', 'Ada', 'Lovelace', 'ada@example.com', 'principal', 1),
				('notary-1', 'project-1', 'Elena', 'Cruz', 'elena@notario.example', 'notary', 2)`
		)
		for (const [id, signer, role] of [
			["f-p1", "signer-1", "principal"],
			["f-p2", "signer-1", "principal"],
			["f-n1", "notary-1", "notary"],
		] as const) {
			await client.query(
				`INSERT INTO signing_document_fields (id, quicksign_project_id, quicksign_signer_id, role, type, page, x, y, width, height, rotation, label)
				 VALUES ($1, 'project-1', $2, $3, 'signature', 1, 72, 140, 160, 40, 0, 'Sign')`,
				[id, signer, role]
			)
		}
	})

	/** The act a paid quote reserves, written by the real reservation so the entry numbers line up. */
	async function seedDraftAct() {
		const { reserveEnbEntriesForPaidQuote } =
			await import("@/modules/v1/registry/lib/reserve-enb-on-quote-paid")
		expect(await reserveEnbEntriesForPaidQuote("appt-1")).toBeGreaterThan(0)
	}

	let builder: RenderLookupBuilder

	function api(): SigningApi {
		const files = new FakeFiles()
		builder = new RenderLookupBuilder()
		const seal = new SealService(files, anchors, null, builder)
		return withPriorAssent(new SigningService(files, undefined, undefined, anchors, seal))
	}

	/** What each connection is doing, for the failure message when the seal hangs. */
	async function lockSnapshot(): Promise<string> {
		const rows = await observer.query(
			`SELECT a.pid, a.state, a.wait_event_type, a.wait_event, left(a.query, 90) AS query
			 FROM pg_stat_activity a
			 WHERE a.datname = current_database() AND a.pid <> pg_backend_pid()
			   AND (a.state <> 'idle' OR a.wait_event IS NOT NULL)`
		)
		return JSON.stringify(rows.rows)
	}

	async function releaseStuckConnections() {
		await observer.query(
			`SELECT pg_terminate_backend(pid) FROM pg_stat_activity
			 WHERE datname = current_database() AND pid <> pg_backend_pid() AND application_name <> 'observer'
			   AND state IN ('idle in transaction', 'active')`
		)
	}

	async function bothSignAll(signing: SigningApi) {
		const input = {
			scope: SCOPE,
			signatureType: "typed" as const,
			signatureValue: "Ada Lovelace",
			assentVersionId: "assent-1",
		}
		const principal = await signing.signAllSigningFields("principal-1", null, input)
		expect(principal.signedFieldIds.sort()).toEqual(["f-p1", "f-p2"])
		await signing.completeSigning("principal-1", null, {
			scope: SCOPE,
			assentVersionId: "assent-1",
		})
		const enp = await signing.signAllSigningFields("enp-1", null, {
			...input,
			signatureValue: "Elena Cruz",
		})
		expect(enp.signedFieldIds).toEqual(["f-n1"])
	}

	/** Same ceremony with per-field signing, to show the hang does not depend on sign-all. */
	async function bothSignPerField(signing: SigningApi & PerFieldApi) {
		const sign = (user: string, fieldId: string, value: string) =>
			signing.signSigningField(user, {
				scope: SCOPE,
				fieldId,
				signatureType: "typed",
				signatureValue: value,
			})
		await sign("principal-1", "f-p1", "Ada Lovelace")
		await sign("principal-1", "f-p2", "Ada Lovelace")
		await signing.completeSigning("principal-1", null, {
			scope: SCOPE,
			assentVersionId: "assent-1",
		})
		await sign("enp-1", "f-n1", "Elena Cruz")
	}

	async function completeWithinTimeout(signing: SigningApi) {
		const completion = signing.completeSigning("enp-1", null, {
			scope: SCOPE,
			assentVersionId: "assent-1",
			p12Base64: "AAAA-p12-bytes",
			passphrase: "enp-passphrase-value",
		})
		let timer: NodeJS.Timeout | undefined
		const timeout = new Promise<"timeout">(resolve => {
			timer = setTimeout(() => resolve("timeout"), SEAL_TIMEOUT_MS)
		})
		const outcome = await Promise.race([completion.then(() => "done" as const), timeout])
		if (timer) clearTimeout(timer)
		if (outcome === "timeout") {
			const snapshot = await lockSnapshot()
			await releaseStuckConnections()
			await completion.catch(() => undefined)
			throw new Error(`ENP Complete hung after sign-all. Connections: ${snapshot}`)
		}
	}

	async function expectSealedWithRegistryRow() {
		const project = await client.query(
			`SELECT status, notarized_file_object_id, sealed_at FROM quicksign_projects WHERE id = 'project-1'`
		)
		expect(project.rows[0]?.status).toBe("completed")
		expect(project.rows[0]?.notarized_file_object_id).toBe("sealed-1")
		expect(project.rows[0]?.sealed_at).toBeInstanceOf(Date)
		const acts = await client.query(
			`SELECT document_url, completion_status FROM registry_acts WHERE appointment_id = 'appt-1'`
		)
		expect(acts.rows).toHaveLength(1)
		expect(acts.rows[0]?.document_url).toBe("/api/v1/quicksign/project-1/notarized-pdf")
		expect(acts.rows[0]?.completion_status).toBe("completed")
		// The real render lookup ran once and printed the entry the seal reserved on its tx.
		expect(builder.rendered).toHaveLength(1)
		const entry = await client.query(
			`SELECT entry_number FROM registry_acts WHERE appointment_id = 'appt-1'`
		)
		expect(JSON.stringify(builder.rendered[0])).toContain(entry.rows[0]?.entry_number)
		const files = await client.query(
			`SELECT count(*)::int AS n FROM file_objects WHERE id = 'sealed-1'`
		)
		expect(files.rows[0]?.n).toBe(1)
	}

	it("seals and writes the registry row when the act was never reserved", async () => {
		const signing = api()
		await bothSignAll(signing)
		await completeWithinTimeout(signing)
		await expectSealedWithRegistryRow()
	}, 60_000)

	it("seals when the act was already reserved at quote payment", async () => {
		await seedDraftAct()
		const signing = api()
		await bothSignAll(signing)
		await completeWithinTimeout(signing)
		await expectSealedWithRegistryRow()
	}, 60_000)

	it("seals with per-field signing too when the act was never reserved", async () => {
		const signing = api() as SigningApi & PerFieldApi
		await bothSignPerField(signing)
		await completeWithinTimeout(signing)
		await expectSealedWithRegistryRow()
	}, 60_000)
})
