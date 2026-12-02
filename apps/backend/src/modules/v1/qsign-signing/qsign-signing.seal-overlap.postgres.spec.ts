/**
 * QUA-633 regression: overlapping ENP Completes at pool max 5 must all seal. The seal used to take
 * a second pool connection while its transaction held the first (the original PDF's `file_objects`
 * read, the storage-label lookups behind the upload, HyperVerge logs), so N concurrent seals at
 * pool N left no connection free: one returned 500 after the 10s connection timeout and the rest
 * took about 12s.
 *
 * Runs the real FilesService (original read, upload, labels) on an in-memory storage adapter, the
 * real seal service, the real render-adapter lookups, and the real builder's I/O steps. Only the
 * PDF composition and signing are replaced.
 *
 * Bound: every seal must return within SEAL_BOUND_MS (5s) while the unfixed code needs 10s or more.
 *
 * Skips unless QUA633_TEST_DATABASE_URL is a loopback database named qlegal_qua633pool whose
 * schema was pushed from the Drizzle schema. Never a shared database.
 */
import { Readable } from "node:stream"
import { Client, Pool } from "pg"

import type { SigningScope } from "@repo/contracts"
import { TrustAnchorStore } from "@repo/signing"

import { withPriorAssent } from "./qsign-signing.assent-test-support"
import { setOpenValidEnpKeystoreForTest, type HeldEnpKeystore } from "./qsign-signing.enp"

const url = process.env.QUA633_TEST_DATABASE_URL
const suite = url ? describe : describe.skip
const POOL_MAX = 5
const OVERLAP = 5
const SEAL_BOUND_MS = 5_000
const HANG_GUARD_MS = 40_000
const SHA = "a".repeat(64)

function assertThrowawayDatabase(value: string) {
	const parsed = new URL(value)
	if (!["127.0.0.1", "localhost", "::1"].includes(parsed.hostname)) {
		throw new Error(`Refusing non-local database host ${parsed.hostname}`)
	}
	if (parsed.pathname !== "/qlegal_qua633pool") {
		throw new Error(`Refusing non-throwaway database ${parsed.pathname}`)
	}
}

type Outcome = { index: number; ok: boolean; ms: number; error?: string }

