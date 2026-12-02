import "@/test-support/signing-spec-env"

import { BadRequestException, UnprocessableEntityException } from "@nestjs/common"
import { Test } from "@nestjs/testing"
import { randomBytes } from "node:crypto"
import { mkdtempSync, readFileSync, rmSync } from "node:fs"

import "@/load-backend-env"

import { createRequire } from "node:module"
import { tmpdir } from "node:os"
import { join } from "node:path"

import {
	CertificateError,
	EncryptedSealSource,
	initQuanbyCa,
	issueEnpCertificate,
	keystoreSigningKey,
	loadConfiguredAnchors,
	parseP12,
	SessionKeystoreSource,
	signPdfPades,
	verifyPadesSignatures,
	wrapPkcs8,
	type TrustAnchorStore,
} from "@repo/signing"

import { withEnpKeystore } from "./enp-keystore"
import { assertSealEnvAllowed, createOrgSealSource } from "./seal.provider"
import * as signingHostConfigModule from "./signing-host.config"
import { notarialAnchorsConfigured, type SigningHostConfig } from "./signing-host.config"
import { SigningModule } from "./signing.module"
import { ORG_SEAL_SOURCE, TRUST_ANCHORS } from "./signing.tokens"
import { createTrustAnchors } from "./trust-anchors.provider"

const signingRequire = createRequire(
	join(__dirname, "../../../../../packages/signing/package.json")
)
const { PDFDocument, StandardFonts } = signingRequire("pdf-lib") as {
	PDFDocument: {
		create: () => Promise<{
			embedFont: (font: unknown) => Promise<unknown>
			addPage: (size: [number, number]) => { drawText: (text: string, options: object) => void }
			save: () => Promise<Uint8Array>
		}>
	}
	StandardFonts: { Helvetica: unknown }
}

const PASSPHRASE = "host-spec-pass"
const CA_PASSPHRASE = "host-spec-ca-pass"

function hostConfig(overrides: Partial<SigningHostConfig> = {}): SigningHostConfig {
	return { nodeEnv: "test", ...overrides }
}

describe("signing host", () => {
	it("reports notarial anchors unset when no bundle or PEM is configured", () => {
		const anchors = createTrustAnchors(hostConfig())
		expect(notarialAnchorsConfigured(anchors)).toBe(false)
		expect(anchors.isConfigured).toBe(false)
	})

	it("refuses SIGNING_SEAL_P12_BASE64 when NODE_ENV is production", async () => {
		const sealP12Base64 = Buffer.from("present-seal").toString("base64")
		const config = hostConfig({ nodeEnv: "production", sealP12Base64 })
		expect(() => assertSealEnvAllowed(config)).toThrow(/SIGNING_SEAL_P12_BASE64/)
		await expect(createOrgSealSource(config)).rejects.toThrow(/SIGNING_SEAL_P12_BASE64/)
		await expect(createOrgSealSource(config)).rejects.not.toThrow(sealP12Base64)
	})

	it("fails boot on a present seal that cannot be opened, without echoing secrets", async () => {
		const sealPassphrase = "do-not-log-this-passphrase"
		const sealP12Base64 = Buffer.from("not-a-keystore").toString("base64")
		await expect(
			createOrgSealSource(hostConfig({ sealP12Base64, sealPassphrase }))
		).rejects.toThrow(/cannot be opened/)
		try {
			await createOrgSealSource(hostConfig({ sealP12Base64, sealPassphrase }))
		} catch (error) {
			const message = error instanceof Error ? error.message : ""
			expect(message).not.toContain(sealPassphrase)
			expect(message).not.toContain(sealP12Base64)
		}
	})

	it("boots with no seal and no anchors", async () => {
		// Isolate from the machine: a developer .env (loaded above) may configure anchors or a
		// seal. Keep the real env wiring but clear exactly what this case says is absent.
		const fromEnv = signingHostConfigModule.signingHostConfigFromEnv()
		const spy = jest
			.spyOn(signingHostConfigModule, "signingHostConfigFromEnv")
			.mockReturnValue({
				...fromEnv,
				trustAnchorsBundle: undefined,
				trustAnchorsPem: undefined,
				sealP12Base64: undefined,
				sealPassphrase: undefined,
				sealKek: undefined,
				sealCertificatePem: undefined,
				sealChainPem: undefined,
				sealEncryptedPrivateKey: undefined,
			})
		try {
			const moduleRef = await Test.createTestingModule({ imports: [SigningModule] }).compile()
			expect(spy).toHaveBeenCalled()
			const anchors = moduleRef.get<TrustAnchorStore>(TRUST_ANCHORS)
			expect(notarialAnchorsConfigured(anchors)).toBe(false)
			expect(moduleRef.get(ORG_SEAL_SOURCE)).toBeNull()
			await moduleRef.close()
		} finally {
			spy.mockRestore()
		}
	})
})

