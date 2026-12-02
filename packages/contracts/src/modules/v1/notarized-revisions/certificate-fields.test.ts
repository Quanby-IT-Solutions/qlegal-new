import { createHash } from "node:crypto"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"

import { NOTARIAL_RENDER_ACTS } from "@repo/qsign-contracts/notarial-render"

import {
	CERTIFICATE_ACT_TYPES,
	CERTIFICATE_ERROR_CODES,
	CERTIFICATE_FIELD_SPECS,
	CERTIFICATE_STAMP_KEY,
	certificateCorrectedLine,
	certificateCorrectedLineFromDiff,
	certificateFieldNamesForParties,
	certificateFieldSpec,
	certificateKeysFromDiff,
	CertificateOverridesSchema,
	validateCertificateFields,
	type CertificateOverrides,
	type CertificateValidationContext,
} from "./certificate-fields.js"
import {
	canonicalRevisionDiffJson,
	NOTARIZED_REVISION_ERROR_CODES,
	RevisionDiffSchema,
	RevisionOverridesSchema,
	RevisionWarningSchema,
} from "./notarized-revisions.schema.js"

const CTX: CertificateValidationContext = {
	baseActType: "JURAT",
	layoutVersion: 11,
	stampCount: 2,
	notarizedAt: "2026-11-05T02:00:00.000Z",
	baseValues: {
		"actType": "JURAT",
		"clause.text": "",
		"enp.fullName": "MARIA L SANTOS",
		"enp.rollNumber": "71243",
		"edst.amount": "PHP 30.00",
	},
	now: new Date("2026-12-01T00:00:00.000Z"),
}

const cert = (fields: Record<string, string>, extra: Partial<CertificateOverrides> = {}) =>
	({ v: 1, baseActType: "JURAT", fields, acknowledged: [], ...extra }) as CertificateOverrides

const codes = (
	fields: Record<string, string>,
	extra: Partial<CertificateOverrides> = {},
	ctx = CTX
) =>
	validateCertificateFields(cert(fields, extra), ctx).issues.map(issue => [
		issue.code,
		issue.fieldKey,
	])

const WORDING = "BEFORE ME, on {{date}}, the persons named below acknowledged this instrument."

describe("T-015b certificate fields: tiers", () => {
	it("has 12 record-backed and 13 editable keys here (18 E with the five signer fields)", () => {
		const keys = CERTIFICATE_FIELD_SPECS.filter(spec => !spec.key.includes("*"))
		expect(keys.filter(spec => spec.tier === "record")).toHaveLength(12)
		expect(keys.filter(spec => spec.tier === "editable")).toHaveLength(13)
	})

	it("mirrors the render input's act list", () => {
		expect([...CERTIFICATE_ACT_TYPES]).toEqual([...NOTARIAL_RENDER_ACTS])
	})

	it("no Notarial Book key is correctable", () => {
		expect(CERTIFICATE_FIELD_SPECS.some(spec => spec.key.startsWith("enb."))).toBe(false)
	})
})

