import { isDeepStrictEqual } from "node:util"

import {
	actSwitchRefusal,
	CERTIFICATE_ACT_LABELS,
	CERTIFICATE_FIELD_SPECS,
	CERTIFICATE_STAMP_KEY,
	certificateFieldLabel,
	certificateFieldOrder,
	certificateFieldSpec,
	CLAUSE_MIN_PRINT_SIZE,
	CLAUSE_TEXT_KEYS,
	CLAUSE_TOKEN_DATE,
	CLAUSE_WARN_PRINT_SIZE,
	SWITCHABLE_ACT_TYPES,
	type CertificateActType,
	type CertificateEditorField,
	type CertificateOverrides,
	type CertificateRecord,
	type RevisionCertificateDiffEntry,
	type RevisionDiff,
	type RevisionWarning,
} from "@repo/contracts"
import {
	assertNotaryTextFitsV11,
	CERTIFICATE_REFERENCE_LAYOUT_VERSION,
	certificateLayout,
	clauseKeyForAct,
	formatManilaSwornDate,
	juratSnapshotFromNotarialRenderInput,
	measureClauseFit,
	measureNotaryDetailsV11,
	NotarialRenderError,
	resolvedCertificateValues,
	type CertificateLayout,
} from "@repo/notarial-pdf"
import {
	certificateClause,
	NOTARIAL_ACT_INFO,
	type CertificateClauseKey,
} from "@repo/qsign-contracts/jurat-layout"
import {
	NotarialRenderInputSchema,
	type NotarialRenderInput,
} from "@repo/qsign-contracts/notarial-render"

import { mapRegistryActTypeToSc } from "@/services/sc-registry/supreme-court-client"

/**
 * T-015b: certificate details on a corrected copy (addendum v4 §3.2-§3.7).
 *
 * The override map (`overrides.certificate`) is applied on top of the base snapshot. There is
 * no `enb.*` setter: the Notarial Book entry always prints exactly as sealed (Ken D7), and
 * {@link applyCertificateOverrides} asserts it. No source record is ever written here.
 */

const TEXT_KEYS = [
	"enp.fullName",
	"enp.rollNumber",
	"enp.commissionNumber",
	"enp.commissionValidUntil",
	"enp.ptrNumber",
	"enp.ptrDate",
	"enp.ptrPlace",
	"enp.ibpNumber",
	"enp.ibpDate",
	"enp.ibpChapter",
	"enp.email",
	"enp.businessAddress",
	"enp.mcleComplianceNumber",
	"enp.mcleComplianceDate",
] as const

type EnpTextField = (typeof TEXT_KEYS)[number] extends `enp.${infer F}` ? F : never

/** The ENB entry changed after applying overrides: never expected (no enb setter exists). */
export class CertificateEnbChangedError extends Error {
	constructor() {
		super("The Notarial Book entry of a corrected copy must equal the original's.")
	}
}

/** Custom wording for the act, as the editor shows it: the locked date back as `{{date}}`. */
export function clauseTextValue(input: NotarialRenderInput): string {
	if (input.actType === "COPY_CERTIFICATION") return ""
	const text = input.clauseText?.[CLAUSE_TEXT_KEYS[input.actType]] ?? ""
	if (!text) return ""
	return text.split(formatManilaSwornDate(input.notarizedAt)).join(CLAUSE_TOKEN_DATE)
}

/** Every correctable certificate value of a render input, as strings keyed like the overrides. */
export function certificateValuesOf(input: NotarialRenderInput): Record<string, string> {
	const values: Record<string, string> = {
		"actType": input.actType,
		"clause.text": clauseTextValue(input),
		"session.mode": input.mode,
		"edst.status": input.edst.status,
		"edst.reference": input.edst.reference ?? "",
		"edst.amount": input.edst.amount ?? "",
		"edst.paidAt": input.edst.paidAt ? input.edst.paidAt.toISOString() : "",
		"edst.dsCode": input.edst.dsCode ?? "",
		"edst.docType": input.edst.docType ?? "",
		"session.ipLocation": input.ipLocation ?? "",
		"enp.ulasCompliance": input.enp.ulasCompliance ?? "",
	}
	for (const key of TEXT_KEYS) {
		values[key] = input.enp[key.slice(4) as EnpTextField] ?? ""
	}
	;(input.edst.stamps ?? []).forEach((stamp, index) => {
		values[`edst.stamps.${index}.amount`] = stamp.amount ?? ""
		values[`edst.stamps.${index}.dsCode`] = stamp.dsCode ?? ""
	})
	return values
}

const nullable = (value: string) => (value === "" ? null : value)

