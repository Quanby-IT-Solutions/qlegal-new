import assert from "node:assert/strict"
import { createRequire } from "node:module"
import { describe, it } from "node:test"

import {
	assertApplyAllowed,
	chainHasAffectedCertificate,
	isAffectedStoredSerial,
	markRevokedLockedRow,
	publicError,
	reissueLockedRow,
	rollNumberOf,
	subjectAttributes,
	subjectFieldsFromCert,
	subjectsMatch,
} from "./detect-bad-cert-serials.mjs"

const require = createRequire(new URL("../packages/signing/package.json", import.meta.url))
const forge = require("node-forge")

const confirmed = { QUA726_REISSUE_CONFIRM: "1" }

describe("isAffectedStoredSerial", () => {
	it("flags a stored 00 followed by a low byte and ignores a legal high byte", () => {
		assert.equal(isAffectedStoredSerial("00112233445566778899aabbccddeeff"), true)
		assert.equal(isAffectedStoredSerial("00802233445566778899aabbccddeeff"), false)
		assert.equal(isAffectedStoredSerial("11".repeat(16)), false)
		assert.equal(isAffectedStoredSerial("00"), false)
		assert.equal(isAffectedStoredSerial(""), false)
	})
})

describe("assertApplyAllowed", () => {
	it("accepts localhost and 127.0.0.1", () => {
		assert.doesNotThrow(() => assertApplyAllowed("postgres://user:pw@localhost/qlegal", confirmed))
		assert.doesNotThrow(() => assertApplyAllowed("postgres://user:pw@127.0.0.1/qlegal", confirmed))
	})

	it("refuses [::1] instead of pretending the bracketed host connects", () => {
		assert.throws(() => assertApplyAllowed("postgres://user:pw@[::1]/qlegal", confirmed), /::1/)
	})

	it("uses the ?host= override and refuses a remote host", () => {
		assert.throws(
			() =>
				assertApplyAllowed("postgres://user:pw@localhost/qlegal?host=staging.example", confirmed),
			/staging\.example/
		)
	})

	it("refuses PGHOST or PGHOSTADDR set to anything other than localhost", () => {
		assert.throws(
			() =>
				assertApplyAllowed("postgres://user:pw@localhost/qlegal", {
					...confirmed,
					PGHOST: "127.0.0.1",
				}),
			/PGHOST/
		)
		assert.throws(
			() =>
				assertApplyAllowed("postgres://user:pw@localhost/qlegal", {
					...confirmed,
					PGHOSTADDR: "10.0.0.5",
				}),
			/PGHOSTADDR/
		)
		assert.doesNotThrow(() =>
			assertApplyAllowed("postgres://user:pw@localhost/qlegal", {
				...confirmed,
				PGHOST: "localhost",
			})
		)
	})

	it("names --mark-revoked when that mode is refused", () => {
		assert.throws(
			() => assertApplyAllowed("postgres://user:pw@localhost/qlegal", {}, "mark-revoked"),
			/Refusing --mark-revoked/
		)
		assert.throws(
			() =>
				assertApplyAllowed(
					"postgres://user:pw@localhost/qlegal",
					{ ...confirmed, PGHOST: "db.internal" },
					"mark-revoked"
				),
			/Refusing --mark-revoked because PGHOST/
		)
	})

	it("refuses without confirmation", () => {
		assert.throws(
			() => assertApplyAllowed("postgres://user:pw@localhost/qlegal", {}),
			/QUA726_REISSUE_CONFIRM/
		)
	})
})

describe("reissued subject", () => {
	it("reads OID 2.5.4.5 and reproduces the original DN attribute by attribute", () => {
		const original = roundTrip(subjectCert("Ada Notary", "R-777", "ada@example.test"))
		assert.equal(original.subject.getField("serialNumber"), null)
		assert.equal(rollNumberOf(original), "R-777")
		assert.equal(original.subject.getField({ type: "2.5.4.5" }).value, "R-777")
		assert.equal(original.subject.getField({ name: "serialNumber" }).value, "R-777")

		const matched = subjectFieldsFromCert(original, "R-777")
		assert.equal(matched.ok, true)
		assert.equal(matched.roll, "R-777")
		const refused = subjectFieldsFromCert(original, "u-bad")
		assert.equal(refused.ok, false)
		assert.equal(subjectFieldsFromCert(original, "").ok, false)

		const reissued = roundTrip(subjectCert(matched.name, matched.roll, matched.email))
		assert.equal(subjectsMatch(original, reissued), true)
		assert.deepEqual(subjectAttributes(reissued), subjectAttributes(original))
		assert.equal(rollNumberOf(reissued), "R-777")
	})
})