describe("validateCertificateFields", () => {
	it.each([
		"enb.docNo",
		"enb.pageNo",
		"enb.book",
		"enb.series",
		"enb.display",
		"notarizedAt",
		"verifyUrl",
		"title",
		"enp.signatureImage",
	])("refuses the locked key %s with FIELD_LOCKED", key => {
		expect(codes({ [key]: "1" })).toEqual([["FIELD_LOCKED", key]])
	})

	it("act type: allowed targets, never CTC either way, and only on layout v7+", () => {
		expect(codes({ actType: "ACKNOWLEDGMENT" })).toEqual([])
		expect(codes({ actType: "COPY_CERTIFICATION" })).toEqual([["ACT_TYPE_NOT_ALLOWED", "actType"]])
		expect(
			codes(
				{ actType: "JURAT" },
				{ baseActType: "COPY_CERTIFICATION" },
				{
					...CTX,
					baseActType: "COPY_CERTIFICATION",
					baseValues: { actType: "COPY_CERTIFICATION" },
				}
			)
		).toEqual([["ACT_TYPE_NOT_ALLOWED", "actType"]])
		const old = validateCertificateFields(cert({ actType: "OATH" }), { ...CTX, layoutVersion: 6 })
		expect(old.issues[0]?.code).toBe("ACT_TYPE_NOT_ALLOWED")
		expect(old.issues[0]?.message).toContain("prints only the jurat wording")
	})

	it("keeps custom wording equal to the base's on an act switch (keep my custom wording)", () => {
		const ctx = { ...CTX, baseValues: { ...CTX.baseValues, "clause.text": WORDING } }
		const kept = validateCertificateFields(
			cert({ "actType": "OATH", "clause.text": WORDING }, { clauseForAct: "OATH" }),
			ctx
		)
		expect(kept.issues).toEqual([])
		expect(kept.normalized.fields["clause.text"]).toBe(WORDING)
		const unchanged = validateCertificateFields(cert({ "clause.text": WORDING }), ctx)
		expect(unchanged.normalized.fields).toEqual({})
	})

	it("a replayed draft for another base act is refused", () => {
		expect(codes({}, { baseActType: "OATH" })[0]).toEqual(["ACT_TYPE_NOT_ALLOWED", "actType"])
	})

	it("clause wording: length, tokens, act, WinAnsi", () => {
		expect(codes({ "clause.text": WORDING }, { clauseForAct: "JURAT" })).toEqual([])
		expect(codes({ "clause.text": "Too short {{date}}" }, { clauseForAct: "JURAT" })).toEqual([
			["INVALID_VALUE", "clause.text"],
		])
		expect(codes({ "clause.text": "x".repeat(1501) }, { clauseForAct: "JURAT" })).toEqual([
			["INVALID_VALUE", "clause.text"],
		])
		expect(
			codes({ "clause.text": WORDING.replace("{{date}}", "the day") }, { clauseForAct: "JURAT" })
		).toEqual([["CLAUSE_TOKEN_MISSING", "clause.text"]])
		expect(codes({ "clause.text": `${WORDING} {{pages}}` }, { clauseForAct: "JURAT" })).toEqual([
			["CLAUSE_TOKEN_UNKNOWN", "clause.text"],
		])
		expect(
			codes(
				{ "actType": "ACKNOWLEDGMENT", "clause.text": `${WORDING} {{pages}} pages` },
				{ clauseForAct: "ACKNOWLEDGMENT" }
			)
		).toEqual([])
		expect(codes({ "clause.text": `${WORDING} {{name}}` }, { clauseForAct: "JURAT" })).toEqual([
			["CLAUSE_TOKEN_UNKNOWN", "clause.text"],
		])
		expect(codes({ "clause.text": `${WORDING} ✓` }, { clauseForAct: "JURAT" })).toEqual([
			["UNSUPPORTED_CHARACTERS", "clause.text"],
		])
	})

	it("clause wording for another act is CLAUSE_ACT_MISMATCH", () => {
		expect(codes({ "actType": "OATH", "clause.text": WORDING }, { clauseForAct: "JURAT" })).toEqual(
			[["CLAUSE_ACT_MISMATCH", "clause.text"]]
		)
		expect(codes({ "clause.text": WORDING })).toEqual([["CLAUSE_ACT_MISMATCH", "clause.text"]])
	})

	it("collapses line breaks into one paragraph and drops values equal to the base", () => {
		const { normalized } = validateCertificateFields(
			cert(
				{
					"clause.text": `BEFORE ME,\n\non {{date}},   the persons named below acknowledged this instrument.`,
					"enp.fullName": "  MARIA L SANTOS ",
				},
				{ clauseForAct: "JURAT", acknowledged: ["enp.fullName"] }
			),
			CTX
		)
		expect(normalized.fields).toEqual({ "clause.text": WORDING })
		expect(normalized.acknowledged).toEqual([])
	})

	it.each([
		["enp.fullName", "", "INVALID_VALUE"],
		["enp.fullName", "A", "INVALID_VALUE"],
		["enp.fullName", "x".repeat(81), "INVALID_VALUE"],
		["enp.rollNumber", "", "INVALID_VALUE"],
		["enp.rollNumber", "12 34", "INVALID_VALUE"],
		["enp.rollNumber", "x".repeat(21), "INVALID_VALUE"],
		["enp.commissionNumber", "x".repeat(31), "INVALID_VALUE"],
		["enp.ptrNumber", "x".repeat(31), "INVALID_VALUE"],
		["enp.ibpNumber", "x".repeat(31), "INVALID_VALUE"],
		["enp.ptrPlace", "x".repeat(81), "INVALID_VALUE"],
		["enp.ibpChapter", "x".repeat(81), "INVALID_VALUE"],
		["enp.ulasCompliance", "x".repeat(81), "INVALID_VALUE"],
		["enp.email", "not-an-email", "INVALID_VALUE"],
		["enp.email", `${"x".repeat(116)}@a.ph`, "INVALID_VALUE"],
		["enp.businessAddress", "x".repeat(201), "INVALID_VALUE"],
		["enp.mcleComplianceNumber", "x".repeat(41), "INVALID_VALUE"],
		["enp.ibpDate", "x".repeat(31), "INVALID_VALUE"],
		["enp.commissionValidUntil", "2026-02-30", "INVALID_VALUE"],
		["enp.ptrDate", "1949-12-31", "INVALID_VALUE"],
		["enp.mcleComplianceDate", "2037-01-01", "INVALID_VALUE"],
		["session.mode", "XEN", "INVALID_VALUE"],
		["session.ipLocation", "x".repeat(121), "INVALID_VALUE"],
		["edst.status", "PENDING", "INVALID_VALUE"],
		["edst.reference", "x".repeat(41), "INVALID_VALUE"],
		["edst.amount", "30.00", "INVALID_VALUE"],
		["edst.stamps.1.amount", "PHP 30", "INVALID_VALUE"],
		["edst.stamps.2.amount", "PHP 30.00", "FIELD_LOCKED"],
		["edst.dsCode", "ds101", "INVALID_VALUE"],
		["edst.stamps.0.dsCode", "D101", "INVALID_VALUE"],
		["edst.paidAt", "2026-11-07T00:00:00.000Z", "INVALID_VALUE"],
		["edst.paidAt", "yesterday", "INVALID_VALUE"],
		["edst.docType", "x".repeat(81), "INVALID_VALUE"],
		["enp.ptrPlace", "Makati\u0007", "UNSUPPORTED_CHARACTERS"],
		["enp.ptrPlace", "Makati 北", "UNSUPPORTED_CHARACTERS"],
	])("%s = %j is %s", (key, value, code) => {
		expect(codes({ [key]: value })).toEqual([[code, key]])
	})

	it.each([
		["enp.fullName", "MARIA L. SANTOS"],
		["enp.rollNumber", "71243-A/2"],
		["enp.commissionValidUntil", "2028-12-31"],
		["enp.ibpDate", "Jan. 2026"],
		["enp.email", "maria@notario.example"],
		["enp.ulasCompliance", ""],
		["enp.ptrPlace", "Parañaque City"],
		["session.mode", "IEN"],
		["edst.status", "EXEMPT"],
		["edst.amount", "PHP 1234567.00"],
		["edst.stamps.1.dsCode", "DS1011"],
		["edst.paidAt", "2026-11-05T12:00:00.000Z"],
		["session.ipLocation", "Pasig City, Metro Manila, Philippines"],
	])("%s = %j is accepted", (key, value) => {
		expect(codes({ [key]: value })).toEqual([])
	})

	it("acknowledged may only list record-backed keys present in fields", () => {
		expect(codes({ "enp.ptrPlace": "Makati City" }, { acknowledged: ["enp.ptrPlace"] })).toEqual([
			["FIELD_LOCKED", "enp.ptrPlace"],
		])
		expect(codes({}, { acknowledged: ["enp.fullName"] })).toEqual([
			["FIELD_LOCKED", "enp.fullName"],
		])
		const ok = validateCertificateFields(
			cert({ "enp.fullName": "MARIA L. SANTOS" }, { acknowledged: ["enp.fullName"] }),
			CTX
		)
		expect(ok.issues).toEqual([])
		expect(ok.normalized.acknowledged).toEqual(["enp.fullName"])
	})
})