/**
 * Apply `overrides.certificate` to a render input (§3.2). Table-driven setters; `actType` and
 * `clause.text` re-key the wording for the effective act with `{{date}}` filled from the locked
 * notarization date (`{{pages}}` is filled by the renderer). eDST scalar edits mirror into the
 * single stamp. The ENB block is never touched and is asserted unchanged.
 */
export function applyCertificateOverrides(
	input: NotarialRenderInput,
	certificate: CertificateOverrides | undefined
): NotarialRenderInput {
	const fields = certificate?.fields ?? {}
	if (Object.keys(fields).length === 0) return input
	const next: NotarialRenderInput = {
		...input,
		enp: { ...input.enp },
		enb: input.enb,
		edst: {
			...input.edst,
			...(input.edst.stamps ? { stamps: input.edst.stamps.map(stamp => ({ ...stamp })) } : {}),
		},
	}
	const singleStamp = next.edst.stamps?.length === 1 ? next.edst.stamps[0] : undefined
	// Printed order (deterministic whatever order the JSON stored the keys in).
	const ordered = Object.entries(fields).sort(
		([a], [b]) => certificateFieldOrder(a) - certificateFieldOrder(b) || a.localeCompare(b)
	)
	for (const [key, value] of ordered) {
		if (!certificateFieldSpec(key)) continue
		if (key.startsWith("enp.")) {
			const field = key.slice(4)
			if (field === "ulasCompliance") next.enp.ulasCompliance = nullable(value)
			else next.enp[field as EnpTextField] = value
			continue
		}
		const stamp = CERTIFICATE_STAMP_KEY.exec(key)
		if (stamp) {
			const target = next.edst.stamps?.[Number(stamp[1])]
			if (target) target[stamp[2] as "amount" | "dsCode"] = nullable(value)
			continue
		}
		switch (key) {
			case "actType":
				next.actType = value as NotarialRenderInput["actType"]
				break
			case "session.mode":
				next.mode = value as NotarialRenderInput["mode"]
				break
			case "session.ipLocation":
				next.ipLocation = nullable(value)
				break
			case "edst.status":
				next.edst.status = value as NotarialRenderInput["edst"]["status"]
				break
			case "edst.reference":
				next.edst.reference = nullable(value)
				break
			case "edst.docType":
				next.edst.docType = nullable(value)
				break
			case "edst.paidAt":
				next.edst.paidAt = value ? new Date(value) : null
				break
			case "edst.amount":
				next.edst.amount = nullable(value)
				if (singleStamp) singleStamp.amount = nullable(value)
				break
			case "edst.dsCode":
				next.edst.dsCode = nullable(value)
				if (singleStamp) singleStamp.dsCode = nullable(value)
				break
		}
	}
	const actChanged = next.actType !== input.actType
	if ("clause.text" in fields || actChanged) {
		const text = fields["clause.text"]
		if (next.actType === "COPY_CERTIFICATION") {
			// Never reachable through validation (CTC can't be switched); keep its wording as is.
		} else if (text) {
			next.clauseText = {
				[CLAUSE_TEXT_KEYS[next.actType]]: text
					.split(CLAUSE_TOKEN_DATE)
					.join(formatManilaSwornDate(next.notarizedAt)),
			}
		} else {
			// Standard wording for the effective act (also clears wording kept for a former act).
			delete next.clauseText
		}
	}
	if (!isDeepStrictEqual(next.enb, input.enb)) throw new CertificateEnbChangedError()
	const parsed = NotarialRenderInputSchema.parse(next)
	if (!isDeepStrictEqual(parsed.enb, input.enb)) throw new CertificateEnbChangedError()
	return parsed
}

// ------------------------------------------------------------------ records

/** SC category → render act (`mapRegistryActTypeToSc` categories). */
const SC_CATEGORY_ACT: Record<string, CertificateActType> = {
	"jurats": "JURAT",
	"acknowledgments": "ACKNOWLEDGMENT",
	"oaths and affirmations": "OATH",
	"signature witnessing": "SIGNATURE_WITNESSING",
	"copy certifications": "COPY_CERTIFICATION",
}

const ACT_SC_CATEGORY: Record<CertificateActType, string> = {
	JURAT: "jurats",
	ACKNOWLEDGMENT: "acknowledgments",
	OATH: "oaths and affirmations",
	SIGNATURE_WITNESSING: "signature witnessing",
	COPY_CERTIFICATION: "copy certifications",
}

/** The act a `registry_acts.act_type` stands for (through its SC category), or null. */
export function registryActTypeToAct(
	actType: string | null | undefined
): CertificateActType | null {
	if (!actType?.trim()) return null
	return SC_CATEGORY_ACT[mapRegistryActTypeToSc(actType)] ?? null
}