describe("reissueLockedRow", () => {
	it("reissues a row stored as the uppercase generated serial, not the PEM serial", async () => {
		const stored = affectedCustody("Ada Notary", "R-777", "ada@example.test")
		assert.notEqual(stored.pemSerial, stored.dbSerial)
		assert.equal(stored.dbSerial, stored.dbSerial.toUpperCase())
		assert.equal(stored.dbSerial.startsWith("0000"), true)
		assert.equal(isAffectedStoredSerial(stored.pemSerial), true)
		const client = fakeClient({ row: stored.row, profileRoll: "R-777" })
		const outcome = await reissueLockedRow(client, stored.row, {
			operatorId: "operator-1",
			issue: identity => issuedMaterial(identity),
		})
		assert.equal(outcome, "AABBCCDDEEFF0011")
		const sql = client.queries.map(query => query.sql)
		assert.ok(sql.some(text => text.includes("for update")))
		assert.ok(sql.some(text => text.includes("revoked_at is null")))
		assert.ok(sql.some(text => text.includes("COMMIT")))
		assert.equal(
			sql.some(text => text.includes("ROLLBACK")),
			false
		)
		const audit = client.queries.find(query => query.sql.includes("audit_events"))
		assert.equal(audit.params[0], "operator-1")
		const payload = JSON.parse(audit.params[2])
		assert.equal(payload.notaryUserId, "u-bad")
		assert.equal(payload.previousSerial, stored.dbSerial)
		assert.equal(payload.newSerial, "AABBCCDDEEFF0011")
		const revoked = client.queries.find(query => query.sql.includes("revoked_at is null"))
		assert.equal(revoked.params[1], stored.dbSerial)
		const replaced = client.queries.find(query => query.sql.includes("encrypted_private_key"))
		assert.equal(replaced.params[7], stored.dbSerial)
	})

	it("rolls the row back when the replace fails and refuses a roll that does not match", async () => {
		const stored = affectedCustody("Ada Notary", "R-777", "ada@example.test")
		const client = fakeClient({ row: stored.row, profileRoll: "R-777", failReplace: true })
		await assert.rejects(
			reissueLockedRow(client, stored.row, {
				operatorId: "operator-1",
				issue: identity => issuedMaterial(identity),
			}),
			/not replaced/
		)
		const sql = client.queries.map(query => query.sql)
		assert.ok(sql.some(text => text.includes("ROLLBACK")))
		assert.equal(
			sql.some(text => text.trim() === "COMMIT"),
			false
		)

		const second = fakeClient({ row: stored.row, profileRoll: "u-bad" })
		const refused = await reissueLockedRow(second, stored.row, {
			operatorId: "operator-1",
			issue: identity => issuedMaterial(identity),
		})
		assert.equal(refused, "refused: roll")
		assert.ok(second.queries.some(query => query.sql.includes("ROLLBACK")))
	})

	it("refuses an operator who is not an admin before opening a transaction", async () => {
		const stored = affectedCustody("Ada Notary", "R-777", "ada@example.test")
		const client = fakeClient({ row: stored.row, profileRoll: "R-777", role: "enp" })
		await assert.rejects(
			reissueLockedRow(client, stored.row, {
				operatorId: "operator-1",
				issue: identity => issuedMaterial(identity),
			}),
			/not an admin/
		)
		assert.equal(
			client.queries.some(query => query.sql === "BEGIN"),
			false
		)
	})
})

describe("publicError", () => {
	it("drops connection strings, secrets, and email addresses", () => {
		const text = publicError(
			new Error(
				"connect postgres://user:secret@db.example/qlegal failed password=hunter2 ada@example.com"
			)
		)
		assert.equal(text.includes("postgres://"), false)
		assert.equal(text.includes("secret@"), false)
		assert.equal(text.includes("hunter2"), false)
		assert.equal(text.includes("ada@example.com"), false)
	})
})

describe("chainHasAffectedCertificate", () => {
	it("flags a leaf whose chain contains a bad-serial certificate and does not rewrite it", () => {
		const bad = affectedCustody("CA", "R-1", "ca@example.test")
		const good = affectedCustody("CA", "R-1", "ca@example.test")
		assert.equal(chainHasAffectedCertificate(bad.row.certificate_pem), true)
		const healthy = subjectCert("CA", "R-1", "ca@example.test")
		const healthyPem = forge.pki.certificateToPem(healthy)
		assert.equal(chainHasAffectedCertificate(healthyPem), false)
		assert.equal(chainHasAffectedCertificate(`${healthyPem}\n${bad.row.certificate_pem}`), true)
		assert.equal(good.dbSerial.startsWith("0000"), true)
	})
})