describe("overrides and schema compatibility", () => {
	it("T-015 overrides without certificate still parse; certificate.v must be 1", () => {
		expect(RevisionOverridesSchema.safeParse({}).success).toBe(true)
		expect(
			RevisionOverridesSchema.safeParse({ certificate: { v: 1, baseActType: "JURAT" } }).success
		).toBe(true)
		expect(
			RevisionOverridesSchema.safeParse({ certificate: { v: 2, baseActType: "JURAT" } }).success
		).toBe(false)
		expect(
			CertificateOverridesSchema.safeParse({ v: 1, baseActType: "JURAT", extra: true }).success
		).toBe(false)
	})

	it("lists the new error codes, including CERTIFICATE_UNRENDERABLE, and no ENB_NUMBER_TAKEN", () => {
		for (const code of [
			"CERTIFICATE_UNRENDERABLE",
			"FIELD_LOCKED",
			"ACK_REQUIRED",
			"ENP_IDENTITY_CHANGE",
			"ACT_TYPE_NOT_ALLOWED",
			"CLAUSE_ACT_MISMATCH",
			"CLAUSE_TOKEN_MISSING",
			"CLAUSE_TOKEN_UNKNOWN",
			"INVALID_VALUE",
			"UNSUPPORTED_CHARACTERS",
		]) {
			expect(NOTARIZED_REVISION_ERROR_CODES).toContain(code)
		}
		// L-3: every validator code reaches the client as `data.code`.
		for (const code of CERTIFICATE_ERROR_CODES) {
			expect(NOTARIZED_REVISION_ERROR_CODES as readonly string[]).toContain(code)
		}
		expect(NOTARIZED_REVISION_ERROR_CODES as readonly string[]).not.toContain("ENB_NUMBER_TAKEN")
	})

	it("warnings carry RECORD_MISMATCH with a field key and record", () => {
		expect(
			RevisionWarningSchema.parse({
				code: "RECORD_MISMATCH",
				message: "m",
				fieldKey: "actType",
				record: "enb",
				recordValue: "JURAT",
			}).fieldKey
		).toBe("actType")
	})

	it("party-facing names are labels only, deduplicated and in printed order", () => {
		expect(
			certificateFieldNamesForParties([
				"enp.fullName",
				"edst.stamps.1.amount",
				"clause.text",
				"actType",
				"edst.amount",
			])
		).toEqual(["Act type", "Notarial wording", "ENP name", "eDST amount"])
		expect(certificateFieldSpec("edst.stamps.3.dsCode")?.label).toBe("eDST ATC")
	})
})