/** Whether printing `act` differs from the Notarial Book / SC record act. */
export function actDiffersFromRecord(
	act: CertificateActType,
	registryActType: string | null
): boolean {
	if (!registryActType?.trim()) return false
	return ACT_SC_CATEGORY[act] !== mapRegistryActTypeToSc(registryActType)
}

export type CertificateRecords = {
	/** `registry_acts.act_type`, raw. */
	registryActType: string | null
	/** `registry_acts.title` (E6 is compared with it). */
	registryTitle: string | null
	scSynced: boolean
	/** ENP profile values (C1-C3), null when the profile is missing. */
	enpProfile: { fullName: string; rollNumber: string; commissionNumber: string } | null
	/**
	 * Values the session, eDST receipt and session-audit records produced at seal: the root
	 * (original) snapshot's C16, E1-E5 and F2. Those records are what the seal read.
	 */
	sealRecord: Record<string, string>
}

/** The official records a field is compared with (empty for editable fields). */
export function certificateRecordsFor(
	key: string,
	records: CertificateRecords
): Array<{ record: CertificateRecord; value: string }> {
	const spec = certificateFieldSpec(key)
	if (!spec || spec.tier !== "record") return []
	switch (spec.record) {
		case "enb": {
			const act = registryActTypeToAct(records.registryActType)
			if (!act) return []
			return [
				{ record: "enb", value: act },
				...(records.scSynced ? [{ record: "sc" as const, value: act }] : []),
			]
		}
		case "template":
			return [{ record: "template", value: "" }]
		case "enp_profile": {
			if (!records.enpProfile) return []
			const value =
				key === "enp.fullName"
					? records.enpProfile.fullName
					: key === "enp.rollNumber"
						? records.enpProfile.rollNumber
						: records.enpProfile.commissionNumber
			return [{ record: "enp_profile", value }]
		}
		default: {
			const value = records.sealRecord[key]
			return value === undefined ? [] : [{ record: spec.record!, value }]
		}
	}
}

/** Whether `value` differs from the record(s) of `key` (the confirm tick is then required). */
export function differsFromRecord(
	key: string,
	value: string,
	records: CertificateRecords
): boolean {
	if (key === "actType") {
		return actDiffersFromRecord(value as CertificateActType, records.registryActType)
	}
	if (key === "clause.text") return value !== ""
	if (key === "enp.fullName") {
		const record = records.enpProfile?.fullName
		return record !== undefined && record.trim().toUpperCase() !== value.trim().toUpperCase()
	}
	const found = certificateRecordsFor(key, records)
	return found.length > 0 && found.some(entry => entry.value !== value)
}

/**
 * Keys whose change always needs the confirm tick (techlead, L-5): an act switch (A1) and the ENP
 * identity (C1–C3), even with no ENB act or ENP profile to compare with, or when the new value
 * happens to match the record.
 */
export const ALWAYS_CONFIRM_KEYS: readonly string[] = [
	"actType",
	"enp.fullName",
	"enp.rollNumber",
	"enp.commissionNumber",
]

/** Whether a changed record-backed key needs the confirm tick. */
export function needsConfirmation(
	key: string,
	value: string,
	records: CertificateRecords
): boolean {
	return ALWAYS_CONFIRM_KEYS.includes(key) || differsFromRecord(key, value, records)
}

/** Changed record-backed keys that still need the admin's confirm tick (`ACK_REQUIRED`). */
export function missingAcknowledgments(
	certificate: CertificateOverrides | undefined,
	records: CertificateRecords
): string[] {
	if (!certificate) return []
	return Object.entries(certificate.fields)
		.filter(([key, value]) => {
			const spec = certificateFieldSpec(key)
			return spec?.tier === "record" && needsConfirmation(key, value, records)
		})
		.map(([key]) => key)
		.filter(key => !certificate.acknowledged.includes(key))
		.sort((a, b) => certificateFieldOrder(a) - certificateFieldOrder(b))
}

// ------------------------------------------------------------------ diff

/**
 * `diff.certificate` (spec order, then stamp index) plus the derived act-switch rows for
 * `diff.system`. Values are the base and draft strings; records are what each R row differs
 * from; `acknowledged` reflects the draft's ticks.
 */
