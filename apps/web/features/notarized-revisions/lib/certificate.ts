import {
	CERTIFICATE_ACT_LABELS,
	CERTIFICATE_OVERRIDES_VERSION,
	type CertificateActType,
	type CertificateEditorField,
	type CertificateEditorState,
	type CertificateOverrides,
	type RevisionOverrides,
	type RevisionWarning,
} from "@repo/contracts"

import { AFFIANT_FIELDS } from "./overrides"

/**
 * T-015b Certificate details: pure helpers over `overrides.certificate`. A value typed back to
 * the version being corrected drops out of the draft, and editing a value again clears its
 * confirm tick (design §3).
 */

export type CertificateSectionKey = CertificateEditorField["section"]

export const CERTIFICATE_SECTIONS: Array<{ key: CertificateSectionKey; title: string }> = [
	{ key: "act", title: "Act & wording" },
	{ key: "signers", title: "Signers" },
	{ key: "notary", title: "Notary" },
	{ key: "enb", title: "Notarial Book entry" },
	{ key: "edst", title: "eDST" },
	{ key: "session", title: "Session" },
	{ key: "verification", title: "Verification" },
]

export const RECORD_LABELS: Record<string, string> = {
	enb: "Notarial Book",
	sc: "Supreme Court",
	template: "Standard template",
	enp_profile: "ENP profile",
	session: "Session record",
	edst_receipt: "BIR eDST",
	session_audit: "Session audit",
	edst_expectation: "eDST expectation",
}

/** Confirm sentence per record-backed key (design §4.2). eDST shares one tick. */
export function confirmSentence(key: string): string {
	if (key === "actType")
		return "I confirm this copy will show a different act than the Notarial Book and Supreme Court record."
	if (key === "clause.text") return "I confirm the custom wording is correct for this act."
	if (key === "enp.fullName") return "I confirm this is a correction of the same ENP's name."
	if (key === "enp.rollNumber" || key === "enp.commissionNumber")
		return "I confirm this is a typo fix for the same ENP."
	if (key === "session.mode")
		return "I confirm this copy will show a different appearance mode than the official record."
	if (key === "session.ipLocation")
		return "I confirm this copy will show a different location than the session record."
	if (key.startsWith("edst."))
		return "I confirm this copy will show different eDST details than the official receipt."
	return "I confirm this change."
}

const EMPTY: CertificateOverrides["fields"] = {}

export function certificateFields(overrides: RevisionOverrides): Record<string, string> {
	return overrides.certificate?.fields ?? EMPTY
}

/** The value the certificate will print for a row. */
export function certificateValue(overrides: RevisionOverrides, field: CertificateEditorField) {
	return certificateFields(overrides)[field.key] ?? field.current
}

export function effectiveActType(
	overrides: RevisionOverrides,
	state: Pick<CertificateEditorState, "baseActType">
): CertificateActType {
	return (
		(certificateFields(overrides).actType as CertificateActType | undefined) ?? state.baseActType
	)
}

function withCertificate(
	overrides: RevisionOverrides,
	state: Pick<CertificateEditorState, "baseActType">,
	next: Omit<CertificateOverrides, "v" | "baseActType">
): RevisionOverrides {
	const fields = next.fields
	const acknowledged = next.acknowledged.filter(key => key in fields)
	const clauseForAct = fields["clause.text"] ? next.clauseForAct : undefined
	if (Object.keys(fields).length === 0) {
		const { certificate: _drop, ...rest } = overrides
		return rest
	}
	return {
		...overrides,
		certificate: {
			v: CERTIFICATE_OVERRIDES_VERSION,
			baseActType: state.baseActType,
			fields,
			...(clauseForAct ? { clauseForAct } : {}),
			acknowledged,
		},
	}
}

function currentCertificate(overrides: RevisionOverrides) {
	return {
		fields: { ...certificateFields(overrides) },
		acknowledged: [...(overrides.certificate?.acknowledged ?? [])],
		clauseForAct: overrides.certificate?.clauseForAct,
	}
}

