#!/usr/bin/env node
/**
 * Find certificates minted by the old `quanby-ca` `serial()`.
 *
 * Dry run is the default. It prints affected certificates and writes nothing.
 * `--apply` reissues affected ENP custody rows on localhost only. It is
 * refused unless `QUA726_REISSUE_CONFIRM=1` is set. The host is the one
 * `pg-connection-string` parses, including a `?host=` override. `PGHOST` or
 * `PGHOSTADDR` set to anything other than `localhost` also refuses. This
 * change does not run the script, and it does not reissue production.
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
 *   QUA726_REISSUE_CONFIRM=1 QUA726_OPERATOR=<user id> node scripts/detect-bad-cert-serials.mjs --from-database --apply
 *   QUA726_REISSUE_CONFIRM=1 node scripts/detect-bad-cert-serials.mjs --from-database --mark-revoked --operator <user id>
 *
 * `--from-database` reads `enp_signing_certificates` using `DATABASE_URL`.
 * PEM paths are extra certificates (a CA root, the issuing CA, or a seal)
 * checked the same way. They are never rewritten.
 *
 * `--apply` handles each custody row in its own transaction. The row is
 * locked with SELECT ... FOR UPDATE and replaced only when
 * `serial_number` is still the previous value and `revoked_at` is null.
 * `enp_user_id` is unique and references `users`, so the old leaf cannot
 * remain as a second row. The transaction sets `revoked_at`, writes an
 * `audit_events` row whose actor is the operator, then stores the new leaf
 * on the same row. The notary is the audit target metadata, not the actor.
 * A failed row is reported and the rest continue. Certificates inside
 * `chain_pem` are reported and never reissued. `[::1]` is refused: pass
 * `localhost` or `127.0.0.1`. Output is the row id, the serial, and the kind.
 * Names, roll numbers, and email addresses are not printed.
 *
 * It needs a built `@repo/signing` package and these environment variables:
 *
 *   SIGNING_CA_ISSUING_CERT_PEM
 *   SIGNING_CA_ROOT_CERT_PEM
 *   SIGNING_CA_ISSUING_KEY_PEM
 *   SIGNING_CA_KEY_PASSPHRASE
 *   SIGNING_ENP_CUSTODY_KEK   (32 bytes, base64)
 *
 * `--mark-revoked` only sets `revoked_at`. The table has no revocation-reason
 * column. The next Complete calls `heldKeystoreFor`, which issues a new leaf
 * from `enp_profiles.roll_no`. CA and seal certificates are reported when a
 * PEM is passed or when they appear in `chain_pem`. They are never changed.
 * No committed CA or seal PEM is in this repository, so a deployed CA or
 * seal cannot be classified from fixtures.
 *
 * The new leaf from `--apply` keeps the certificate subject and, when it is
 * still in the future, the existing `valid_until`. A revoked row is listed
 * and skipped. A row whose `valid_until` has passed is listed and skipped.
 */
import { readFileSync } from "node:fs"
import { createRequire } from "node:module"
import { resolve } from "node:path"

const require = createRequire(resolve("packages/signing/package.json"))
const forge = require("node-forge")

const CONFIRM = "QUA726_REISSUE_CONFIRM"
const OPERATOR_ENV = "QUA726_OPERATOR"
const ROLL_OID = "2.5.4.5"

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

function attributeValue(field) {
	return typeof field?.value === "string" ? field.value.trim() : ""
}

/**
 * OID 2.5.4.5 is the roll number. `getField("serialNumber")` looks up the
 * short name, which is `SN`, so that call never finds the attribute.
 */
export function rollNumberOf(cert) {
	const byType = cert.subject.getField({ type: ROLL_OID })
	const byName = cert.subject.getField({ name: "serialNumber" })
	return attributeValue(byType) || attributeValue(byName)
}

export function subjectAttributes(cert) {
	return cert.subject.attributes.map(attribute => ({
		type: attribute.type,
		value: String(attribute.value),
	}))
}

export function subjectsMatch(left, right) {
	const a = subjectAttributes(left)
	const b = subjectAttributes(right)
	if (a.length !== b.length) return false
	return a.every(
		(attribute, index) => attribute.type === b[index].type && attribute.value === b[index].value
	)
}