export function computeCertificateDiff(input: {
	base: NotarialRenderInput
	certificate: CertificateOverrides | undefined
	records: CertificateRecords
	sealCardPages: number
}): { certificate: RevisionCertificateDiffEntry[]; system: RevisionDiff["system"] } {
	const fields = input.certificate?.fields ?? {}
	const before = certificateValuesOf(input.base)
	const entries: RevisionCertificateDiffEntry[] = []
	for (const [key, after] of Object.entries(fields)) {
		const spec = certificateFieldSpec(key)
		if (!spec) continue
		const was = before[key] ?? ""
		if (was === after) continue
		const records = certificateRecordsFor(key, input.records)
		entries.push({
			key,
			section: spec.section,
			label: certificateFieldLabel(key),
			tier: spec.tier,
			before: was,
			after,
			...(records.length > 0 ? { records } : {}),
			...(spec.tier === "record"
				? { acknowledged: input.certificate?.acknowledged.includes(key) ?? false }
				: {}),
			...((key === "enp.fullName" || key === "enp.rollNumber") && input.sealCardPages > 0
				? { sealCardPages: input.sealCardPages }
				: {}),
		})
	}
	entries.sort((a, b) => certificateFieldOrder(a.key) - certificateFieldOrder(b.key))

	const system: RevisionDiff["system"] = []
	const fromAct = input.base.actType
	const toAct = (fields.actType as CertificateActType | undefined) ?? fromAct
	const clauseChanged = "clause.text" in fields && fields["clause.text"] !== before["clause.text"]
	if (toAct !== fromAct) {
		system.push({ field: "certificate.title", before: fromAct, after: toAct })
	}
	if (toAct !== fromAct || clauseChanged) {
		const custom =
			(fields["clause.text"] ?? (toAct === fromAct ? before["clause.text"] : "")) !== ""
		system.push({
			field: "certificate.clauseTemplate",
			before: before["clause.text"] ? "custom" : fromAct,
			after: custom ? "custom" : toAct,
		})
	}
	const hadPages = fromAct === "ACKNOWLEDGMENT"
	const hasPages = toAct === "ACKNOWLEDGMENT"
	if (hadPages !== hasPages) {
		system.push({
			field: "certificate.pageCountLine",
			before: hadPages ? "present" : "absent",
			after: hasPages ? "present" : "absent",
		})
	}
	return { certificate: entries, system }
}

/**
 * `scMetadataMismatch` (A1/A2 only) for the audit: what a synced act's SC record no longer
 * matches, read from the copy being published (effective input) against the registry act, not
 * from the diff, so wording kept from an earlier correction still counts.
 */
export function scMetadataMismatch(
	effective: NotarialRenderInput,
	records: Pick<CertificateRecords, "scSynced" | "registryActType">
): Array<"actType" | "clause.text"> {
	if (!records.scSynced || effective.actType === "COPY_CERTIFICATION") return []
	const out: Array<"actType" | "clause.text"> = []
	if (actDiffersFromRecord(effective.actType, records.registryActType)) out.push("actType")
	if (clauseTextValue(effective) !== "") out.push("clause.text")
	return out
}

/**
 * Derived "SC record differs" for the admin list/detail (no migration): the act is synced and
 * the current copy prints another act than the record, or custom wording.
 */
export function scRecordDiffers(input: {
	current: NotarialRenderInput | null
	registryActType: string | null
	scSynced: boolean
}): {
	recordActType: string
	copyActType: string
	actTypeDiffers: boolean
	clauseCustom: boolean
} | null {
	if (!input.scSynced || !input.current || input.current.actType === "COPY_CERTIFICATION")
		return null
	const actTypeDiffers = actDiffersFromRecord(input.current.actType, input.registryActType)
	const clauseCustom = clauseTextValue(input.current) !== ""
	if (!actTypeDiffers && !clauseCustom) return null
	const recordAct = registryActTypeToAct(input.registryActType)
	return {
		recordActType: recordAct ? CERTIFICATE_ACT_LABELS[recordAct] : (input.registryActType ?? ""),
		copyActType: CERTIFICATE_ACT_LABELS[input.current.actType],
		actTypeDiffers,
		clauseCustom,
	}
}

// ------------------------------------------------------------------ warnings

const RECORD_NAMES: Record<CertificateRecord, string> = {
	enb: "the Notarial Book",
	sc: "the Supreme Court record",
	template: "the standard wording",
	enp_profile: "the ENP's profile",
	session: "the session record",
	edst_receipt: "the BIR eDST receipt",
	session_audit: "the session audit",
	edst_expectation: "the act's eDST expectation",
}

function displayValue(key: string, value: string): string {
	if (key === "actType" && value in CERTIFICATE_ACT_LABELS) {
		return CERTIFICATE_ACT_LABELS[value as CertificateActType]
	}
	return value || "blank"
}

/**
 * `recordMismatchWarnings` (§3.6): one RECORD_MISMATCH per changed field that now differs from
 * its record, the E6-vs-ENB-title note and the eDST expectation of the effective act.
 */
