import { existsSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from "node:fs"
import { basename, dirname, isAbsolute, join, relative, resolve } from "node:path"
import forge from "node-forge"

import { certificateDerSha256, signingPackageRoot, type AnchorManifest } from "./anchor-bundle.js"

/** Printed on every Quanby Signing CA certificate. */
export const QUANBY_CA_ORGANIZATION = "Quanby Solutions, Inc."

const RSA_BITS = 3072
const KEY_FILE = { root: "root.key.pem", issuing: "issuing.key.pem" } as const
const CERT_FILE = { root: "root.pem", issuing: "issuing.pem" } as const

export type InitQuanbyCaInput = {
	/** Encrypted PKCS#8 keys. Must resolve outside the repository. */
	keyDir: string
	/** CA certificates and manifest.json. */
	outDir: string
	passphrase: string
	crlUrl: string
	/** Defaults to `new Date()`. */
	now?: Date
}

export type InitQuanbyCaResult = {
	outDir: string
	rootPemPath: string
	issuingPemPath: string
	manifestPath: string
}

export type IssueEnpInput = {
	/** Directory that holds `root.pem` and `issuing.pem`. */
	caDir: string
	/** Directory that holds the encrypted issuing key. Must be outside the repository. */
	keyDir: string
	keyPassphrase: string
	p12Passphrase: string
	/** The `.p12` path. Must resolve outside the repository. */
	outPath: string
	name: string
	rollNumber: string
	email: string
	/** Leaf `notAfter`. Must be after `now`. */
	validUntil: Date
	now?: Date
}

export type IssueEnpResult = {
	subject: string
	serialNumber: string
	outPath: string
}

/**
 * Common name on the organization seal leaf. Not an ENP.
 *
 * The Supreme Court-accredited Electronic Notarization Facility, spelled
 * exactly as the accreditation reads. The seal sits on a notarial instrument,
 * and what a relying party needs to see there is the accredited facility —
 * not the company that operates it, which is what `organizationName` carries.
 * The two are different entities under a licensing agreement.
 *
 * A certificate subject is permanent on every document signed with it, so this
 * string must match the accreditation and not a brand abbreviation.
 */
export const SEAL_COMMON_NAME = "Quanby Legal"

/**
 * Operator named in the seal's `organizationName`.
 *
 * Separate from {@link QUANBY_CA_ORGANIZATION} only in meaning: the CA
 * certificates are the operator's own infrastructure, while the seal belongs to
 * the facility and merely records who runs it. Same string today; a change to
 * either must not silently move the other.
 */
export const SEAL_ORGANIZATION = "Quanby Solutions, Inc."

export type IssueSealInput = {
	caDir: string
	keyDir: string
	keyPassphrase: string
	/** Leaf notAfter. Must be after the clock. */
	validUntil: Date
	now?: Date
}

export type IssueSealResult = {
	certificatePem: string
	/** Issuing CA, then the root. */
	chainPem: string[]
	/** PKCS#8 PEM. The caller wraps it and must not retain it. */
	privateKeyPem: string
	subject: string
	serialNumber: string
}

/**
 * Create the Quanby Signing CA root and issuing CA.
 *
 * Private keys are encrypted PKCS#8 (AES-256) and are written only under
 * `keyDir`. `outDir` receives the two certificates and `manifest.json`.
 */
export function initQuanbyCa(input: InitQuanbyCaInput): InitQuanbyCaResult {
	if (!input.passphrase) {
		throw new Error("ca:init requires SIGNING_CA_KEY_PASSPHRASE")
	}
	if (!input.crlUrl.trim()) {
		throw new Error("ca:init requires SIGNING_CA_CRL_URL")
	}

	const keyDir = assertOutsideRepository(input.keyDir)
	const outDir = resolve(input.outDir)
	mkdirSync(keyDir, { recursive: true })
	mkdirSync(outDir, { recursive: true })

	const now = input.now ?? new Date()
	const notBefore = new Date(now.getTime() - 60_000)
	const root = mintCa({
		commonName: "Quanby Signing CA Root",
		pathLen: 1,
		notBefore,
		notAfter: addYears(now, 15),
		crlUrl: input.crlUrl.trim(),
	})
	const issuing = mintCa({
		commonName: "Quanby Signing CA",
		pathLen: 0,
		notBefore,
		notAfter: addYears(now, 10),
		crlUrl: input.crlUrl.trim(),
		issuer: root,
	})

	const rootPem = forge.pki.certificateToPem(root.certificate)
	const issuingPem = forge.pki.certificateToPem(issuing.certificate)
	writeFileSync(join(keyDir, KEY_FILE.root), encryptKey(root.keys.privateKey, input.passphrase), {
		mode: 0o600,
	})
	writeFileSync(
		join(keyDir, KEY_FILE.issuing),
		encryptKey(issuing.keys.privateKey, input.passphrase),
		{
			mode: 0o600,
		}
	)
	const rootPemPath = join(outDir, CERT_FILE.root)
	const issuingPemPath = join(outDir, CERT_FILE.issuing)
	writeFileSync(rootPemPath, rootPem)
	writeFileSync(issuingPemPath, issuingPem)

	const manifest: AnchorManifest = {
		name: "quanby-signing-ca",
		generatedAt: now.toISOString(),
		certificates: [
			{ file: CERT_FILE.root, role: "root", sha256: certificateDerSha256(rootPem) },
			{ file: CERT_FILE.issuing, role: "issuing", sha256: certificateDerSha256(issuingPem) },
		],
	}
	const manifestPath = join(outDir, "manifest.json")
	writeFileSync(manifestPath, `${JSON.stringify(manifest, null, "\t")}\n`)

	return { outDir, rootPemPath, issuingPemPath, manifestPath }
}

/**
 * Issue one ENP leaf and package it as a `.p12`.
 *
 * The leaf key is generated in this call and is written only inside `outPath`.
 * `validUntil` must be after the clock. The leaf `notAfter` is that instant.
 */
export function issueEnpCertificate(input: IssueEnpInput): IssueEnpResult {
	if (!input.keyPassphrase || !input.p12Passphrase) {
		throw new Error("ca:issue-enp requires the CA key passphrase and the .p12 passphrase")
	}
	if (!(input.validUntil instanceof Date) || Number.isNaN(input.validUntil.getTime())) {
		throw new Error("ca:issue-enp requires --valid-until, a date after the current time")
	}

	const now = input.now ?? new Date()
	if (input.validUntil.getTime() <= now.getTime()) {
		throw new Error("ca:issue-enp requires --valid-until, a date after the current time")
	}

	const keyDir = assertOutsideRepository(input.keyDir)
	const outPath = assertOutsideRepository(input.outPath)
	const caDir = resolve(input.caDir)
	mkdirSync(dirname(outPath), { recursive: true })

	const { issuing, root, issuingKey } = loadIssuingCa(caDir, keyDir, input.keyPassphrase)

	const leafKeys = forge.pki.rsa.generateKeyPair(RSA_BITS)
	const leaf = forge.pki.createCertificate()
	leaf.publicKey = leafKeys.publicKey
	leaf.serialNumber = serial()
	leaf.validity.notBefore = new Date(now.getTime() - 60_000)
	leaf.validity.notAfter = new Date(input.validUntil.getTime())
	const subject = [
		{ name: "commonName", value: input.name },
		// The roll number IS the notary's identifier. No organizationName: an
		// independently commissioned ENP is not part of the operator's
		// organization, and asserting otherwise in a subject misstates who
		// performed the act.
		{ name: "serialNumber", value: input.rollNumber },
		{ name: "emailAddress", value: input.email },
		{ name: "countryName", value: "PH" },
	]
	leaf.setSubject(subject)
	leaf.setIssuer(issuing.subject.attributes)
	leaf.setExtensions([
		{ name: "basicConstraints", cA: false },
		{
			name: "keyUsage",
			digitalSignature: true,
			nonRepudiation: true,
			critical: true,
		},
		{
			"name": "extKeyUsage",
			"emailProtection": true,
			"1.3.6.1.5.5.7.3.36": true,
		},
		{ name: "subjectAltName", altNames: [{ type: 1, value: input.email }] },
		{ name: "subjectKeyIdentifier" },
	])
	leaf.sign(issuingKey, forge.md.sha256.create())

	const der = forge.asn1
		.toDer(
			forge.pkcs12.toPkcs12Asn1(leafKeys.privateKey, [leaf, issuing, root], input.p12Passphrase, {
				algorithm: "aes256",
			})
		)
		.getBytes()
	writeFileSync(outPath, Buffer.from(der, "binary"), { mode: 0o600 })

	return {
		subject: subject.map(part => `${part.name}=${part.value}`).join(", "),
		serialNumber: leaf.serialNumber.toUpperCase(),
		outPath,
	}
}

/**
 * Issue the organization seal leaf from the in-house issuing CA.
 *
 * This is not an ENP certificate: no roll or commission number, no email.
 * The leaf key is returned in memory as PKCS#8 so the caller can wrap it.
 * Nothing is written except by the caller.
 */
export function issueSealCertificate(input: IssueSealInput): IssueSealResult {
	if (!input.keyPassphrase) {
		throw new Error("The issuing CA key passphrase is required")
	}
	if (!(input.validUntil instanceof Date) || Number.isNaN(input.validUntil.getTime())) {
		throw new Error("The seal certificate requires a valid-until date after the current time")
	}
	const now = input.now ?? new Date()
	if (input.validUntil.getTime() <= now.getTime()) {
		throw new Error("The seal certificate requires a valid-until date after the current time")
	}

	const { issuing, root, issuingKey } = loadIssuingCa(
		input.caDir,
		input.keyDir,
		input.keyPassphrase
	)
	const leafKeys = forge.pki.rsa.generateKeyPair(RSA_BITS)
	const leaf = forge.pki.createCertificate()
	leaf.publicKey = leafKeys.publicKey
	leaf.serialNumber = serial()
	leaf.validity.notBefore = new Date(now.getTime() - 60_000)
	leaf.validity.notAfter = new Date(input.validUntil.getTime())
	const subject = [
		{ name: "commonName", value: SEAL_COMMON_NAME },
		{ name: "organizationalUnitName", value: "Electronic Notarization Facility" },
		{ name: "organizationName", value: SEAL_ORGANIZATION },
		{ name: "countryName", value: "PH" },
	]
	leaf.setSubject(subject)
	leaf.setIssuer(issuing.subject.attributes)
	leaf.setExtensions([
		{ name: "basicConstraints", cA: false },
		{
			name: "keyUsage",
			digitalSignature: true,
			nonRepudiation: true,
			critical: true,
		},
		{ "name": "extKeyUsage", "1.3.6.1.5.5.7.3.36": true },
		{ name: "subjectKeyIdentifier" },
	])
	leaf.sign(issuingKey, forge.md.sha256.create())

	const privateKeyInfo = forge.pki.wrapRsaPrivateKey(
		forge.pki.privateKeyToAsn1(leafKeys.privateKey)
	)
	return {
		certificatePem: forge.pki.certificateToPem(leaf),
		chainPem: [forge.pki.certificateToPem(issuing), forge.pki.certificateToPem(root)],
		privateKeyPem: forge.pki.privateKeyInfoToPem(privateKeyInfo),
		subject: subject.map(part => `${part.name}=${part.value}`).join(", "),
		serialNumber: leaf.serialNumber.toUpperCase(),
	}
}

export type IssueEnpCustodyInput = {
	/** PEM certificate of the issuing CA. */
	issuingCertPem: string
	/** PEM certificate of the root above it. */
	rootCertPem: string
	/** Encrypted issuing-CA key PEM as written by ca:init (AES-256). */
	encryptedIssuingKeyPem: string
	keyPassphrase: string
	name: string
	rollNumber: string
	email: string
	/** Leaf notAfter. Must be after the clock. */
	validUntil: Date
	now?: Date
}

export type IssueEnpCustodyResult = {
	certificatePem: string
	/** Issuing CA, then the root. */
	chainPem: string[]
	/** PKCS#8 PEM. The caller wraps it and must not retain it. */
	privateKeyPem: string
	subject: string
	serialNumber: string
}

/**
 * Issue one ENP leaf for platform custody, entirely in memory.
 *
 * Unlike {@link issueEnpCertificate} nothing touches the filesystem: the CA
 * material arrives as PEM text from the deployment's secret store and the
 * leaf key is returned as PKCS#8 for the caller to wrap (`wrapPkcs8`) and
 * keep in encrypted custody. The subject matches `issueEnpCertificate`.
 */
export function issueEnpSigningKeyMaterial(input: IssueEnpCustodyInput): IssueEnpCustodyResult {
	if (!input.keyPassphrase) {
		throw new Error("The issuing CA key passphrase is required")
	}
	if (!(input.validUntil instanceof Date) || Number.isNaN(input.validUntil.getTime())) {
		throw new Error(
			"The ENP custody certificate requires a valid-until date after the current time"
		)
	}
	const now = input.now ?? new Date()
	if (input.validUntil.getTime() <= now.getTime()) {
		throw new Error(
			"The ENP custody certificate requires a valid-until date after the current time"
		)
	}

	const issuing = forge.pki.certificateFromPem(input.issuingCertPem)
	const root = forge.pki.certificateFromPem(input.rootCertPem)
	const issuingKey = forge.pki.decryptRsaPrivateKey(
		input.encryptedIssuingKeyPem,
		input.keyPassphrase
	)
	if (!issuingKey) {
		throw new Error("The issuing CA key could not be decrypted")
	}

	const leafKeys = forge.pki.rsa.generateKeyPair(RSA_BITS)
	const leaf = forge.pki.createCertificate()
	leaf.publicKey = leafKeys.publicKey
	leaf.serialNumber = serial()
	leaf.validity.notBefore = new Date(now.getTime() - 60_000)
	leaf.validity.notAfter = new Date(input.validUntil.getTime())
	const subject = [
		{ name: "commonName", value: input.name },
		// The roll number IS the notary's identifier. No organizationName: an
		// independently commissioned ENP is not part of the operator's
		// organization, and asserting otherwise in a subject misstates who
		// performed the act.
		{ name: "serialNumber", value: input.rollNumber },
		{ name: "emailAddress", value: input.email },
		{ name: "countryName", value: "PH" },
	]
	leaf.setSubject(subject)
	leaf.setIssuer(issuing.subject.attributes)
	leaf.setExtensions([
		{ name: "basicConstraints", cA: false },
		{
			name: "keyUsage",
			digitalSignature: true,
			nonRepudiation: true,
			critical: true,
		},
		{
			"name": "extKeyUsage",
			"emailProtection": true,
			"1.3.6.1.5.5.7.3.36": true,
		},
		{ name: "subjectAltName", altNames: [{ type: 1, value: input.email }] },
		{ name: "subjectKeyIdentifier" },
	])
	leaf.sign(issuingKey, forge.md.sha256.create())

	const privateKeyInfo = forge.pki.wrapRsaPrivateKey(
		forge.pki.privateKeyToAsn1(leafKeys.privateKey)
	)
	return {
		certificatePem: forge.pki.certificateToPem(leaf),
		chainPem: [forge.pki.certificateToPem(issuing), forge.pki.certificateToPem(root)],
		privateKeyPem: forge.pki.privateKeyInfoToPem(privateKeyInfo),
		subject: subject.map(part => `${part.name}=${part.value}`).join(", "),
		serialNumber: leaf.serialNumber.toUpperCase(),
	}
}

function loadIssuingCa(caDir: string, keyDirInput: string, keyPassphrase: string) {
	const keyDir = assertOutsideRepository(keyDirInput)
	const issuing = forge.pki.certificateFromPem(
		readFileSync(join(resolve(caDir), CERT_FILE.issuing), "utf8")
	)
	const root = forge.pki.certificateFromPem(
		readFileSync(join(resolve(caDir), CERT_FILE.root), "utf8")
	)
	const issuingKey = forge.pki.decryptRsaPrivateKey(
		readFileSync(join(keyDir, KEY_FILE.issuing), "utf8"),
		keyPassphrase
	)
	if (!issuingKey) {
		throw new Error("The issuing CA key could not be decrypted")
	}
	return { issuing, root, issuingKey }
}

/** The only line `ca:issue-enp` prints. Subject and serial, nothing else. */
export function formatIssueLog(result: Pick<IssueEnpResult, "subject" | "serialNumber">): string {
	return `Issued ENP certificate subject=${result.subject} serial=${result.serialNumber}`
}

function mintCa(input: {
	commonName: string
	pathLen: number
	notBefore: Date
	notAfter: Date
	crlUrl: string
	issuer?: { certificate: forge.pki.Certificate; keys: forge.pki.rsa.KeyPair }
}): { certificate: forge.pki.Certificate; keys: forge.pki.rsa.KeyPair } {
	const keys = forge.pki.rsa.generateKeyPair(RSA_BITS)
	const certificate = forge.pki.createCertificate()
	certificate.publicKey = keys.publicKey
	certificate.serialNumber = serial()
	certificate.validity.notBefore = input.notBefore
	certificate.validity.notAfter = input.notAfter
	const subject = [
		{ name: "commonName", value: input.commonName },
		{ name: "organizationName", value: QUANBY_CA_ORGANIZATION },
		{ name: "countryName", value: "PH" },
	]
	certificate.setSubject(subject)
	certificate.setIssuer(input.issuer ? input.issuer.certificate.subject.attributes : subject)
	certificate.setExtensions([
		{ name: "basicConstraints", cA: true, pathLenConstraint: input.pathLen, critical: true },
		{ name: "keyUsage", keyCertSign: true, cRLSign: true, critical: true },
		{ name: "subjectKeyIdentifier" },
		{ name: "cRLDistributionPoints", altNames: [{ type: 6, value: input.crlUrl }] },
	])
	certificate.sign(
		input.issuer ? input.issuer.keys.privateKey : keys.privateKey,
		forge.md.sha256.create()
	)
	return { certificate, keys }
}

function encryptKey(key: forge.pki.rsa.PrivateKey, passphrase: string): string {
	return forge.pki.encryptRsaPrivateKey(key, passphrase, { algorithm: "aes256" })
}

/** Sixteen octets of entropy; RFC 5280 caps a serial at 20 octets. */
const SERIAL_ENTROPY_OCTETS = 16
const SERIAL_MAX_OCTETS = 20

/**
 * Sixteen random octets, encoded as a minimal, positive, non-zero DER INTEGER.
 *
 * A leading `00` is prefixed only when the first significant byte is ≥ 0x80,
 * so the INTEGER stays positive and is never non-minimal (a leading `00`
 * followed by a byte below 0x80). The previous implementation always prefixed
 * `00`, which made about 1 in 256 serials start `00 00 …` and fail
 * `TrustAnchorStore.verifyChain`.
 */
function serial(): string {
	let bytes = forge.random.getBytesSync(SERIAL_ENTROPY_OCTETS)
	// All-zero is the one 16-octet string that is not a positive INTEGER.
	// Retry rather than collapse it to 0x01, so the value stays uniformly
	// chosen from the 2^128 − 1 non-zero integers.
	while (isAllZeroBytes(bytes)) {
		bytes = forge.random.getBytesSync(SERIAL_ENTROPY_OCTETS)
	}
	return certificateSerialFromRandomBytes(bytes)
}

/**
 * Encode random bytes as the hex string stored on `certificate.serialNumber`.
 *
 * Exported so tests can inject a leading `0x00` byte and a high-bit first
 * byte without mocking the RSA key generator's RNG.
 */
export function certificateSerialFromRandomBytes(bytes: string): string {
	if (bytes.length === 0 || isAllZeroBytes(bytes)) {
		throw new Error("A certificate serial requires non-zero random bytes")
	}
	if (bytes.length > SERIAL_MAX_OCTETS) {
		throw new Error("A certificate serial cannot exceed 20 octets")
	}

	let start = 0
	while (start < bytes.length - 1 && bytes.charCodeAt(start) === 0) {
		start += 1
	}
	let octets = bytes.slice(start)
	if (octets.charCodeAt(0) >= 0x80) {
		octets = String.fromCharCode(0) + octets
	}
	if (octets.length > SERIAL_MAX_OCTETS) {
		throw new Error("A certificate serial cannot exceed 20 octets")
	}
	return forge.util.bytesToHex(octets)
}

function isAllZeroBytes(bytes: string): boolean {
	for (let i = 0; i < bytes.length; i += 1) {
		if (bytes.charCodeAt(i) !== 0) return false
	}
	return true
}

function addYears(from: Date, years: number): Date {
	const date = new Date(from.getTime())
	date.setUTCFullYear(date.getUTCFullYear() + years)
	return date
}

/**
 * Refuse a path that resolves inside this repository.
 *
 * Walks up from the signing package to `pnpm-workspace.yaml`. A missing
 * workspace file is a failure, not permission to write keys wherever we are.
 */
export function assertOutsideRepository(target: string): string {
	const resolved = resolveExisting(target)
	const root = repositoryRoot()
	const fromRoot = relative(root, resolved)
	if (fromRoot === "" || (!fromRoot.startsWith("..") && !isAbsolute(fromRoot))) {
		throw new Error("Refusing to write private keys or a .p12 inside the repository")
	}
	return resolved
}

function repositoryRoot(): string {
	let dir = signingPackageRoot()
	for (let depth = 0; depth < 8; depth += 1) {
		if (existsSync(join(dir, "pnpm-workspace.yaml"))) return dir
		const parent = dirname(dir)
		if (parent === dir) break
		dir = parent
	}
	throw new Error("Could not find the repository root from the signing package")
}

function resolveExisting(target: string): string {
	const absolute = resolve(target)
	if (existsSync(absolute)) return realpathSync(absolute)
	const parent = dirname(absolute)
	if (existsSync(parent)) return join(realpathSync(parent), basename(absolute))
	return absolute
}