/**
 * The reissued subject must be the original, attribute for attribute.
 * The roll is read from the certificate and must equal `enp_profiles.roll_no`.
 */
export function subjectFieldsFromCert(cert, profileRoll) {
	const roll = rollNumberOf(cert)
	const profile = String(profileRoll ?? "").trim()
	if (!roll || !profile || roll !== profile) return { ok: false, reason: "refused: roll" }
	const name = attributeValue(cert.subject.getField("CN"))
	const email =
		attributeValue(cert.subject.getField({ name: "emailAddress" })) ||
		attributeValue(cert.subject.getField("E"))
	if (!name || !email) return { ok: false, reason: "refused: subject" }
	return { ok: true, name, roll, email }
}

export function chainCertificatePems(chainPem) {
	return (
		String(chainPem ?? "").match(/-----BEGIN CERTIFICATE-----[\s\S]*?-----END CERTIFICATE-----/g) ??
		[]
	)
}

function printRow(row) {
	const mark = row.affected ? "AFFECTED" : "ok"
	console.log(`${mark}\t${row.kind}\t${row.id}\t${row.serial}`)
}

function bareHost(host) {
	const trimmed = String(host ?? "")
		.trim()
		.toLowerCase()
	return trimmed.startsWith("[") && trimmed.endsWith("]") ? trimmed.slice(1, -1) : trimmed
}

function isLocalHost(host) {
	const bare = bareHost(host)
	return bare === "localhost" || bare === "127.0.0.1" || bare === "::1"
}

export function assertApplyAllowed(databaseUrl, env = process.env, mode = "apply") {
	const flag = mode === "mark-revoked" ? "--mark-revoked" : "--apply"
	if (env[CONFIRM] !== "1") {
		throw new Error(`Refusing ${flag} without ${CONFIRM}=1. Dry run changes nothing.`)
	}
	for (const name of ["PGHOST", "PGHOSTADDR"]) {
		const value = env[name]
		if (value !== undefined && value.trim() !== "" && value.trim().toLowerCase() !== "localhost") {
			throw new Error(`Refusing ${flag} because ${name} is not localhost`)
		}
	}
	const requireBackend = createRequire(resolve("apps/backend/package.json"))
	const requirePg = createRequire(requireBackend.resolve("pg"))
	const { parse } = requirePg("pg-connection-string")
	let parsed
	try {
		parsed = parse(databaseUrl)
	} catch {
		throw new Error(`DATABASE_URL could not be parsed, so ${flag} is refused`)
	}
	const host = bareHost(parsed.host)
	if (host === "::1") {
		throw new Error(
			`Refusing ${flag} against ::1. Pass localhost or 127.0.0.1. A bracketed IPv6 host is not opened.`
		)
	}
	if (!isLocalHost(host)) {
		throw new Error(`Refusing ${flag} against ${host || "(no host)"}. Only localhost is accepted.`)
	}
}

export function chainHasAffectedCertificate(chainPem) {
	return chainCertificatePems(chainPem).some(pem => isAffectedStoredSerial(serialOfPem(pem)))
}

export function publicError(error) {
	const raw = error instanceof Error ? error.message : "failed"
	const stripped = raw
		.replace(/\b[a-z][a-z0-9+.-]*:\/\/\S+/gi, "[redacted]")
		.replace(/-----BEGIN [A-Z0-9 ]+-----[\s\S]*?-----END [A-Z0-9 ]+-----/g, "[redacted key]")
		.replace(/\b(password|passphrase|secret|token|kek)\b\s*[:=]\s*\S+/gi, "$1=[redacted]")
		.replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, "[redacted email]")
	try {
		const requireSigning = createRequire(resolve("packages/signing/package.json"))
		const redact = requireSigning("./dist/redact-diagnostic.js").redactDiagnostic
		return typeof redact === "function" ? redact(stripped) : stripped
	} catch {
		return stripped
	}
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

async function loadCustodyRows(databaseUrl) {
	const requireDb = createRequire(resolve("apps/backend/package.json"))
	const { Client } = requireDb("pg")
	const client = new Client({ connectionString: databaseUrl })
	await client.connect()
	try {
		const result = await client.query(
			`select id, enp_user_id, serial_number, certificate_pem, chain_pem, valid_until, revoked_at
			 from enp_signing_certificates
			 order by created_at`
		)
		return { client, rows: result.rows }
	} catch (error) {
		await client.end()
		throw error
	}
}