export function recordMismatchWarnings(input: {
	certificate: CertificateOverrides | undefined
	effective: NotarialRenderInput
	records: CertificateRecords
}): RevisionWarning[] {
	const warnings: RevisionWarning[] = []
	const fields = input.certificate?.fields ?? {}
	for (const [key, value] of Object.entries(fields)) {
		const spec = certificateFieldSpec(key)
		if (!spec) continue
		if (key === "edst.docType") {
			const title = input.records.registryTitle?.trim()
			if (title && value && title !== value) {
				warnings.push({
					code: "RECORD_MISMATCH",
					fieldKey: key,
					record: "enb",
					recordValue: title,
					message: `Differs from the Notarial Book title (${title}). The Notarial Book is not changed.`,
				})
			}
			continue
		}
		if (spec.tier !== "record" || !differsFromRecord(key, value, input.records)) continue
		const records = certificateRecordsFor(key, input.records)
		const first = records[0]
		let message: string
		if (key === "actType") {
			const act = displayValue(key, first?.value ?? "")
			message = input.records.scSynced
				? `Differs from the Notarial Book and Supreme Court record (${act}). The Notarial Book and Supreme Court will still say ${act}.`
				: `Differs from the Notarial Book (${act}). The Notarial Book will still say ${act}.`
		} else if (key === "clause.text") {
			const act = CERTIFICATE_ACT_LABELS[input.effective.actType]
			message = `Replaces the standard ${act} wording. Make sure the wording is legally correct for this act.${
				input.records.scSynced ? " The Supreme Court record still lists the standard act." : ""
			}`
		} else {
			const names = records.map(entry => RECORD_NAMES[entry.record]).join(" and ")
			message = `Differs from ${names} (${displayValue(key, first?.value ?? "")}). ${
				names.charAt(0).toUpperCase() + names.slice(1)
			} is not changed.`
		}
		warnings.push({
			code: "RECORD_MISMATCH",
			fieldKey: key,
			message,
			...(first ? { record: first.record, recordValue: first.value } : {}),
		})
	}
	const act = input.effective.actType
	const expected =
		NOTARIAL_ACT_INFO[clauseKeyForAct(act) as keyof typeof NOTARIAL_ACT_INFO].edstExpected
	const status = input.effective.edst.status
	if (
		("actType" in fields || "edst.status" in fields) &&
		((expected && status === "NOT_PAID") || (!expected && status === "PAID"))
	) {
		warnings.push({
			code: "RECORD_MISMATCH",
			fieldKey: "edst.status",
			record: "edst_expectation",
			recordValue: expected ? "expected" : "not expected",
			message: expected
				? `${CERTIFICATE_ACT_LABELS[act]}s usually require eDST; this document shows eDST: Not paid.`
				: `${CERTIFICATE_ACT_LABELS[act]}s don't usually carry eDST; this document shows eDST: Paid.`,
		})
	}
	return warnings
}

// ------------------------------------------------------------------ fit

const DETAIL_ROW_KEYS: string[][] = [
	["enp.commissionNumber"],
	["enp.commissionValidUntil"],
	["enp.ptrNumber", "enp.ptrDate", "enp.ptrPlace"],
	["enp.ibpNumber", "enp.ibpDate", "enp.ibpChapter"],
	["enp.email"],
	["enp.businessAddress"],
	["enp.mcleComplianceNumber", "enp.mcleComplianceDate"],
	["enp.ulasCompliance"],
	["session.mode"],
]

export function certificateLayoutForInput(
	input: NotarialRenderInput,
	layoutVersion: number
): CertificateLayout {
	return certificateLayout(
		layoutVersion,
		input.affiants.length,
		clauseKeyForAct(input.actType) as CertificateClauseKey
	)
}

export type CertificateFitFinding = { warning: RevisionWarning; blocking: boolean }

function finding(warning: RevisionWarning, blocking: boolean): CertificateFitFinding {
	return { warning: { ...warning, blocking }, blocking }
}

/**
 * Fit checks for changed certificate values (§3.3). Each finding carries the field key and
 * whether publish must refuse it (`blocking`, also on the warning so the editor can tell a
 * refusal from advice):
 * - custom wording on every clause layout (v7+): below 10 pt warns; below 9 pt, past the
 *   painter's 6 pt floor, or on a layout with no clause rect refuses (CERTIFICATE_UNRENDERABLE);
 * - v11 only: ENP name/roll (CERTIFICATE_UNRENDERABLE) and Box C (rows cut with an ellipsis, or
 *   more wrapped lines than its spare room; TEXT_OVERFLOW).
 */
