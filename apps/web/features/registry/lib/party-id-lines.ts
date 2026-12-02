import { formatPartyGovernmentIdEvidence, resolvePartyGovernmentId } from "@repo/contracts"

import type { RegistryAct } from "./fixtures"

/**
 * One line per principal or witness for the registry detail: "Name: ID type, No. 123".
 * The same resolution the book PDF, the print view and the CSV use. Never log the result.
 */
export function partyIdLines(
	act: Pick<RegistryAct, "principals" | "witnesses" | "partyIdentityEvidence">,
	role: "principal" | "witness"
): string[] {
	const names =
		role === "principal"
			? act.principals.map(p => p.name.trim()).filter(Boolean)
			: act.witnesses.map(w => w.trim()).filter(Boolean)
	return names.map(
		name =>
			`${name}: ${formatPartyGovernmentIdEvidence(
				resolvePartyGovernmentId(act.partyIdentityEvidence, name, role, names)
			)}`
	)
}
