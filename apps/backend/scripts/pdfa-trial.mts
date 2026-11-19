/**
 * Two-copies trial (QSIGN_SC_PDFA_COPY_ENABLED): seal one PDF with the real compose path and get
 * both copies the seal now produces:
 *   - the user/ENP copy, encrypted with a test open password (as with
 *     QSIGN_ENCRYPT_NOTARIZED_PDF), byte-path identical to the copy before the SC work;
 *   - the Supreme Court copy, built from the same unencrypted stamped bytes: Ghostscript, repair,
 *     PDF/A-2b finalize, then its own ENP signature and platform seal, never encrypted.
 * Both are verified with the repo's PAdES verifier, and the SC copy with veraPDF (flavour 2b).
 * Throwaway CA and keys in a temp directory; nothing is stored, nothing touches a database.
 *
 * Usage (from apps/backend):
 *   node --import tsx scripts/pdfa-trial.mts [input.pdf] [output-dir]
 *
 * Environment (process only; never written to .env):
 *   GHOSTSCRIPT_PATH     Ghostscript binary (default: PATH, then C:\Program Files\gs\gs*\bin)
 *   VERAPDF_PATH         veraPDF launcher (default: C:\Users\<you>\verapdf\verapdf.bat, or verapdf on PATH)
 *   TRIAL_TSA_URL        RFC 3161 timestamp authority, e.g. https://freetsa.org/tsr (optional)
 *   TRIAL_OPEN_PASSWORD  test open password for the user copy (default: a fixed trial value)
 *   TRIAL_SUFFIX         appended to the output file names, e.g. "-tsa" (optional)
 *
 * The backend env file is loaded only because importing the compose module validates the
 * backend configuration; no value is printed and no connection is opened.
 */