export async function certificateFitFindings(input: {
	effective: NotarialRenderInput
	certificate: CertificateOverrides | undefined
	layoutVersion: number
}): Promise<CertificateFitFinding[]> {
	const fields = input.certificate?.fields ?? {}
	if (Object.keys(fields).length === 0) return []
	const out: CertificateFitFinding[] = []
	let layout: CertificateLayout
	try {
		layout = certificateLayoutForInput(input.effective, input.layoutVersion)
	} catch (error) {
		const message = error instanceof Error ? error.message : String(error)
		return [
			finding(
				{
					code: "CERTIFICATE_UNRENDERABLE",
					fieldKey: "actType",
					message: `The ${CERTIFICATE_ACT_LABELS[input.effective.actType]} certificate doesn't fit with ${input.effective.affiants.length} signer rows. ${message}`,
				},
				true
			),
		]
	}
	const custom = fields["clause.text"]
	if (custom) {
		const printed = custom
			.split(CLAUSE_TOKEN_DATE)
			.join(formatManilaSwornDate(input.effective.notarizedAt))
		const fit = await measureClauseFit(printed, layout, input.layoutVersion)
		if (!fit) {
			out.push(
				finding(
					{
						code: "CERTIFICATE_UNRENDERABLE",
						fieldKey: "clause.text",
						message: `This certificate layout prints the standard ${CERTIFICATE_ACT_LABELS[input.effective.actType]} wording only. Clear the custom wording.`,
					},
					true
				)
			)
		} else if (!fit.fits || fit.size < CLAUSE_MIN_PRINT_SIZE) {
			out.push(
				finding(
					{
						code: "CERTIFICATE_UNRENDERABLE",
						fieldKey: "clause.text",
						message: fit.fits
							? `Too long to fit (needs ${fit.size.toFixed(1)} pt; minimum ${CLAUSE_MIN_PRINT_SIZE} pt). Shorten the wording.`
							: "Too long to fit the clause box at any size. Shorten the wording.",
					},
					true
				)
			)
		} else if (fit.size < CLAUSE_WARN_PRINT_SIZE) {
			out.push(
				finding(
					{
						code: "TEXT_OVERFLOW",
						fieldKey: "clause.text",
						message: `Text will print small (${fit.size.toFixed(1)} pt).`,
					},
					false
				)
			)
		}
	}
	if (input.layoutVersion !== CERTIFICATE_REFERENCE_LAYOUT_VERSION) return out
	if ("enp.fullName" in fields || "enp.rollNumber" in fields) {
		try {
			assertNotaryTextFitsV11(
				{ fullName: input.effective.enp.fullName, rollNumber: input.effective.enp.rollNumber },
				layout
			)
		} catch (error) {
			if (!(error instanceof NotarialRenderError)) throw error
			out.push(
				finding(
					{
						code: "CERTIFICATE_UNRENDERABLE",
						fieldKey: "enp.fullName" in fields ? "enp.fullName" : "enp.rollNumber",
						message: "ENP name or roll number is too long to fit. Shorten it.",
					},
					true
				)
			)
		}
	}
	const detailKeys = DETAIL_ROW_KEYS.flat()
	if (detailKeys.some(key => key in fields)) {
		const values = resolvedCertificateValues(
			juratSnapshotFromNotarialRenderInput(input.effective),
			{
				verifyUrl: null,
				layout,
			}
		).notaryDetails.map(row => row.value)
		const fit = await measureNotaryDetailsV11(values, layout)
		const flagged = new Set<string>()
		for (const row of fit.truncatedRows) {
			const key = DETAIL_ROW_KEYS[row]?.find(candidate => candidate in fields)
			if (!key) continue
			flagged.add(key)
			out.push(
				finding(
					{
						code: "TEXT_OVERFLOW",
						fieldKey: key,
						message: `${certificateFieldLabel(key)} is too long to fit the notary details box. Shorten it.`,
					},
					true
				)
			)
		}
		// L-2: more wrapped lines than Box C's spare room push past its floor.
		if (fit.overflowLines > 0 && flagged.size === 0) {
			const key = detailKeys.find(candidate => candidate in fields)!
			out.push(
				finding(
					{
						code: "TEXT_OVERFLOW",
						fieldKey: key,
						message: `The notary details box is ${fit.overflowLines} line${fit.overflowLines === 1 ? "" : "s"} too long. Shorten ${certificateFieldLabel(key)} or another notary detail.`,
					},
					true
				)
			)
		}
	}
	return out
}

// ------------------------------------------------------------------ editor state

const LOCKED_REASONS = {
	date: "Notarization date can't change. It matches the Notarial Book, the Supreme Court record and the original signature.",
	pages: "Counted automatically from the corrected copy.",
	plural: "Follows the number of signers.",
	ink: "The ENP's signature can't be changed or moved.",
	enb: "Must match the Notarial Book and Supreme Court record.",
	signedOn: "Signing time can't change. It's the moment the ENP sealed the document.",
	qs: "A new QS code is issued when you publish. The old one will show as superseded.",
	commissionQr: "Generated from the roll and commission numbers above.",
	nrid: "Managed by the Supreme Court sync.",
} as const

const MONTHS = [
	"January",
	"February",
	"March",
	"April",
	"May",
	"June",
	"July",
	"August",
	"September",
	"October",
	"November",
	"December",
]

