#!/usr/bin/env node
/**
 * Find certificates minted by the old `quanby-ca` `serial()`.
 *
 * Dry run is the default. It prints affected certificates and writes nothing.
 * `--apply` reissues affected ENP custody rows. It is refused unless
 * `QUA726_REISSUE_CONFIRM=1` is set and `DATABASE_URL` points at localhost.
 * Do not point this script at staging or production. This change does not
 * run it.
 *
 * Why a serial is affected
 * -------------------------
 * The old generator stored `00` plus 16 random bytes. node-forge's
 * `asn1.toDer` strips exactly one leading `0x00` when the next byte is below
 * `0x80`. Signing already consumed that prefix. When the first random byte
 * was `0x00` and the byte after it was also below `0x80` (about 1 in 512),
 * the certificate that was saved still began with `00`. Checking the
 * signature strips that byte a second time, the bytes no longer match, and
 * the platform reports `UNTRUSTED_CHAIN`.
 *
 * A stored serial is affected when its hex begins with `00` and the next
 * octet is below `0x80`. A leading `00` kept because the next octet is
 * `0x80` or higher is the normal positive encoding and is left alone.
 *
 * Usage
 * -----
 *   node scripts/detect-bad-cert-serials.mjs [certificate.pem ...]
 *   node scripts/detect-bad-cert-serials.mjs --from-database
 *   QUA726_REISSUE_CONFIRM=1 node scripts/detect-bad-cert-serials.mjs --from-database --apply
 *
 * `--from-database` reads `enp_signing_certificates` using `DATABASE_URL`.
 * PEM paths are extra certificates (a CA root, the issuing CA, or a seal)
 * checked the same way. They are never rewritten.
 *
 * `--apply` replaces each affected, unrevoked custody row with a new leaf
 * from `issueEnpSigningKeyMaterial`. It needs a built `@repo/signing` package
 * and these environment variables, the same ones the backend uses to issue:
 *
 *   SIGNING_CA_ISSUING_CERT_PEM
 *   SIGNING_CA_ROOT_CERT_PEM
 *   SIGNING_CA_ISSUING_KEY_PEM
 *   SIGNING_CA_KEY_PASSPHRASE
 *   SIGNING_ENP_CUSTODY_KEK   (32 bytes, base64)
 *
 * The new leaf keeps the certificate subject and, when it is still in the
 * future, the existing `valid_until`. A revoked row is listed and skipped.
 * A row whose `valid_until` has passed is listed and skipped.
 */
import { readFileSync } from "node:fs"
import { createRequire } from "node:module"
import { resolve } from "node:path"

const require = createRequire(resolve("packages/signing/package.json"))
const forge = require("node-forge")

const CONFIRM = "QUA726_REISSUE_CONFIRM"

export function isAffectedStoredSerial(serialHex) {
	const hex = String(serialHex ?? "")
		.trim()
		.toLowerCase()
		.replace(/^0x/, "")
	if (!/^[0-9a-f]+$/.test(hex) || hex.length < 4 || hex.length % 2 !== 0) return false
	if (!hex.startsWith("00")) return false
	return Number.parseInt(hex.slice(2, 4), 16) < 0x80
}

function serialOfPem(pem) {
	return forge.pki.certificateFromPem(pem).serialNumber
}

function subjectPart(cert, name) {
	const field = cert.subject.getField(name)
	return typeof field?.value === "string" ? field.value : ""
}

function printRow(row) {
	const mark = row.affected ? "AFFECTED" : "ok"
	console.log(
		`${mark}\t${row.kind}\t${row.id}\t${row.serial}\t${row.subject}${row.note ? `\t${row.note}` : ""}`
	)
}

function pemRows(paths) {
	const rows = []
	for (const file of paths) {
		const pem = readFileSync(file, "utf8")
		const serial = serialOfPem(pem)
		rows.push({
			kind: "pem",
			id: file,
			serial,
			subject: "",
			affected: isAffectedStoredSerial(serial),
			note: "",
		})
	}
	return rows
}

function assertApplyAllowed(databaseUrl) {
	if (process.env[CONFIRM] !== "1") {
		throw new Error(`Refusing --apply without ${CONFIRM}=1. Dry run changes nothing.`)
	}
	let hostname = ""
	try {
		hostname = new URL(databaseUrl.replace(/^postgres(?:ql)?:/i, "http:")).hostname
	} catch {
		throw new Error("DATABASE_URL is not a URL, so --apply is refused")
	}
	const lowered = `${hostname} ${databaseUrl}`.toLowerCase()
	const banned = ["stg", "staging", "prod", "production", "amazonaws", "neon.tech", "supabase"]
	if (banned.some(part => lowered.includes(part))) {
		throw new Error("Refusing --apply: DATABASE_URL looks like staging or production")
	}
	const local = hostname === "localhost" || hostname === "127.0.0.1" || hostname === "::1"
	if (!local) {
		throw new Error(`Refusing --apply against ${hostname}. Only localhost is accepted.`)
	}
}