describe("diff hash parity", () => {
	const load = (name: string) =>
		JSON.parse(readFileSync(join(__dirname, name), "utf8")) as {
			diff: unknown
			canonical: string
			sha256: string
		}

	it("the T-015 fixture is unchanged", () => {
		const fixture = load("revision-diff-hash.fixture.json")
		expect(fixture.sha256).toBe("fb2ee3ea1bbb27c3e32cc5f8a5b7e84d3001eaf9390f5639af9a0e062e207a69")
		const diff = RevisionDiffSchema.parse(fixture.diff)
		expect(diff.certificate).toBeUndefined()
		expect(canonicalRevisionDiffJson(diff)).toBe(fixture.canonical)
	})

	it("the certificate fixture (act switch, wording, C/E/F, records, ticks, system rows) matches", () => {
		const fixture = load("revision-diff-hash-certificate.fixture.json")
		const diff = RevisionDiffSchema.parse(fixture.diff)
		expect(canonicalRevisionDiffJson(diff)).toBe(fixture.canonical)
		expect(createHash("sha256").update(fixture.canonical).digest("hex")).toBe(fixture.sha256)
	})
})

describe("certificateCorrectedLine (D5)", () => {
	it("names only, in printed order, one final period", () => {
		expect(certificateCorrectedLine(["enp.fullName", "actType", "clause.text"])).toBe(
			"Certificate details corrected: Act type, Notarial wording, ENP name."
		)
		expect(certificateCorrectedLine(["enp.ptrNumber"])).toBe("Certificate details corrected: PTR No.")
		expect(certificateCorrectedLine([])).toBeNull()
		expect(certificateCorrectedLine(["enb.docNo"])).toBeNull()
	})
})