/** Keys whose confirm tick is cleared together (the eDST group shares one tick). */
function tickGroup(key: string, fields: Record<string, string>): string[] {
	return key.startsWith("edst.")
		? Object.keys(fields).filter(item => item.startsWith("edst."))
		: [key]
}

/** Set one value. Typing the Undo target back removes the override. */
export function setCertificateValue(
	overrides: RevisionOverrides,
	state: Pick<CertificateEditorState, "baseActType">,
	field: Pick<CertificateEditorField, "key" | "current">,
	value: string
): RevisionOverrides {
	const next = currentCertificate(overrides)
	const clears = tickGroup(field.key, { ...next.fields, [field.key]: value })
	if (value === field.current) delete next.fields[field.key]
	else next.fields[field.key] = value
	next.acknowledged = next.acknowledged.filter(key => !clears.includes(key))
	if (field.key === "clause.text") {
		// Wording kept from a former act stays "written for" it until reviewed.
		next.clauseForAct = value
			? (next.clauseForAct ?? effectiveActType(overrides, state))
			: undefined
	}
	return withCertificate(overrides, state, next)
}

/**
 * Confirmed act switch (design §5). Standard wording resets `clause.text` (to "" when the
 * corrected version has custom wording); keeping custom wording leaves it written for the old
 * act, so the panel asks for "Reviewed for {act}" before publish.
 */
export function switchActType(
	overrides: RevisionOverrides,
	state: Pick<CertificateEditorState, "baseActType">,
	clauseField: Pick<CertificateEditorField, "key" | "current"> | undefined,
	act: CertificateActType,
	keepWording: boolean
): RevisionOverrides {
	const before = effectiveActType(overrides, state)
	const next = currentCertificate(overrides)
	if (act === state.baseActType) delete next.fields.actType
	else next.fields.actType = act
	next.acknowledged = next.acknowledged.filter(key => key !== "actType" && key !== "clause.text")
	const wording = next.fields["clause.text"] ?? clauseField?.current ?? ""
	if (keepWording && wording) {
		next.fields["clause.text"] = wording
		next.clauseForAct = next.clauseForAct ?? before
	} else if (clauseField?.current) {
		next.fields["clause.text"] = ""
		next.clauseForAct = undefined
	} else {
		delete next.fields["clause.text"]
		next.clauseForAct = undefined
	}
	if (act === state.baseActType && next.fields["clause.text"] === clauseField?.current) {
		delete next.fields["clause.text"]
	}
	return withCertificate(overrides, state, next)
}

export function markClauseReviewed(
	overrides: RevisionOverrides,
	state: Pick<CertificateEditorState, "baseActType">
): RevisionOverrides {
	const next = currentCertificate(overrides)
	next.clauseForAct = effectiveActType(overrides, state)
	return withCertificate(overrides, state, next)
}

export function setAcknowledged(
	overrides: RevisionOverrides,
	state: Pick<CertificateEditorState, "baseActType">,
	keys: string[],
	on: boolean
): RevisionOverrides {
	const next = currentCertificate(overrides)
	const set = new Set(next.acknowledged)
	for (const key of keys) {
		if (on) set.add(key)
		else set.delete(key)
	}
	next.acknowledged = [...set]
	return withCertificate(overrides, state, next)
}

export function restoreAllCertificate(overrides: RevisionOverrides): RevisionOverrides {
	const { certificate: _drop, ...rest } = overrides
	return rest
}

const fold = (value: string) => value.trim().replace(/\s+/g, " ").toLowerCase()

/** Client mirror of the server's record comparison (design §4.2), for the R-row warning. */
export function differsFromRecord(
	state: Pick<CertificateEditorState, "registryActType">,
	field: CertificateEditorField,
	value: string
): boolean {
	if (field.key === "actType") return !!state.registryActType && value !== state.registryActType
	if (field.key === "clause.text") return value !== ""
	const records = field.records.filter(record => record.record !== "template")
	if (records.length === 0) return value !== field.original
	return records.some(record => fold(record.value) !== fold(value))
}

