import {
	canonicalNameFromProfile,
	parseLegacyDisplayName,
	type CanonicalUserName,
	type StructuredNameSource,
} from "./canonical-user-name"

type BackfillProfile = StructuredNameSource & {
	identityStatus?: "unverified" | "pending" | "verified" | "failed"
}

export function chooseLegacyCanonicalName(input: {
	userName: string
	enp?: BackfillProfile | null
	client?: BackfillProfile | null
}): { name: CanonicalUserName; source: "legacy_migrated" } {
	const candidates = [
		{ profile: input.enp, verified: input.enp?.identityStatus === "verified" },
		{ profile: input.client, verified: input.client?.identityStatus === "verified" },
	]
	const selected =
		candidates.find(candidate => candidate.verified && candidate.profile) ??
		candidates.find(candidate => candidate.profile)

	return {
		name: selected?.profile
			? canonicalNameFromProfile(selected.profile)
			: parseLegacyDisplayName(input.userName),
		source: "legacy_migrated",
	}
}