describe("L-1 eDST stamp keys", () => {
	it("accepts 0-99 without a leading zero", () => {
		for (const key of [
			"edst.stamps.0.amount",
			"edst.stamps.9.dsCode",
			"edst.stamps.10.amount",
			"edst.stamps.99.amount",
		]) {
			expect(CERTIFICATE_STAMP_KEY.test(key)).toBe(true)
		}
		for (const key of [
			"edst.stamps.00.amount",
			"edst.stamps.01.amount",
			"edst.stamps.100.amount",
			"edst.stamps.-1.amount",
		]) {
			expect(CERTIFICATE_STAMP_KEY.test(key)).toBe(false)
			expect(certificateFieldSpec(key)).toBeNull()
		}
		expect(codes({ "edst.stamps.01.amount": "PHP 31.00" })).toEqual([
			["FIELD_LOCKED", "edst.stamps.01.amount"],
		])
	})

	it("refuses edst.amount together with a stamp amount", () => {
		expect(codes({ "edst.amount": "PHP 31.00", "edst.stamps.1.amount": "PHP 32.00" })).toEqual([
			["INVALID_VALUE", "edst.amount"],
		])
		expect(codes({ "edst.amount": "PHP 31.00", "edst.stamps.1.dsCode": "DS102" })).toEqual([])
	})

	it("normalizes keys into printed order (deterministic)", () => {
		const a = validateCertificateFields(
			cert(
				{ "edst.stamps.1.dsCode": "DS102", "actType": "OATH", "edst.stamps.0.amount": "PHP 31.00" },
				{ acknowledged: [] }
			),
			CTX
		).normalized
		const b = validateCertificateFields(
			cert({
				"edst.stamps.0.amount": "PHP 31.00",
				"actType": "OATH",
				"edst.stamps.1.dsCode": "DS102",
			}),
			CTX
		).normalized
		expect(Object.keys(a.fields)).toEqual([
			"actType",
			"edst.stamps.0.amount",
			"edst.stamps.1.dsCode",
		])
		expect(JSON.stringify(a)).toBe(JSON.stringify(b))
	})
})

describe("L-7 field names from the diff", () => {
	it("reads diff.certificate keys; anything else yields none", () => {
		const diff = { certificate: [{ key: "enp.ptrNumber" }, { key: "actType" }] }
		expect(certificateKeysFromDiff(diff)).toEqual(["enp.ptrNumber", "actType"])
		expect(certificateCorrectedLineFromDiff(diff)).toBe(
			"Certificate details corrected: Act type, PTR No."
		)
		expect(certificateKeysFromDiff(null)).toEqual([])
		expect(certificateKeysFromDiff({ certificate: "x" })).toEqual([])
		expect(certificateCorrectedLineFromDiff({ affiants: [] })).toBeNull()
	})
})