function locked(
	key: string,
	section: CertificateEditorField["section"],
	label: string,
	value: string,
	originalValue: string,
	reason: string
): CertificateEditorField {
	return {
		key,
		section,
		label,
		tier: "locked",
		kind: "text",
		original: originalValue,
		current: value,
		records: [],
		lockedReason: reason,
	}
}

/**
 * Every certificate row for the panel (§3.5), locked rows included, in printed order. Signer
 * rows stay in the T-015 affiant form; the panel shows them under Signers.
 */
export function certificateEditorFields(input: {
	base: NotarialRenderInput
	original: NotarialRenderInput
	records: CertificateRecords
	layoutVersion: number
	sealCardPages: number
	baseCode: string
	notarialRegistryId: string | null
}): CertificateEditorField[] {
	const current = certificateValuesOf(input.base)
	const original = certificateValuesOf(input.original)
	const stampCount = input.base.edst.stamps?.length ?? 0
	const editable: CertificateEditorField[] = CERTIFICATE_FIELD_SPECS.flatMap(spec => {
		const keys = spec.key.includes("*")
			? stampCount > 1
				? Array.from({ length: stampCount }, (_unused, index) =>
						spec.key.replace("*", String(index))
					)
				: []
			: (spec.key === "edst.amount" || spec.key === "edst.dsCode") && stampCount > 1
				? []
				: [spec.key]
		return keys.map(key => ({
			key,
			section: spec.section,
			label: certificateFieldLabel(key),
			tier: spec.tier,
			kind: spec.kind,
			original: original[key] ?? "",
			current: current[key] ?? "",
			records: certificateRecordsFor(key, input.records),
			...(spec.options ? { options: [...spec.options] } : {}),
			...(spec.max !== undefined ? { max: spec.max } : {}),
			...(spec.required ? { required: true } : {}),
			...((key === "enp.fullName" || key === "enp.rollNumber") && input.sealCardPages > 0
				? { sealCardPages: input.sealCardPages }
				: {}),
			...(spec.minLayoutVersion !== undefined && input.layoutVersion < spec.minLayoutVersion
				? { lockedReason: actSwitchRefusal("JURAT", input.layoutVersion) ?? undefined }
				: {}),
			...((key === "actType" || key === "clause.text") &&
			input.base.actType === "COPY_CERTIFICATION"
				? { lockedReason: actSwitchRefusal("COPY_CERTIFICATION", input.layoutVersion) ?? undefined }
				: {}),
		}))
	})
	const sworn = (at: Date) => formatManilaSwornDate(at)
	const signed = (at: Date) =>
		new Intl.DateTimeFormat("en-GB", {
			day: "numeric",
			month: "short",
			year: "numeric",
			hour: "2-digit",
			minute: "2-digit",
			hour12: false,
			timeZone: "Asia/Manila",
		}).format(at) + " PHT"
	const enb = (value: NotarialRenderInput) => ({
		doc: String(value.enb.docNo),
		page: String(value.enb.pageNo),
		book: MONTHS[Number(value.enb.book) - 1] ?? value.enb.book,
		series: value.enb.series,
	})
	const baseEnb = enb(input.base)
	const originalEnb = enb(input.original)
	const plural = (value: NotarialRenderInput) =>
		value.affiants.length === 1 ? "the person" : "the persons"
	const lockedRows: CertificateEditorField[] = [
		locked(
			"locked.date",
			"act",
			"Date in the wording",
			sworn(input.base.notarizedAt),
			sworn(input.original.notarizedAt),
			LOCKED_REASONS.date
		),
		locked(
			"locked.pageCount",
			"act",
			"Page count",
			"Counted from the corrected copy",
			"Counted from the corrected copy",
			LOCKED_REASONS.pages
		),
		locked(
			"locked.plural",
			"act",
			"“the person” / “the persons”",
			plural(input.base),
			plural(input.original),
			LOCKED_REASONS.plural
		),
		locked(
			"locked.enpInk",
			"notary",
			"ENP signature",
			"Ceremony signature",
			"Ceremony signature",
			LOCKED_REASONS.ink
		),
		locked("enb.docNo", "enb", "Doc. No.", baseEnb.doc, originalEnb.doc, LOCKED_REASONS.enb),
		locked("enb.pageNo", "enb", "Page No.", baseEnb.page, originalEnb.page, LOCKED_REASONS.enb),
		locked("enb.book", "enb", "Book No.", baseEnb.book, originalEnb.book, LOCKED_REASONS.enb),
		locked("enb.series", "enb", "Series", baseEnb.series, originalEnb.series, LOCKED_REASONS.enb),
		locked(
			"locked.nrid",
			"enb",
			"NRID (Supreme Court reference)",
			input.notarialRegistryId ?? "Not yet assigned",
			input.original.notarialRegistryId ?? "Not yet assigned",
			LOCKED_REASONS.nrid
		),
		locked(
			"locked.signedOn",
			"session",
			"Digitally signed on",
			signed(input.base.notarizedAt),
			signed(input.original.notarizedAt),
			LOCKED_REASONS.signedOn
		),
		locked(
			"locked.qs",
			"verification",
			"QS code and document verification QR",
			input.baseCode,
			input.baseCode,
			LOCKED_REASONS.qs
		),
		locked(
			"locked.commissionQr",
			"verification",
			"ENP commission QR",
			"From the roll and commission numbers",
			"From the roll and commission numbers",
			LOCKED_REASONS.commissionQr
		),
	]
	const order: CertificateEditorField["section"][] = [
		"act",
		"signers",
		"notary",
		"enb",
		"edst",
		"session",
		"verification",
	]
	const rows = [...editable, ...lockedRows]
	return order.flatMap(section => rows.filter(row => row.section === section))
}