async function defaultIssue(identity, validUntil) {
	const signing = await import("../packages/signing/dist/quanby-ca.js")
	const { wrapPkcs8 } = await import("../packages/signing/dist/encrypted-signing-key.js")
	const kek = Buffer.from(process.env.SIGNING_ENP_CUSTODY_KEK ?? "", "base64")
	if (kek.length !== 32) throw new Error("SIGNING_ENP_CUSTODY_KEK is not 32 bytes of base64")
	const material = signing.issueEnpSigningKeyMaterial({
		issuingCertPem: process.env.SIGNING_CA_ISSUING_CERT_PEM,
		rootCertPem: process.env.SIGNING_CA_ROOT_CERT_PEM,
		encryptedIssuingKeyPem: process.env.SIGNING_CA_ISSUING_KEY_PEM,
		keyPassphrase: process.env.SIGNING_CA_KEY_PASSPHRASE,
		name: identity.name,
		rollNumber: identity.roll,
		email: identity.email,
		validUntil,
		now: new Date(),
	})
	return { ...material, encryptedPrivateKey: wrapPkcs8(material.privateKeyPem, kek) }
}

/**
 * One custody row, one transaction. The caller reports a thrown error and
 * continues with the next row.
 */
export async function reissueLockedRow(client, row, options) {
	const operatorId = String(options.operatorId ?? "").trim()
	if (!operatorId) throw new Error("--apply needs --operator or QUA726_OPERATOR")
	await assertOperatorIsAdmin(client, operatorId)
	const validUntil = row.valid_until instanceof Date ? row.valid_until : new Date(row.valid_until)
	if (row.revoked_at) return "skipped: revoked"
	if (Number.isNaN(validUntil.getTime()) || validUntil.getTime() <= Date.now()) {
		return "skipped: expired"
	}
	try {
		await client.query("BEGIN")
		const locked = await client.query(
			`select id, enp_user_id, serial_number, certificate_pem, chain_pem, valid_until, revoked_at
			 from enp_signing_certificates where id = $1 for update`,
			[row.id]
		)
		const current = locked.rows?.[0]
		const dbSerial = current?.serial_number ?? ""
		const pemSerial = current ? serialOfPem(current.certificate_pem) : ""
		// The stored hex is the generated value, uppercase, with the 00 prefix
		// still on it. The PEM serial is lowercase and has had one 00 stripped.
		// Affected is decided from the PEM. The row guard uses the DB value.
		if (!current || current.revoked_at || dbSerial !== row.serial_number) {
			await client.query("ROLLBACK")
			return "refused: row changed"
		}
		if (!isAffectedStoredSerial(pemSerial)) {
			await client.query("ROLLBACK")
			return "refused: not affected"
		}
		const profile = await client.query(`select roll_no from enp_profiles where user_id = $1`, [
			current.enp_user_id,
		])
		const cert = forge.pki.certificateFromPem(current.certificate_pem)
		const identity = subjectFieldsFromCert(cert, profile.rows?.[0]?.roll_no)
		if (!identity.ok) {
			await client.query("ROLLBACK")
			return identity.reason
		}
		const material = await (options.issue ?? (fields => defaultIssue(fields, validUntil)))(identity)
		const next = forge.pki.certificateFromPem(material.certificatePem)
		if (!subjectsMatch(cert, next)) {
			await client.query("ROLLBACK")
			return "refused: subject"
		}
		const revoked = await client.query(
			`update enp_signing_certificates
			 set revoked_at = now(), updated_at = now()
			 where id = $1 and serial_number = $2 and revoked_at is null`,
			[current.id, dbSerial]
		)
		if (revoked.rowCount !== 1) throw new Error("The certificate row was not locked")
		await client.query(
			`insert into audit_events (actor_user_id, event_type, target_table, target_id, payload)
			 values ($1, 'enp_custody_serial_reissued', 'enp_signing_certificates', $2, $3::jsonb)`,
			[
				operatorId,
				current.id,
				JSON.stringify({
					kind: "enp-custody",
					notaryUserId: current.enp_user_id,
					previousSerial: dbSerial,
					pemSerial,
					newSerial: material.serialNumber,
					previousRevoked: true,
				}),
			]
		)
		const replaced = await client.query(
			`update enp_signing_certificates
			 set certificate_pem = $1,
			     chain_pem = $2,
			     encrypted_private_key = $3,
			     serial_number = $4,
			     subject = $5,
			     valid_until = $6,
			     revoked_at = null,
			     updated_at = now()
			 where id = $7 and serial_number = $8 and revoked_at is not null`,
			[
				material.certificatePem,
				material.chainPem.join("\n"),
				material.encryptedPrivateKey,
				material.serialNumber,
				material.subject,
				validUntil,
				current.id,
				dbSerial,
			]
		)
		if (replaced.rowCount !== 1) throw new Error("The certificate row was not replaced")
		await client.query("COMMIT")
		return material.serialNumber
	} catch (error) {
		await client.query("ROLLBACK")
		throw error
	}
}