import { spawnSync } from "node:child_process"
import { randomBytes } from "node:crypto"
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { createRequire } from "node:module"
import { homedir, tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { deflateSync } from "node:zlib"
import { config } from "dotenv"

const here = fileURLToPath(new URL(".", import.meta.url))
// A local trial, never production: the env file may say production, which demands secrets
// this script does not use. The process value wins over the file (dotenv does not override).
process.env.NODE_ENV = "development"
config({ path: resolve(here, "../.env"), quiet: true })

// Loaded through the same CommonJS path as the backend modules below, so classes such as
// EncryptedSealSource are the instances the compose module checks with instanceof.
const signing = createRequire(resolve(here, "../src/main.ts"))(
	"@repo/signing"
) as typeof import("@repo/signing")
const { qlegalRowsToNotarialRenderInput } =
	await import("../src/common/notarial/qlegal-notarial-render-adapter")
const { composeQsignNotarizedPackageWithReport } =
	await import("../src/modules/v1/qsign-signing/qsign-notarize-package")
const { pdfIsEncrypted } = await import("../src/common/signing/pdf-encryption")

const input = resolve(
	process.argv[2] ||
		resolve(
			here,
			"../../../packages/signing/src/__fixtures__/pdf-structure/moa-like-2page-with-footer.pdf"
		)
)
const outDir = resolve(process.argv[3] || join(tmpdir(), "qsign-sc-pdfa-trial"))
mkdirSync(outDir, { recursive: true })
const suffix = process.env.TRIAL_SUFFIX?.trim() ?? ""
const openPassword = process.env.TRIAL_OPEN_PASSWORD?.trim() || "trial-open-password"

const ENP_NAME = "Elena Cruz Santos"
const CA_PASSPHRASE = randomBytes(12).toString("hex")
const P12_PASSPHRASE = randomBytes(12).toString("hex")

console.log(`input:  ${input}`)
console.log(`output: ${outDir}`)

// 1. Upload: sanitize only (no conversion at upload any more; files.service.ts).
const original = (await signing.sanitizePdfForSigning(new Uint8Array(readFileSync(input)))).bytes
writeFileSync(join(outDir, "1-original.pdf"), readFileSync(input))

// 2. Throwaway CA, ENP certificate and platform seal (as in qsign-notarize-package.spec.ts).
const root = mkdtempSync(join(tmpdir(), "qsign-pdfa-ca-"))
try {
	const keyDir = join(root, "keys")
	const caDir = join(root, "ca")
	const now = new Date()
	const until = new Date(now.getTime() + 365 * 24 * 3600_000)
	signing.initQuanbyCa({
		keyDir,
		outDir: caDir,
		passphrase: CA_PASSPHRASE,
		crlUrl: "http://127.0.0.1/pdfa-trial-crl",
		now,
	})
	const p12Path = signing.issueEnpCertificate({
		caDir,
		keyDir,
		keyPassphrase: CA_PASSPHRASE,
		p12Passphrase: P12_PASSPHRASE,
		outPath: join(root, "enp.p12"),
		name: ENP_NAME,
		rollNumber: "88421",
		email: "elena@notario.example",
		validUntil: until,
		now,
	}).outPath
	const parsed = signing.parseP12(readFileSync(p12Path), P12_PASSPHRASE)
	const certificate = parsed.summary
	signing.releaseKeystore(parsed)
	const signingKey = await signing.keystoreSigningKey(
		new signing.SessionKeystoreSource(readFileSync(p12Path), P12_PASSPHRASE)
	)
	const anchors = signing.TrustAnchorStore.fromPem([
		readFileSync(join(caDir, "root.pem"), "utf8"),
		readFileSync(join(caDir, "issuing.pem"), "utf8"),
	])
	const seal = signing.issueSealCertificate({
		caDir,
		keyDir,
		keyPassphrase: CA_PASSPHRASE,
		validUntil: until,
		now,
	})
	const kek = randomBytes(32)
	const orgSeal = new signing.EncryptedSealSource({
		certificatePem: seal.certificatePem,
		chainPem: seal.chainPem,
		encryptedPrivateKey: signing.wrapPkcs8(seal.privateKeyPem, kek),
		kek,
	})
	// The trust anchors, so a reader can check the signatures with their own tools.
	writeFileSync(
		join(outDir, "trial-ca-chain.pem"),
		readFileSync(join(caDir, "root.pem"), "utf8") + readFileSync(join(caDir, "issuing.pem"), "utf8")
	)

	const tsaUrl = process.env.TRIAL_TSA_URL?.trim()
	// A fresh archiver per signing call, as the seal does: the SC copy never shares one.
	const ltv = tsaUrl
		? ({ encrypted, pdfa }: { encrypted: boolean; pdfa?: boolean }) =>
				new signing.PadesArchiver({
					tsa: new signing.HttpTimestampAuthority(tsaUrl, { timeoutMs: 20_000 }),
					policy: "proceed",
					allowArchive: !encrypted,
					pdfa,
				})
		: null

	// 3. Seal with the real compose path: drawn ink with alpha and a typed signature, the user
	// copy encrypted with the test password, and the SC copy as the seal builds it.
	const startedAt = Date.now()
	const composed = await composeQsignNotarizedPackageWithReport({
		originalPdf: original,
		preSanitized: true,
		openPassword,
		scCopy: { deadlineAt: startedAt + 120_000 - 15_000, timeoutMs: 45_000 },
		signatures: [
			{
				id: "ink-1",
				signatureValue: `data:image/png;base64,${inkPng().toString("base64")}`,
				signatureType: "drawn",
				x: 72,
				y: 120,
				width: 180,
				height: 60,
				pageNumber: 1,
				rotation: 0,
			},
			{
				id: "typed-1",
				signatureValue: "Ada Lovelace",
				signatureType: "typed",
				x: 300,
				y: 120,
				width: 180,
				height: 40,
				pageNumber: 1,
				rotation: 0,
			},
		],
		renderInput: qlegalRowsToNotarialRenderInput(rows()),
		signingKey,
		certificate,
		orgSeal,
		ltv,
	})
	console.log(`compose + both copies: ${Date.now() - startedAt} ms`)

	const userPath = join(outDir, `2-user-encrypted${suffix}.pdf`)
	writeFileSync(userPath, composed.bytes)
	console.log(
		`\nuser copy: ${composed.bytes.length} bytes, encrypted=${composed.encrypted === true}, /Encrypt in trailer=${pdfIsEncrypted(composed.bytes)}, PAdES ${composed.padesLevel}`
	)
	for (const note of composed.padesNotes) console.log(`  note: ${note}`)
	report("user copy", composed.bytes, anchors)

	const sc = composed.scCopy
	if (!sc) {
		console.log("\nSC copy: not requested")
		process.exitCode = 3
	} else if (sc.status === "failed") {
		console.log(`\nSC copy: FAILED (${sc.error}); the user copy still sealed`)
		process.exitCode = 3
	} else {
		const scPath = join(outDir, `3-sc-pdfa${suffix}.pdf`)
		writeFileSync(scPath, sc.bytes)
		console.log(
			`\nSC copy: ${sc.bytes.length} bytes, encrypted=${pdfIsEncrypted(sc.bytes)}, PAdES ${sc.padesLevel}`
		)
		for (const note of sc.padesNotes) console.log(`  note: ${note}`)
		report("SC copy", sc.bytes, anchors)
		const verapdf = resolveVeraPdf()
		if (!verapdf) console.log("\nveraPDF not found (set VERAPDF_PATH); skipped.")
		else runVeraPdf(verapdf, scPath)
	}
} finally {
	rmSync(root, { recursive: true, force: true })
}

function report(
	label: string,
	bytes: Uint8Array,
	anchors: InstanceType<typeof signing.TrustAnchorStore>
): void {
	const smasks =
		Buffer.from(bytes)
			.toString("latin1")
			.match(/\/SMask\s/g)?.length ?? 0
	console.log(`  image soft masks (transparent ink): ${smasks}`)
	try {
		const verified = signing.verifyPadesSignatures(bytes, { anchors })
		console.log(`  verifyPadesSignatures (${label}): ${verified.signatures.length} signature(s)`)
		for (const s of verified.signatures) {
			console.log(
				`    #${s.index} ${s.isDocumentTimestamp ? "DocTimeStamp" : (s.certificate?.subjectCommonName ?? "?")}: intact=${s.signatureIntact} trusted=${s.chainTrusted} wholeDocument=${s.coversWholeDocument} laterRevisionValidationOnly=${s.laterRevisionIsValidationDataOnly} timestamp=${s.hasTimestamp} failure=${s.failureReason ?? "none"}`
			)
		}
	} catch (error) {
		console.log(
			`  verifyPadesSignatures (${label}) could not read the file: ${(error as Error).message}`
		)
	}
}

function resolveVeraPdf(): string | null {
	const fromEnv = process.env.VERAPDF_PATH?.trim()
	if (fromEnv) return existsSync(fromEnv) ? fromEnv : null
	const local = join(homedir(), "verapdf", process.platform === "win32" ? "verapdf.bat" : "verapdf")
	if (existsSync(local)) return local
	const probe = spawnSync("verapdf", ["--version"], { shell: true, encoding: "utf8" })
	return probe.status === 0 ? "verapdf" : null
}

function runVeraPdf(verapdf: string, file: string): void {
	const result = spawnSync(
		`"${verapdf}"`,
		["--flavour", "2b", "--format", "mrr", "--maxfailuresdisplayed", "3", `"${file}"`],
		{ shell: true, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }
	)
	const xml = result.stdout ?? ""
	const report = /<validationReport[^>]*isCompliant="(true|false)"[^>]*>/.exec(xml)
	const summary =
		/<details passedRules="(\d+)" failedRules="(\d+)" passedChecks="(\d+)" failedChecks="(\d+)"/.exec(
			xml
		)
	console.log(`\nveraPDF 2b ${file}`)
	if (!report) {
		console.log(`  no report (exit ${result.status}): ${(result.stderr || xml).slice(0, 400)}`)
		return
	}
	console.log(
		`  compliant=${report[1]}${summary ? ` passedRules=${summary[1]} failedRules=${summary[2]} failedChecks=${summary[4]}` : ""}`
	)
	for (const rule of xml.matchAll(
		/<rule [^>]*clause="([^"]+)" testNumber="(\d+)" status="failed" failedChecks="(\d+)"[^>]*>\s*<description>([^<]*)<\/description>/g
	)) {
		console.log(`  FAIL ${rule[1]}-${rule[2]} (${rule[3]} checks): ${rule[4].trim()}`)
	}
}