/** Title and standard wording (date filled) per allowed act, for the switch dialog. */
export function clauseTemplatePreviews(input: {
	base: NotarialRenderInput
	totalPages: number
}): Record<string, { title: string; text: string; edstExpected: boolean }> {
	const out: Record<string, { title: string; text: string; edstExpected: boolean }> = {}
	for (const act of SWITCHABLE_ACT_TYPES) {
		const key = clauseKeyForAct(act) as CertificateClauseKey
		const clause = certificateClause(key, {
			date: formatManilaSwornDate(input.base.notarizedAt),
			totalPages: input.totalPages,
			parcels: 1,
			signerCount: input.base.affiants.length,
		})
		out[act] = {
			title: clause.title,
			text: clause.paragraphs
				.map(paragraph => paragraph.map(segment => segment.text).join(""))
				.join(" "),
			edstExpected: NOTARIAL_ACT_INFO[key as keyof typeof NOTARIAL_ACT_INFO].edstExpected,
		}
	}
	return out
}

/** Field key → certificate-page rect in displayed space (top-left origin), for highlight. */
export function certificateRegions(input: {
	base: NotarialRenderInput
	layoutVersion: number
	certificatePage: { page: number; visualHeight: number } | null
}): Record<string, { page: number; x: number; y: number; width: number; height: number }> {
	if (!input.certificatePage) return {}
	let layout: CertificateLayout
	try {
		layout = certificateLayoutForInput(input.base, input.layoutVersion)
	} catch {
		return {}
	}
	const { page, visualHeight } = input.certificatePage
	const box = (rect: { x: number; y: number; width: number; height: number } | undefined) =>
		rect
			? {
					page,
					x: Math.round(rect.x * 100) / 100,
					y: Math.round((visualHeight - rect.y - rect.height) * 100) / 100,
					width: Math.round(rect.width * 100) / 100,
					height: Math.round(rect.height * 100) / 100,
				}
			: undefined
	const { rects } = layout
	const regions: Record<string, ReturnType<typeof box>> = {
		"actType": box(rects.swornDate),
		"clause.text": box(rects.swornDate),
		"locked.date": box(rects.swornDate),
		"locked.pageCount": box(rects.clauseClosing ?? rects.swornDate),
		"enp.fullName": box(rects.notaryIdentity),
		"enp.rollNumber": box(rects.notaryIdentity),
		"locked.enpInk": box(rects.signature),
		"enb.docNo": box(rects.enb),
		"enb.pageNo": box(rects.enb),
		"enb.book": box(rects.enb),
		"enb.series": box(rects.enb),
		"edst.status": box(rects.edst),
		"locked.signedOn": box(rects.signedStamp),
		"session.ipLocation": box(rects.ipLocation),
		"locked.qs": box(rects.verifyQr),
		"locked.commissionQr": box(rects.notaryQr),
	}
	DETAIL_ROW_KEYS.forEach((keys, index) => {
		for (const key of keys) regions[key] = box(rects.notaryDetailRows[index])
	})
	for (const key of [
		"edst.amount",
		"edst.reference",
		"edst.paidAt",
		"edst.dsCode",
		"edst.docType",
	]) {
		regions[key] = box(rects.edstDetails ?? rects.edst)
	}
	;(input.base.edst.stamps ?? []).forEach((_stamp, index) => {
		regions[`edst.stamps.${index}.amount`] = box(rects.edstDetails ?? rects.edst)
		regions[`edst.stamps.${index}.dsCode`] = box(rects.edstDetails ?? rects.edst)
	})
	return Object.fromEntries(
		Object.entries(regions).filter(
			(entry): entry is [string, NonNullable<ReturnType<typeof box>>] => Boolean(entry[1])
		)
	)
}