/**
 * Mark one affected custody row revoked so the next Complete reissues it.
 * `enp_signing_certificates` has `revoked_at` and no revocation-reason column.
 * The certificate bytes are not rewritten. CA and seal certificates are never
 * passed here.
 */
export async function markRevokedLockedRow(client, row, options) {
	const operatorId = String(options.operatorId ?? "").trim()
	if (!operatorId) throw new Error("--mark-revoked needs --operator or QUA726_OPERATOR")
	await assertOperatorIsAdmin(client, operatorId)
	if (row.revoked_at) return "skipped: revoked"
	try {
		await client.query("BEGIN")
		const locked = await client.query(
			`select id, enp_user_id, serial_number, certificate_pem, revoked_at
			 from enp_signing_certificates where id = $1 for update`,
			[row.id]
		)
		const current = locked.rows?.[0]
		const dbSerial = current?.serial_number ?? ""
		const pemSerial = current ? serialOfPem(current.certificate_pem) : ""
		if (!current || current.revoked_at || dbSerial !== row.serial_number) {
			await client.query("ROLLBACK")
			return "refused: row changed"
		}
		if (!isAffectedStoredSerial(pemSerial)) {
			await client.query("ROLLBACK")
			return "refused: not affected"
		}
		const profile = await client.query(`select roll_no from enp_profiles where user_id = $1`, [
			current.enp_user_id,
		])
		if (!profile.rows?.length) {
			await client.query("ROLLBACK")
			return "review"
		}
		const cert = forge.pki.certificateFromPem(current.certificate_pem)
		const identity = subjectFieldsFromCert(cert, profile.rows[0]?.roll_no)
		if (!identity.ok) {
			await client.query("ROLLBACK")
			return "review"
		}
		const revoked = await client.query(
			`update enp_signing_certificates
			 set revoked_at = now(), updated_at = now()
			 where id = $1 and serial_number = $2 and revoked_at is null`,
			[current.id, dbSerial]
		)
		if (revoked.rowCount !== 1) throw new Error("The certificate row was not locked")
		await client.query(
			`insert into audit_events (actor_user_id, event_type, target_table, target_id, payload)
			 values ($1, 'enp_custody_serial_marked_revoked', 'enp_signing_certificates', $2, $3::jsonb)`,
			[
				operatorId,
				current.id,
				JSON.stringify({
					kind: "enp-custody",
					notaryUserId: current.enp_user_id,
					previousSerial: dbSerial,
					pemSerial,
					previousRevoked: true,
				}),
			]
		)
		await client.query("COMMIT")
		return "marked-revoked"
	} catch (error) {
		await client.query("ROLLBACK")
		throw error
	}
}

function pemPathsFrom(args) {
	const paths = []
	for (let i = 0; i < args.length; i++) {
		const arg = args[i]
		if (arg === "--operator") {
			i += 1
			continue
		}
		if (arg.startsWith("--")) continue
		paths.push(arg)
	}
	return paths
}

export async function assertOperatorIsAdmin(client, operatorId) {
	const result = await client.query(`select platform_role from users where id = $1`, [operatorId])
	const role = result.rows?.[0]?.platform_role
	if (role !== "admin" && role !== "super_admin") {
		throw new Error("Refusing because --operator is not an admin")
	}
}

function operatorFrom(args, env) {
	const index = args.indexOf("--operator")
	const flagged = index >= 0 ? args[index + 1] : ""
	return String(flagged || env[OPERATOR_ENV] || "").trim()
}