/** A 240x80 RGBA PNG: a dark stroke on a fully transparent background, like canvas ink. */
function inkPng(): Buffer {
	const width = 240
	const height = 80
	const raw = Buffer.alloc((width * 4 + 1) * height)
	for (let x = 0; x < width; x += 1) {
		const y0 = Math.round(height / 2 + Math.sin(x / 18) * 22)
		for (let dy = -2; dy <= 2; dy += 1) {
			const y = y0 + dy
			if (y < 0 || y >= height) continue
			const at = y * (width * 4 + 1) + 1 + x * 4
			raw[at] = 20
			raw[at + 1] = 30
			raw[at + 2] = 90
			raw[at + 3] = dy === 0 ? 255 : 140
		}
	}
	const chunk = (type: string, data: Buffer) => {
		const length = Buffer.alloc(4)
		length.writeUInt32BE(data.length)
		const body = Buffer.concat([Buffer.from(type, "latin1"), data])
		const crc = Buffer.alloc(4)
		crc.writeUInt32BE(crc32(body))
		return Buffer.concat([length, body, crc])
	}
	const header = Buffer.alloc(13)
	header.writeUInt32BE(width, 0)
	header.writeUInt32BE(height, 4)
	header[8] = 8 // bit depth
	header[9] = 6 // RGBA
	return Buffer.concat([
		Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
		chunk("IHDR", header),
		chunk("IDAT", deflateSync(raw)),
		chunk("IEND", Buffer.alloc(0)),
	])
}

