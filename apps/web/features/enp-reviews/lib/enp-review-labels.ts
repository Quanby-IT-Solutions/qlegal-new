import type { EnpReviewPurpose, EnpReviewSessionMode } from "@repo/contracts"

/** “Consultation”, “Remote notarization (REN)”, “In-person notarization (IEN)”, or “Hybrid notarization”. */
export function enpReviewSessionLabel(
	purpose: EnpReviewPurpose | null | undefined,
	mode: EnpReviewSessionMode | null | undefined
): string {
	if (purpose === "consultation") {
		if (mode === "remote") return "Remote consultation"
		if (mode === "in_person") return "In-person consultation"
		return "Consultation"
	}
	if (mode === "remote") return "Remote notarization (REN)"
	if (mode === "in_person") return "In-person notarization (IEN)"
	if (mode === "hybrid") return "Hybrid notarization"
	return "Notarization"
}