describe("markRevokedLockedRow", () => {
	it("sets revoked_at on the stored serial and does not write a new certificate", async () => {
		const stored = affectedCustody("Ada Notary", "R-777", "ada@example.test")
		const client = fakeClient({ row: stored.row, profileRoll: "R-777" })
		const outcome = await markRevokedLockedRow(client, stored.row, { operatorId: "operator-1" })
		assert.equal(outcome, "marked-revoked")
		const sql = client.queries.map(query => query.sql)
		assert.ok(sql.some(text => text.includes("for update")))
		assert.ok(sql.some(text => text.includes("set revoked_at = now()")))
		assert.equal(
			sql.some(text => text.includes("encrypted_private_key")),
			false
		)
		const audit = client.queries.find(query => query.sql.includes("audit_events"))
		assert.equal(audit.params[0], "operator-1")
		assert.equal(JSON.parse(audit.params[2]).previousSerial, stored.dbSerial)
		assert.ok(sql.some(text => text.includes("COMMIT")))
	})

	it("flags a missing or mismatched profile roll and does not set revoked_at", async () => {
		const stored = affectedCustody("Ada Notary", "R-777", "ada@example.test")
		for (const profileRoll of ["u-bad", null]) {
			const client = fakeClient({
				row: stored.row,
				profileRoll,
				missingProfile: profileRoll === null,
			})
			const outcome = await markRevokedLockedRow(client, stored.row, { operatorId: "operator-1" })
			assert.equal(outcome, "review")
			assert.equal(
				client.queries.some(query => query.sql.includes("set revoked_at")),
				false
			)
			assert.ok(client.queries.some(query => query.sql.includes("ROLLBACK")))
		}
	})
})

function subjectCert(name, roll, email) {
	const keys = forge.pki.rsa.generateKeyPair(2048)
	const cert = forge.pki.createCertificate()
	cert.publicKey = keys.publicKey
	cert.serialNumber = "11".repeat(16)
	cert.validity.notBefore = new Date("2026-01-01T00:00:00Z")
	cert.validity.notAfter = new Date("2027-01-01T00:00:00Z")
	const subject = [
		{ name: "commonName", value: name },
		{ name: "serialNumber", value: roll },
		{ name: "emailAddress", value: email },
		{ name: "countryName", value: "PH" },
	]
	cert.setSubject(subject)
	cert.setIssuer(subject)
	cert.sign(keys.privateKey, forge.md.sha256.create())
	return cert
}

function roundTrip(cert) {
	return forge.pki.certificateFromPem(forge.pki.certificateToPem(cert))
}

function issuedMaterial(identity) {
	const cert = subjectCert(identity.name, identity.roll, identity.email)
	cert.serialNumber = "aabbccddeeff0011"
	return {
		certificatePem: forge.pki.certificateToPem(cert),
		chainPem: [forge.pki.certificateToPem(cert)],
		serialNumber: "AABBCCDDEEFF0011",
		subject: "commonName=Ada Notary",
		encryptedPrivateKey: "wrapped",
	}
}

function affectedCustody(name, roll, email) {
	const keys = forge.pki.rsa.generateKeyPair(2048)
	const generated = `000011${"22".repeat(14)}`
	const cert = forge.pki.createCertificate()
	cert.publicKey = keys.publicKey
	cert.serialNumber = generated
	cert.validity.notBefore = new Date("2026-01-01T00:00:00Z")
	cert.validity.notAfter = new Date("2027-01-01T00:00:00Z")
	const subject = [
		{ name: "commonName", value: name },
		{ name: "serialNumber", value: roll },
		{ name: "emailAddress", value: email },
		{ name: "countryName", value: "PH" },
	]
	cert.setSubject(subject)
	cert.setIssuer(subject)
	cert.sign(keys.privateKey, forge.md.sha256.create())
	const certificatePem = forge.pki.certificateToPem(cert)
	const pemSerial = forge.pki.certificateFromPem(certificatePem).serialNumber
	const dbSerial = generated.toUpperCase()
	return {
		pemSerial,
		dbSerial,
		row: {
			id: "row-1",
			enp_user_id: "u-bad",
			serial_number: dbSerial,
			certificate_pem: certificatePem,
			chain_pem: "",
			valid_until: new Date("2027-01-01T00:00:00Z"),
			revoked_at: null,
		},
	}
}

function fakeClient({
	row,
	profileRoll,
	failReplace = false,
	role = "admin",
	missingProfile = false,
}) {
	const queries = []
	return {
		queries,
		async query(sql, params) {
			queries.push({ sql, params })
			if (sql.includes("platform_role")) return { rows: [{ platform_role: role }], rowCount: 1 }
			if (sql.includes("for update")) return { rows: [row], rowCount: 1 }
			if (sql.includes("enp_profiles")) {
				if (missingProfile) return { rows: [], rowCount: 0 }
				return { rows: [{ roll_no: profileRoll }], rowCount: 1 }
			}
			if (sql.includes("encrypted_private_key")) {
				if (failReplace) return { rows: [], rowCount: 0 }
				return { rows: [], rowCount: 1 }
			}
			if (sql.includes("revoked_at is null")) return { rows: [], rowCount: 1 }
			return { rows: [], rowCount: 1 }
		},
	}
}