function crc32(bytes: Buffer): number {
	let crc = 0xffffffff
	for (const byte of bytes) {
		crc ^= byte
		for (let bit = 0; bit < 8; bit += 1) crc = crc & 1 ? (crc >>> 1) ^ 0xedb88320 : crc >>> 1
	}
	return (crc ^ 0xffffffff) >>> 0
}

function rows() {
	return {
		kind: "quicksign" as const,
		enp: {
			userId: "enp-1",
			sealDisplayName: ENP_NAME,
			firstName: "Elena Maria",
			middleName: "Bautista",
			lastName: "Santos",
			suffix: null,
			rollNo: "88421",
			npnCommissionNo: "NPN-77",
			commissionValidUntil: new Date("2028-12-31T00:00:00.000Z"),
			ptrNo: "PTR-1",
			ptrDate: new Date("2026-01-15T00:00:00.000Z"),
			ptrLocation: "Cebu City",
			ibpNo: "IBP-1",
			ibpDate: "Jan 15, 2026",
			ibpChapter: "Cebu",
			mcleNo: "MCLE-1",
			mcleDate: new Date("2026-01-15T00:00:00.000Z"),
			mcleStatus: "practicing",
			ulasCompliance: "ULAS-1",
			notaryAddress: "1 Host Street, Cebu",
			homeStreet: null,
			barangay: null,
			cityProvince: "Cebu",
			ledgerSignatureImageData: `data:image/png;base64,${inkPng().toString("base64")}`,
			governmentIdType: null,
			latestHypervergeTxnId: null,
		},
		email: "elena@notario.example",
		act: {
			actNumber: "15",
			actType: "acknowledgment",
			title: "Special Power of Attorney",
			pageNo: "3",
			bookNo: "10",
			entryNumber: "15-003-10-2026",
			executedAt: new Date("2026-10-15T02:00:00.000Z"),
			appointmentId: "appt-1",
		},
		receipt: {
			transactionNo: "BIR-REF-7781",
			paidAt: new Date("2026-10-14T01:30:00.000Z"),
			amountCentavos: 25000,
			atcCode: "DS010",
			edstCount: 1,
			edstEntryNumber: "15-003-10-2026",
			documentType: "Special Power of Attorney",
			notarizationType: "acknowledgment",
		},
		affiants: [
			{
				fullName: "Ada Lovelace",
				competentEvidence: {
					idType: "LTO Driver's License",
					idNumber: "DL-100",
					issuedOn: "2020-01-15",
					issuedPlace: "Cebu City",
				},
			},
		],
		notarizationType: "acknowledgment",
		sessionMode: "in_person",
		ipLocation: "Cebu City, Cebu, Philippines",
		notarizedAt: new Date("2026-10-15T02:00:00.000Z"),
		verifyOrigin: "https://notario.ph",
	} as Parameters<typeof qlegalRowsToNotarialRenderInput>[0]
}