type SigningApi = {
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

suite("QUA-633 overlapping ENP seals at pool max 5 (Postgres)", () => {
	let client: Client
	let observer: Pool
	let anchors: TrustAnchorStore
	let endPool: () => Promise<void> = async () => undefined
	let Modules: {
		SigningService: new (
			files: unknown,
			stepUp?: unknown,
			nextTurn?: unknown,
			anchors?: TrustAnchorStore,
			handoff?: unknown
		) => SigningApi
		SealService: new (
			files: unknown,
			anchors: TrustAnchorStore,
			orgSeal: null,
			packages: unknown
		) => unknown
		Builder: new (files: unknown, kycLogs?: unknown) => object
		FilesService: new (storage: unknown, compression: unknown, quote: unknown) => unknown
		loadNotarialRenderInput: (...args: unknown[]) => Promise<unknown>
	}

	beforeAll(async () => {
		if (!url) return
		assertThrowawayDatabase(url)
		process.env.DATABASE_URL = url
		process.env.DATABASE_POOL_MAX = String(POOL_MAX)
		process.env.NODE_ENV = "test"
		process.env.CORS_ORIGINS ??= "http://localhost:3001"
		process.env.BETTER_AUTH_SECRET ??= "qua633-seal-overlap-test-secret"
		process.env.BETTER_AUTH_TRUSTED_ORIGINS ??= "http://localhost:3001"
		const database = await import("@/common/database/database.client")
		endPool = () => database.dbPool.end()
		expect(database.dbPool.options.max).toBe(POOL_MAX)
		const seal = await import("./qsign-notarize-seal.service")
		const pkg = await import("./qsign-notarize-package")
		Modules = {
			SigningService: (await import("./qsign-signing.service")).QsignSigningService as never,
			SealService: seal.QsignNotarizeSealService as never,
			Builder: seal.QsignNotarizedPackageBuilder as never,
			FilesService: (await import("@/modules/v1/files/files.service")).FilesService as never,
			loadNotarialRenderInput: pkg.loadNotarialRenderInput as never,
		}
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
		observer = new Pool({ connectionString: url, max: 1, application_name: "observer" })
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
	})

	/** In-memory storage: the original PDF reads back, uploads are accepted. */
	const storage = {
		putObjectFromFile: async () => undefined,
		copyObject: async () => undefined,
		getSignedGetUrl: async () => "https://signed.example/object",
		openReadStream: async () => ({
			stream: Readable.from([Buffer.from("%PDF-1.4\n%original\n%%EOF\n")]),
			contentType: "application/pdf",
			contentLength: 26,
		}),
	}

	/**
	 * Stands in only for PDF composition and signing. Its I/O is the production builder's: the
	 * original is read through the builder's own `readOriginal` and the render input through its
	 * own `loadRenderInput` (real registry, profile and appointment lookups).
	 */
	function makeBuilder(files: unknown, kycLogs?: unknown) {
		class Builder extends (Modules.Builder as unknown as new (
			files: unknown,
			kycLogs?: unknown
		) => {
			readOriginal(tx: unknown, id: string): Promise<Buffer>
			loadRenderInput(input: unknown): Promise<unknown>
		}) {
			async compose(input: { tx: unknown; project: { documentFileObjectId: string } }) {
				const original = await this.readOriginal(input.tx, input.project.documentFileObjectId)
				expect(original.subarray(0, 4).toString("ascii")).toBe("%PDF")
				await this.loadRenderInput(input)
				return new Uint8Array(Buffer.from("%PDF-1.4\n%qua633 sealed\n%%EOF\n"))
			}
		}
		return new Builder(files, kycLogs)
	}

	function makeApi(kycLogs?: unknown): SigningApi {
		const files = new Modules.FilesService(storage, {}, {})
		const seal = new Modules.SealService(files, anchors, null, makeBuilder(files, kycLogs))
		return withPriorAssent(new Modules.SigningService(files, undefined, undefined, anchors, seal))
	}

	/** Deed i: a principal who has signed, an ENP who is ready to complete. Never pre-reserved. */
	async function seedDeeds(count: number, enpOf: (i: number) => string) {
		const enps = [...new Set(Array.from({ length: count }, (_, i) => enpOf(i + 1)))]
		for (const enp of enps) {
			const n = enp.replace("enp-", "")
			await client.query(`INSERT INTO users (id, name, email) VALUES ($1, $2, $3)`, [
				enp,
				`Elena Cruz ${n}`,
				`${enp}@notario.example`,
			])
			await client.query(
				`INSERT INTO sub_orgs (id, owner_id, name, kind) VALUES ($1, $2, $3, 'personal')`,
				[`sub-${n}`, enp, `Cruz Notary ${n}`]
			)
			await client.query(
				`INSERT INTO enp_profiles (user_id, sub_org_id, first_name, last_name, prefix, directory_base_fee_php)
				 VALUES ($1, $2, 'Elena', $3, 'Atty.', 500)`,
				[enp, `sub-${n}`, `Cruz${n}`]
			)
		}
		for (let i = 1; i <= count; i++) {
			const enp = enpOf(i)
			const sub = `sub-${enp.replace("enp-", "")}`
			await client.query(`INSERT INTO users (id, name, email) VALUES ($1, $2, $3)`, [
				`principal-${i}`,
				`Ada Lovelace ${i}`,
				`ada${i}@example.com`,
			])
			await client.query(
				`INSERT INTO file_objects (id, sub_org_id, owner_user_id, bucket, s3_key, mime, size_bytes, sha256, purpose)
				 VALUES ($1, $2, $3, 'qlegal-documents', $1, 'application/pdf', 26, $4, 'quicksign_document')`,
				[`file-${i}`, sub, enp, SHA]
			)
			await client.query(
				`INSERT INTO appointments (id, client_user_id, enp_user_id, title, scheduled_at, notarization_type, session_mode, status)
				 VALUES ($1, $2, $3, 'Deed of Sale', '2026-11-14T01:00:00Z', 'acknowledgment', 'remote', 'in_session')`,
				[`appt-${i}`, `principal-${i}`, enp]
			)
			await client.query(
				`INSERT INTO appointment_documents (appointment_id, file_object_id, display_name, document_type, notarization_type)
				 VALUES ($1, $2, 'Deed of Sale', 'Deed of Sale', 'acknowledgment')`,
				[`appt-${i}`, `file-${i}`]
			)
			await client.query(
				`INSERT INTO quicksign_projects (id, enp_user_id, document_file_object_id, appointment_id, signing_provider, status, title)
				 VALUES ($1, $2, $3, $4, 'qsign', 'pending_signatures', 'Deed of Sale')`,
				[`project-${i}`, enp, `file-${i}`, `appt-${i}`]
			)
			await client.query(
				`INSERT INTO quicksign_signers (id, project_id, first_name, last_name, email, role, sequence_order, signed_at) VALUES
					($1, $3, 'Ada', 'Lovelace', $4, 'principal', 1, '2026-11-14T00:30:00Z'),
					($2, $3, 'Elena', 'Cruz', $5, 'notary', 2, NULL)`,
				[
					`signer-${i}`,
					`notary-${i}`,
					`project-${i}`,
					`ada${i}@example.com`,
					`${enp}@notario.example`,
				]
			)
			for (const [id, signer, role] of [
				[`f-p-${i}`, `signer-${i}`, "principal"],
				[`f-n-${i}`, `notary-${i}`, "notary"],
			] as const) {
				await client.query(
					`INSERT INTO signing_document_fields (id, quicksign_project_id, quicksign_signer_id, role, type, page, x, y, width, height, rotation, label, signature_value, signature_type, signed_at)
					 VALUES ($1, $2, $3, $4, 'signature', 1, 72, 140, 160, 40, 0, 'Sign', 'signed', 'typed', '2026-11-14T00:30:00Z')`,
					[id, `project-${i}`, signer, role]
				)
			}
		}
	}

	async function snapshot(): Promise<string> {
		const rows = await observer.query(
			`SELECT a.pid, a.state, a.wait_event_type, a.wait_event, left(a.query, 80) AS query
			 FROM pg_stat_activity a
			 WHERE a.datname = current_database() AND a.pid <> pg_backend_pid()
			   AND a.application_name <> 'observer' AND (a.state <> 'idle' OR a.wait_event IS NOT NULL)`
		)
		return JSON.stringify(rows.rows)
	}

	async function releaseStuck() {
		await observer.query(
			`SELECT pg_terminate_backend(pid) FROM pg_stat_activity
			 WHERE datname = current_database() AND pid <> pg_backend_pid()
			   AND application_name <> 'observer' AND state IN ('idle in transaction', 'active')`
		)
	}

	async function completeAll(signing: SigningApi, enpOf: (i: number) => string, count: number) {
		const run = Promise.all(
			Array.from({ length: count }, async (_, k): Promise<Outcome> => {
				const index = k + 1
				const started = Date.now()
				try {
					await signing.completeSigning(enpOf(index), null, {
						scope: { kind: "quicksign", quicksignProjectId: `project-${index}` },
						assentVersionId: "assent-1",
						p12Base64: "AAAA-p12-bytes",
						passphrase: "enp-passphrase-value",
					})
					return { index, ok: true, ms: Date.now() - started }
				} catch (error) {
					return {
						index,
						ok: false,
						ms: Date.now() - started,
						error: error instanceof Error ? error.message : String(error),
					}
				}
			})
		)
		let timer: NodeJS.Timeout | undefined
		const guard = new Promise<"hung">(resolve => {
			timer = setTimeout(() => resolve("hung"), HANG_GUARD_MS)
		})
		const result = await Promise.race([run, guard])
		if (timer) clearTimeout(timer)
		if (result === "hung") {
			const state = await snapshot()
			await releaseStuck()
			await run.catch(() => undefined)
			throw new Error(`Overlapping seals hung. Connections: ${state}`)
		}
		return result
	}

	async function expectEachSealedOnce(outcomes: Outcome[], count: number) {
		expect(outcomes).toHaveLength(count)
		for (const outcome of outcomes) {
			expect(outcome).toMatchObject({ ok: true })
			expect(outcome.ms).toBeLessThan(SEAL_BOUND_MS)
		}
		const notarized = new Set<string>()
		for (let i = 1; i <= count; i++) {
			const project = await client.query(
				`SELECT status, notarized_file_object_id, sealed_at FROM quicksign_projects WHERE id = $1`,
				[`project-${i}`]
			)
			expect(project.rows[0]?.status).toBe("completed")
			expect(project.rows[0]?.sealed_at).toBeInstanceOf(Date)
			const fileId = project.rows[0]?.notarized_file_object_id as string
			expect(fileId).toBeTruthy()
			notarized.add(fileId)
			const file = await client.query(`SELECT purpose FROM file_objects WHERE id = $1`, [fileId])
			expect(file.rows[0]?.purpose).toBe("qs_signed")
			const acts = await client.query(
				`SELECT completion_status, document_url FROM registry_acts WHERE appointment_id = $1`,
				[`appt-${i}`]
			)
			expect(acts.rows).toHaveLength(1)
			expect(acts.rows[0]?.completion_status).toBe("completed")
			expect(acts.rows[0]?.document_url).toBe(`/api/v1/quicksign/project-${i}/notarized-pdf`)
		}
		expect(notarized.size).toBe(count)
	}

	it("seals 5 overlapping Completes for the same ENP (different projects) at pool max 5", async () => {
		const enpOf = () => "enp-1"
		await seedDeeds(OVERLAP, enpOf)
		const outcomes = await completeAll(makeApi(), enpOf, OVERLAP)
		console.info(`same-ENP seal timings ms: ${outcomes.map(o => o.ms).join(", ")}`)
		await expectEachSealedOnce(outcomes, OVERLAP)
	}, 90_000)

	it("seals 5 overlapping Completes for 5 different ENPs at pool max 5", async () => {
		const enpOf = (i: number) => `enp-${i}`
		await seedDeeds(OVERLAP, enpOf)
		const outcomes = await completeAll(makeApi(), enpOf, OVERLAP)
		console.info(`different-ENP seal timings ms: ${outcomes.map(o => o.ms).join(", ")}`)
		await expectEachSealedOnce(outcomes, OVERLAP)
	}, 90_000)

	it("fetches HyperVerge logs before the transaction opens and answers the seal from them", async () => {
		const enpOf = () => "enp-1"
		await seedDeeds(1, enpOf)
		await client.query(
			`INSERT INTO client_profiles (user_id, first_name, last_name) VALUES ('principal-1', 'Ada', 'Lovelace')`
		)
		await client.query(
			`INSERT INTO hyperverge_transactions (id, user_id, status, hv_transaction_id) VALUES ('txn-1', 'principal-1', 'success', 'hv-1')`
		)
		const lookups: { id: string; transactionOpen: boolean }[] = []
		const kycLogs = {
			async getKycLogs(id: string) {
				// The real service reads and writes the database. Record whether a signing
				// transaction was open on another connection while it ran.
				const open = await observer.query(
					`SELECT count(*)::int AS n FROM pg_stat_activity
					 WHERE datname = current_database() AND state = 'idle in transaction'
					   AND application_name <> 'observer'`
				)
				lookups.push({ id, transactionOpen: (open.rows[0]?.n as number) > 0 })
				return { id } as never
			},
		}
		const outcomes = await completeAll(makeApi(kycLogs), enpOf, 1)
		await expectEachSealedOnce(outcomes, 1)
		expect(lookups).toEqual([{ id: "hv-1", transactionOpen: false }])
	}, 90_000)
})