async function loadCustodyRows(databaseUrl) {
	const requireDb = createRequire(resolve("apps/backend/package.json"))
	const { Client } = requireDb("pg")
	const client = new Client({ connectionString: databaseUrl })
	await client.connect()
	try {
		const result = await client.query(
			`select id, enp_user_id, serial_number, subject, certificate_pem, valid_until, revoked_at
			 from enp_signing_certificates
			 order by created_at`
		)
		return { client, rows: result.rows }
	} catch (error) {
		await client.end()
		throw error
	}
}

async function reissueRow(client, row) {
	if (row.revoked_at) return "skipped: revoked"
	const validUntil = row.valid_until instanceof Date ? row.valid_until : new Date(row.valid_until)
	if (Number.isNaN(validUntil.getTime()) || validUntil.getTime() <= Date.now()) {
		return "skipped: valid_until is not in the future"
	}
	const signing = await import("../packages/signing/dist/quanby-ca.js")
	const { wrapPkcs8 } = await import("../packages/signing/dist/encrypted-signing-key.js")
	const cert = forge.pki.certificateFromPem(row.certificate_pem)
	const name = subjectPart(cert, "CN")
	const roll = subjectPart(cert, "serialNumber") || row.enp_user_id
	const email = subjectPart(cert, "emailAddress") || subjectPart(cert, "E")
	if (!name || !email) return "skipped: certificate subject has no name or email"
	const kek = Buffer.from(process.env.SIGNING_ENP_CUSTODY_KEK ?? "", "base64")
	if (kek.length !== 32) return "skipped: SIGNING_ENP_CUSTODY_KEK is not 32 bytes of base64"
	const material = signing.issueEnpSigningKeyMaterial({
		issuingCertPem: process.env.SIGNING_CA_ISSUING_CERT_PEM,
		rootCertPem: process.env.SIGNING_CA_ROOT_CERT_PEM,
		encryptedIssuingKeyPem: process.env.SIGNING_CA_ISSUING_KEY_PEM,
		keyPassphrase: process.env.SIGNING_CA_KEY_PASSPHRASE,
		name,
		rollNumber: roll,
		email,
		validUntil,
		now: new Date(),
	})
	const encryptedPrivateKey = wrapPkcs8(material.privateKeyPem, kek)
	await client.query(
		`update enp_signing_certificates
		 set certificate_pem = $1,
		     chain_pem = $2,
		     encrypted_private_key = $3,
		     serial_number = $4,
		     subject = $5,
		     valid_until = $6,
		     updated_at = now()
		 where id = $7 and revoked_at is null`,
		[
			material.certificatePem,
			material.chainPem.join("\n"),
			encryptedPrivateKey,
			material.serialNumber,
			material.subject,
			validUntil,
			row.id,
		]
	)
	return `reissued ${material.serialNumber}`
}

async function main() {
	const args = process.argv.slice(2)
	const apply = args.includes("--apply")
	const fromDatabase = args.includes("--from-database")
	const pemPaths = args.filter(arg => !arg.startsWith("--"))
	if (!fromDatabase && pemPaths.length === 0) {
		console.log(
			"Dry run. Pass PEM files and/or --from-database. --apply reissues localhost custody rows only. Nothing was read."
		)
		return
	}

	const listed = pemRows(pemPaths)
	let client = null
	try {
		if (fromDatabase) {
			const databaseUrl = process.env.DATABASE_URL?.trim()
			if (!databaseUrl) throw new Error("DATABASE_URL is required with --from-database")
			if (apply) assertApplyAllowed(databaseUrl)
			const loaded = await loadCustodyRows(databaseUrl)
			client = loaded.client
			for (const row of loaded.rows) {
				const serial = serialOfPem(row.certificate_pem)
				listed.push({
					kind: "enp-custody",
					id: row.id,
					serial,
					subject: row.subject,
					affected: isAffectedStoredSerial(serial),
					note: row.revoked_at ? "revoked" : "",
					raw: row,
				})
			}
		}

		const affected = listed.filter(row => row.affected)
		for (const row of listed) printRow(row)
		console.log(
			`${affected.length} affected of ${listed.length}. ${apply ? "Applying on localhost." : "Dry run writes nothing."}`
		)
		if (!apply) return

		if (!fromDatabase) {
			throw new Error(
				"--apply only reissues enp_signing_certificates. Pass --from-database. PEM files are not rewritten."
			)
		}
		const required = [
			"SIGNING_CA_ISSUING_CERT_PEM",
			"SIGNING_CA_ROOT_CERT_PEM",
			"SIGNING_CA_ISSUING_KEY_PEM",
			"SIGNING_CA_KEY_PASSPHRASE",
			"SIGNING_ENP_CUSTODY_KEK",
		]
		const missing = required.filter(name => !process.env[name]?.trim())
		if (missing.length > 0) {
			throw new Error(`--apply needs ${missing.join(", ")}. No row was updated.`)
		}
		for (const row of affected) {
			const outcome = await reissueRow(client, row.raw)
			console.log(`apply\t${row.id}\t${outcome}`)
		}
	} finally {
		await client?.end()
	}
}

const invoked =
	process.argv[1] && resolve(process.argv[1]) === resolve("scripts/detect-bad-cert-serials.mjs")
if (invoked) {
	main().catch(error => {
		console.error(error instanceof Error ? error.message : error)
		process.exitCode = 1
	})
}