/**
 * Keys whose change always needs the confirm tick (techlead, L-5): the act switch and the ENP
 * identity (C1–C3), even with no Notarial Book act or ENP profile to compare with.
 */
export const ALWAYS_CONFIRM_KEYS: readonly string[] = [
	"actType",
	"enp.fullName",
	"enp.rollNumber",
	"enp.commissionNumber",
]

/** Whether a changed record-backed row needs its confirm tick (mirror of the server). */
export function needsConfirmation(
	state: Pick<CertificateEditorState, "registryActType">,
	field: CertificateEditorField,
	value: string
): boolean {
	return ALWAYS_CONFIRM_KEYS.includes(field.key) || differsFromRecord(state, field, value)
}

/**
 * A finding that stops Publish until the value changes (the server's `blocking` flag; older
 * servers without it: CERTIFICATE_UNRENDERABLE). Advisory findings (`blocking: false`, e.g. prints
 * small) never block.
 */
export function isBlockingFinding(warning: Pick<RevisionWarning, "code" | "blocking">): boolean {
	return warning.blocking ?? warning.code === "CERTIFICATE_UNRENDERABLE"
}

/** Certificate fit findings (can't print / prints small) shown on a row. */
export function isFitFinding(warning: Pick<RevisionWarning, "code">): boolean {
	return warning.code === "CERTIFICATE_UNRENDERABLE" || warning.code === "TEXT_OVERFLOW"
}

export type CertificateSummary = {
	changed: string[]
	/** Changed record-backed keys that still need their tick. */
	unconfirmed: string[]
	/** Custom wording kept for another act and not yet reviewed. */
	clauseMismatch: boolean
	/** Changed keys with a blocking fit finding (can't be printed). */
	cantPrint: string[]
	/** Changed signer fields (`signer.<index>.<field>`); they count toward the counter. */
	signers?: string[]
}

export function certificateSummary(
	state: CertificateEditorState | null | undefined,
	overrides: RevisionOverrides,
	warnings: readonly RevisionWarning[] = []
): CertificateSummary {
	if (!state) return { changed: [], unconfirmed: [], clauseMismatch: false, cantPrint: [] }
	const fields = certificateFields(overrides)
	const acknowledged = new Set(overrides.certificate?.acknowledged ?? [])
	const changed: string[] = []
	const unconfirmed: string[] = []
	for (const field of state.fields) {
		if (!(field.key in fields) || field.tier === "locked") continue
		changed.push(field.key)
		if (
			field.tier === "record" &&
			needsConfirmation(state, field, fields[field.key]!) &&
			!acknowledged.has(field.key)
		) {
			unconfirmed.push(field.key)
		}
	}
	const clause = fields["clause.text"]
	const clauseMismatch =
		!!clause && overrides.certificate?.clauseForAct !== effectiveActType(overrides, state)
	const cantPrint = changed.filter(key =>
		warnings.some(
			warning => warning.fieldKey === key && isFitFinding(warning) && isBlockingFinding(warning)
		)
	)
	return { changed, unconfirmed, clauseMismatch, cantPrint, signers: signerChanges(overrides) }
}

/** Signer fields the draft changes, as `signer.<index>.<field>` keys (rows keep their order). */
export function signerChanges(overrides: RevisionOverrides): string[] {
	return [...overrides.affiants]
		.sort((a, b) => a.index - b.index)
		.flatMap(affiant =>
			AFFIANT_FIELDS.filter(field => affiant[field] !== undefined).map(
				field => `signer.${affiant.index}.${field}`
			)
		)
}

export function counterLabel(summary: CertificateSummary): string {
	const total = summary.changed.length + (summary.signers?.length ?? 0)
	if (total === 0) return "No certificate changes."
	const changes = `${total} change${total === 1 ? "" : "s"}`
	return summary.unconfirmed.length
		? `${changes} · ${summary.unconfirmed.length} need${summary.unconfirmed.length === 1 ? "s" : ""} confirmation`
		: changes
}