describe("signing host with a throwaway CA", () => {
	jest.setTimeout(120_000)

	const root = mkdtempSync(join(tmpdir(), "qlegal-signing-host-"))
	const now = new Date("2026-06-01T00:00:00.000Z")
	const validUntil = new Date("2031-06-01T00:00:00.000Z")
	let p12 = new Uint8Array()
	let anchors = loadConfiguredAnchors({})

	beforeAll(() => {
		const keyDir = join(root, "keys")
		const caDir = join(root, "ca")
		initQuanbyCa({
			keyDir,
			outDir: caDir,
			passphrase: CA_PASSPHRASE,
			crlUrl: "http://127.0.0.1/crl/host-spec.crl",
			now,
		})
		const issued = issueEnpCertificate({
			caDir,
			keyDir,
			keyPassphrase: CA_PASSPHRASE,
			p12Passphrase: PASSPHRASE,
			outPath: join(root, "enp.p12"),
			name: "Ada Notary",
			rollNumber: "12345",
			email: "ada@example.com",
			validUntil,
			now,
		})
		p12 = new Uint8Array(readFileSync(issued.outPath))
		anchors = loadConfiguredAnchors({
			extraPem: [
				readFileSync(join(caDir, "root.pem"), "utf8"),
				readFileSync(join(caDir, "issuing.pem"), "utf8"),
			].join("\n"),
		})
	})

	afterAll(() => {
		rmSync(root, { recursive: true, force: true })
	})

	it("opens the ENP keystore and signs a one-page PDF the anchors accept", async () => {
		const pdf = await onePagePdf()
		const p12Base64 = Buffer.from(p12).toString("base64")
		const signed = await withEnpKeystore(p12Base64, PASSPHRASE, async keystore => {
			expect(keystore.privateKeyPem).toContain("PRIVATE KEY")
			const signingKey = await keystoreSigningKey(new SessionKeystoreSource(p12, PASSPHRASE))
			return signPdfPades({
				pdf,
				signingKey,
				certificate: keystore.summary,
				reason: "Notarial act",
			})
		})
		const verdict = verifyPadesSignatures(signed.bytes, { anchors })
		expect(verdict.signatures).toHaveLength(1)
		expect(verdict.signatures[0]?.signatureIntact).toBe(true)
		expect(verdict.signatures[0]?.chainTrusted).toBe(true)
	})

	it("releases the keystore when the callback throws and does not log the secret", async () => {
		const p12Base64 = Buffer.from(p12).toString("base64")
		const seen: string[] = []
		let keystoreRef: { privateKeyPem: string } | undefined
		await expect(
			withEnpKeystore(
				p12Base64,
				PASSPHRASE,
				keystore => {
					keystoreRef = keystore
					throw new Error("caller failed")
				},
				{ warn: message => seen.push(message) }
			)
		).rejects.toThrow("caller failed")
		expect(keystoreRef?.privateKeyPem.length).toBe(0)
		expect(seen.join("\n")).not.toContain(PASSPHRASE)
		expect(seen.join("\n")).not.toContain(p12Base64)
	})

	it("maps a wrong passphrase to 400 and an unusable certificate to 422", async () => {
		const p12Base64 = Buffer.from(p12).toString("base64")
		const seen: string[] = []
		const wrong = "not-the-passphrase"
		try {
			await withEnpKeystore(p12Base64, wrong, () => undefined, {
				warn: message => seen.push(message),
			})
			throw new Error("expected a refusal")
		} catch (error) {
			expect(error).toBeInstanceOf(BadRequestException)
			expect((error as BadRequestException).getStatus()).toBe(400)
		}
		expect(seen.join("\n")).not.toContain(wrong)
		expect(seen.join("\n")).not.toContain(p12Base64)

		const unusable = new UnprocessableEntityException()
		const mapped = await Promise.resolve(
			withEnpKeystore(p12Base64, PASSPHRASE, () => {
				throw new CertificateError("EXPIRED", "This certificate has expired.")
			})
		).catch(error => error)
		expect(mapped).toBeInstanceOf(UnprocessableEntityException)
		expect((mapped as UnprocessableEntityException).getStatus()).toBe(422)
		expect(unusable.getStatus()).toBe(422)
	})

	it("uses EncryptedSealSource when the KEK and wrapped key are configured", async () => {
		const opened = parseP12(p12, PASSPHRASE)
		const kek = randomBytes(32)
		const wrapped = wrapPkcs8(opened.privateKeyPem, kek)
		const issuingPem = readFileSync(join(root, "ca", "issuing.pem"), "utf8")
		const rootPem = readFileSync(join(root, "ca", "root.pem"), "utf8")
		const source = await createOrgSealSource(
			hostConfig({
				nodeEnv: "production",
				sealCertificatePem: opened.certificatePem,
				sealChainPem: `${issuingPem.trim()}\n${rootPem.trim()}`,
				sealEncryptedPrivateKey: wrapped,
				sealKek: Buffer.from(kek).toString("base64"),
			})
		)
		expect(source).toBeInstanceOf(EncryptedSealSource)
		if (!(source instanceof EncryptedSealSource)) return
		const loaded = await source.load()
		expect(loaded.chainPem).toHaveLength(2)
		const signed = await signPdfPades({
			pdf: await onePagePdf(),
			signingKey: source.signingKey,
			certificate: loaded.summary,
			reason: "Organization seal",
		})
		const pdfText = Buffer.from(signed.bytes).toString("latin1").toLowerCase()
		for (const pem of loaded.chainPem) {
			expect(pdfText.includes(certificateDer(pem).toString("hex"))).toBe(true)
		}
	})
})

function certificateDer(pem: string): Buffer {
	const forge = signingRequire("node-forge") as {
		pki: {
			certificateFromPem: (value: string) => unknown
			certificateToAsn1: (certificate: unknown) => unknown
		}
		asn1: { toDer: (node: unknown) => { getBytes: () => string } }
	}
	const certificate = forge.pki.certificateFromPem(pem)
	return Buffer.from(
		forge.asn1.toDer(forge.pki.certificateToAsn1(certificate)).getBytes(),
		"binary"
	)
}

async function onePagePdf(): Promise<Uint8Array> {
	const document = await PDFDocument.create()
	const font = await document.embedFont(StandardFonts.Helvetica)
	const page = document.addPage([595.28, 841.89])
	page.drawText("Notarial act", { x: 50, y: 700, size: 12, font })
	return Uint8Array.from(await document.save())
}
