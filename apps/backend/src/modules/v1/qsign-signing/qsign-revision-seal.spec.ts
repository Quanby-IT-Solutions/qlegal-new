import { randomBytes } from "node:crypto"
import { mkdtempSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { PDFDocument, StandardFonts } from "pdf-lib"

import {
	EncryptedSealSource,
	initQuanbyCa,
	issueSealCertificate,
	SEAL_COMMON_NAME,
	TrustAnchorStore,
	verifyPadesSignatures,
	wrapPkcs8,
} from "@repo/signing"

import { revisionSealReason, sealRevisionPackage } from "./qsign-notarize-package"

/**
 * T-015 D2: a corrected copy is never re-signed by the ENP. With ORG_SEAL_SOURCE it carries only
 * the platform seal; without it, it is stored exactly as composed. Throwaway CA in a temp dir.
 */
jest.mock("@/common/database/database.client", () => ({
	db: {},
	dbPool: { end: async () => undefined },
}))

jest.setTimeout(180_000)

const CA_PASSPHRASE = "throwaway-ca-passphrase"

describe("T-015 sealRevisionPackage", () => {
	let root: string
	let anchors: TrustAnchorStore
	let orgSeal: EncryptedSealSource
	let composed: Uint8Array

	beforeAll(async () => {
		root = mkdtempSync(join(tmpdir(), "t015-seal-"))
		const keyDir = join(root, "keys")
		const caDir = join(root, "ca")
		const now = new Date("2026-10-15T02:00:00.000Z")
		initQuanbyCa({
			keyDir,
			outDir: caDir,
			passphrase: CA_PASSPHRASE,
			crlUrl: "http://127.0.0.1/t015-crl",
			now,
		})
		anchors = TrustAnchorStore.fromPem([
			readFileSync(join(caDir, "root.pem"), "utf8"),
			readFileSync(join(caDir, "issuing.pem"), "utf8"),
		])
		const seal = issueSealCertificate({
			caDir,
			keyDir,
			keyPassphrase: CA_PASSPHRASE,
			validUntil: new Date("2028-10-15T02:00:00.000Z"),
			now,
		})
		const kek = randomBytes(32)
		orgSeal = new EncryptedSealSource({
			certificatePem: seal.certificatePem,
			chainPem: seal.chainPem,
			encryptedPrivateKey: wrapPkcs8(seal.privateKeyPem, kek),
			kek,
		})
		const pdf = await PDFDocument.create()
		const font = await pdf.embedFont(StandardFonts.Helvetica)
		pdf.addPage([595.28, 841.89]).drawText("Corrected copy", { x: 72, y: 720, size: 16, font })
		composed = await pdf.save()
	})

	afterAll(() => rmSync(root, { recursive: true, force: true }))

	it("names the revision and the original code in the seal reason", () => {
		expect(revisionSealReason(2, "QS-7F3KM-9D2BX")).toMatch(/Corrected copy r2 /)
		expect(revisionSealReason(2, "QS-7F3KM-9D2BX")).toContain("QS-7F3KM-9D2BX")
	})

	it("without ORG_SEAL_SOURCE: stored unsigned, exactly as composed", async () => {
		const sealed = await sealRevisionPackage({ bytes: composed, orgSeal: null, reason: "r" })
		expect(sealed.platformSealed).toBe(false)
		expect(sealed.padesLevel).toBeNull()
		expect(Buffer.from(sealed.bytes).equals(Buffer.from(composed))).toBe(true)
		expect(verifyPadesSignatures(sealed.bytes, { anchors }).signatures).toHaveLength(0)
	})

	it("with ORG_SEAL_SOURCE: one platform seal signature, no ENP signature", async () => {
		const sealed = await sealRevisionPackage({
			bytes: composed,
			orgSeal,
			reason: revisionSealReason(1, "QS-7F3KM-9D2BX"),
		})
		expect(sealed.platformSealed).toBe(true)
		expect(sealed.padesLevel).toBe("B-B")
		const verified = verifyPadesSignatures(sealed.bytes, { anchors })
		expect(verified.signatures).toHaveLength(1)
		expect(verified.signatures[0]).toMatchObject({
			signatureIntact: true,
			chainTrusted: true,
			coversWholeDocument: true,
		})
		expect(verified.signatures[0]?.certificate?.subjectCommonName).toBe(SEAL_COMMON_NAME)
	})
})