/** "Confirm 1 detail in Certificate details." (publish helper). */
export function publishBlockedCopy(summary: CertificateSummary): string | null {
	if (summary.cantPrint.length) {
		const n = summary.cantPrint.length
		return `Fix ${n} detail${n === 1 ? "" : "s"} that can't be printed in Certificate details.`
	}
	if (summary.unconfirmed.length) {
		const n = summary.unconfirmed.length
		return `Confirm ${n} detail${n === 1 ? "" : "s"} in Certificate details.`
	}
	if (summary.clauseMismatch) return "Review the notarial wording for the new act type."
	return null
}

export function actLabel(act: string | null | undefined): string {
	return act && act in CERTIFICATE_ACT_LABELS
		? CERTIFICATE_ACT_LABELS[act as CertificateActType]
		: (act ?? "")
}

/** Value as a row shows it (act types by label, blank as an em dash). */
export function displayCertificateValue(key: string, value: string): string {
	if (key === "actType") return actLabel(value)
	if (key === "clause.text") return value ? "Custom wording" : "Standard wording"
	return value.trim() ? value : "—"
}

/** The NRID row sits with the locked fields but is not one of the 11 L fields. */
export const NRID_KEY = "locked.nrid"

/** How many L fields the "N locked fields" disclosure holds (derived, never hardcoded). */
export function lockedFieldCount(state: Pick<CertificateEditorState, "fields">): number {
	return state.fields.filter(field => field.tier === "locked" && field.key !== NRID_KEY).length
}

export type AttentionKind = "blocking" | "advisory" | "confirm"

export type AttentionItem = {
	key: string
	kind: AttentionKind
	label: string
	message: string
}

/**
 * The "Needs attention" queue (sidebar UX §5): blocking findings, then advisories, then rows
 * waiting for their confirm tick (the eDST group is one item) and unreviewed custom wording.
 */
export function attentionItems(
	state: CertificateEditorState,
	overrides: RevisionOverrides,
	warnings: readonly RevisionWarning[]
): AttentionItem[] {
	const label = (key: string) => state.fields.find(field => field.key === key)?.label ?? key
	const findings = state.fields.flatMap(field =>
		warnings
			.filter(warning => warning.fieldKey === field.key && isFitFinding(warning))
			.map(warning => ({
				key: field.key,
				kind: (isBlockingFinding(warning) ? "blocking" : "advisory") as AttentionKind,
				label: field.label,
				message: warning.message,
			}))
	)
	const summary = certificateSummary(state, overrides, warnings)
	const confirms: AttentionItem[] = []
	for (const key of summary.unconfirmed) {
		if (key.startsWith("edst.")) {
			if (confirms.some(item => item.key.startsWith("edst."))) continue
			confirms.push({
				key,
				kind: "confirm",
				label: "eDST details",
				message: "Confirm the eDST change.",
			})
			continue
		}
		confirms.push({
			key,
			kind: "confirm",
			label: label(key),
			message: `Confirm the ${label(key)} change.`,
		})
	}
	if (summary.clauseMismatch && !confirms.some(item => item.key === "clause.text")) {
		confirms.push({
			key: "clause.text",
			kind: "confirm",
			label: label("clause.text"),
			message: "Review the notarial wording for the new act type.",
		})
	}
	return [
		...findings.filter(item => item.kind === "blocking"),
		...findings.filter(item => item.kind === "advisory"),
		...confirms,
	]
}

/** One-line section summary for a collapsed section header (derived from the printed values). */
export function sectionSummary(
	state: CertificateEditorState,
	overrides: RevisionOverrides,
	section: CertificateSectionKey
): string {
	if (section === "act") {
		const clauseField = state.fields.find(field => field.key === "clause.text")
		const custom =
			clauseField && certificateValue(overrides, clauseField)
				? "custom wording"
				: "standard wording"
		return `${actLabel(effectiveActType(overrides, state))} · ${custom}`
	}
	return state.fields
		.filter(field => field.section === section && field.tier !== "locked")
		.map(field => certificateValue(overrides, field).trim())
		.filter(Boolean)
		.slice(0, 3)
		.join(" · ")
}
