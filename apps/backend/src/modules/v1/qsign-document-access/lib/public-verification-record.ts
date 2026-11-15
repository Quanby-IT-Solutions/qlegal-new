import type { RegistryActParty } from "@repo/db/schema"

/** Same labels the notarial book uses for `registry_acts.act_type`. */
const ACT_TYPE_LABELS: Record<string, string> = {
	deed_of_sale: "Deed of Sale",
	affidavit: "Affidavit",
	special_power_of_attorney: "Special Power of Attorney",
	general_power_of_attorney: "General Power of Attorney",
	acknowledgment: "Acknowledgment",
	jurat: "Jurat",
	oath: "Oath / Affirmation",
	certification: "Copy Certification",
	protest: "Protest",
	deposition: "Deposition",
	other: "Other",
}

export function actTypeLabel(actType: string | null | undefined): string | null {
	if (!actType) return null
	return ACT_TYPE_LABELS[actType] ?? null
}

/**
 * The live Notarial Registry ID from `registry_acts.sc_external_ref`, which the SC sync
 * stores as `NRID-…|NRN-…` (see sc-registry-adapter). Stub / mock references and unsynced
 * acts return null, which the page shows as "Pending SC sync". Mirrors the notarial book
 * PDF's own rule (enb-book-pdf.ts `nrid`).
 */
export function liveNotarialRegistryId(
	scExternalRef: string | null | undefined,
	scEnvironment?: string | null
): string | null {
	if (scEnvironment === "stub") return null
	const id = scExternalRef?.split("|", 1)[0]?.trim() ?? ""
	const upper = id.toUpperCase()
	if (!upper.startsWith("NRID-") || upper.startsWith("NRID-STUB-")) return null
	return id
}

/** Party names for the public record: the ENB entry's parties minus the notary. */
export function publicPartiesFromAct(
	parties: RegistryActParty[] | null | undefined
): Array<{ name: string; role: string }> {
	const out: Array<{ name: string; role: string }> = []
	const seen = new Set<string>()
	for (const party of parties ?? []) {
		const name = party.name?.trim() ?? ""
		const role = (party.role?.trim() || "principal").toLowerCase()
		if (!name || name === "Pending" || role === "notary" || role === "enp") continue
		const key = `${role}:${name.toLowerCase()}`
		if (seen.has(key)) continue
		seen.add(key)
		out.push({ name, role })
	}
	return out
}

/** The code as received, trimmed and bounded, for the trail of an unknown scan. */
export function scannedCodeForTrail(raw: string): string {
	return raw.trim().slice(0, 64)
}