async function main() {
	const args = process.argv.slice(2)
	const apply = args.includes("--apply")
	const markRevoked = args.includes("--mark-revoked")
	const fromDatabase = args.includes("--from-database")
	if (apply && markRevoked) {
		throw new Error("Pass only one of --apply or --mark-revoked")
	}
	const pemPaths = pemPathsFrom(args)
	if (!fromDatabase && pemPaths.length === 0) {
		console.log(
			"Dry run. Pass PEM files and/or --from-database. --apply reissues localhost custody rows. --mark-revoked only sets revoked_at so the next Complete reissues. Nothing was read."
		)
		return
	}

	const listed = pemRows(pemPaths)
	let client = null
	try {
		if (fromDatabase) {
			const databaseUrl = process.env.DATABASE_URL?.trim()
			if (!databaseUrl) throw new Error("DATABASE_URL is required with --from-database")
			if (apply || markRevoked) {
				assertApplyAllowed(databaseUrl, process.env, markRevoked ? "mark-revoked" : "apply")
			}
			const loaded = await loadCustodyRows(databaseUrl)
			client = loaded.client
			for (const row of loaded.rows) {
				const serial = serialOfPem(row.certificate_pem)
				listed.push({
					kind: "enp-custody",
					id: row.id,
					serial,
					affected: isAffectedStoredSerial(serial),
					raw: row,
				})
				const chainPems = chainCertificatePems(row.chain_pem)
				chainPems.forEach((pem, index) => {
					const chainSerial = serialOfPem(pem)
					listed.push({
						kind: "chain",
						id: `${row.id}:${index}`,
						serial: chainSerial,
						affected: isAffectedStoredSerial(chainSerial),
					})
				})
				if (chainHasAffectedCertificate(row.chain_pem)) {
					listed.push({
						kind: "leaf-chain",
						id: row.id,
						serial: serial,
						affected: true,
					})
				}
			}
		}

		const affectedLeaves = listed.filter(row => row.affected && row.kind === "enp-custody")
		for (const row of listed) printRow(row)
		console.log(
			`${listed.filter(row => row.affected).length} affected of ${listed.length}. Chain and PEM certificates are report-only. ${apply ? "Applying on localhost." : markRevoked ? "Marking revoked on localhost." : "Dry run writes nothing."}`
		)
		if (!apply && !markRevoked) return

		if (!fromDatabase) {
			throw new Error(
				"Writes only touch enp_signing_certificates. Pass --from-database. PEM files and chain certificates are not rewritten."
			)
		}
		const operatorId = operatorFrom(args, process.env)
		if (!operatorId) {
			throw new Error(
				`${markRevoked ? "--mark-revoked" : "--apply"} needs --operator <user id> or QUA726_OPERATOR`
			)
		}
		await assertOperatorIsAdmin(client, operatorId)
		if (markRevoked) {
			let failures = 0
			for (const row of affectedLeaves) {
				try {
					const outcome = await markRevokedLockedRow(client, row.raw, { operatorId })
					if (outcome === "review") {
						failures += 1
						console.log(`review\tenp-custody\t${row.id}`)
						continue
					}
					console.log(`mark-revoked\tenp-custody\t${row.id}\t${outcome}`)
					if (String(outcome).startsWith("refused")) failures += 1
				} catch (error) {
					failures += 1
					console.log(`mark-revoked\tenp-custody\t${row.id}\tfailed\t${publicError(error)}`)
				}
			}
			if (failures > 0) process.exitCode = 1
			return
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
		let failures = 0
		for (const row of affectedLeaves) {
			try {
				const outcome = await reissueLockedRow(client, row.raw, { operatorId })
				console.log(`apply\tenp-custody\t${row.id}\t${outcome}`)
				if (String(outcome).startsWith("refused")) failures += 1
			} catch (error) {
				failures += 1
				console.log(`apply\tenp-custody\t${row.id}\tfailed\t${publicError(error)}`)
			}
		}
		if (failures > 0) process.exitCode = 1
	} finally {
		await client?.end()
	}
}

const invoked =
	process.argv[1] && resolve(process.argv[1]) === resolve("scripts/detect-bad-cert-serials.mjs")
if (invoked) {
	main().catch(error => {
		console.error(publicError(error))
		process.exitCode = 1
	})
}
