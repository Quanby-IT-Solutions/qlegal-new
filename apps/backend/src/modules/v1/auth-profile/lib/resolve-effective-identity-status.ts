export type EffectiveIdentityStatus = "unverified" | "pending" | "verified" | "failed"

export type IdentityStatusProfile = {
	identityStatus: EffectiveIdentityStatus
	identityVerifiedAt?: Date | null
	latestHypervergeTxnId?: string | null
}

export type EffectiveIdentityResolution = {
	status: EffectiveIdentityStatus
	source: "enp" | "client" | null
	profile: IdentityStatusProfile | null
}

export function resolveEffectiveIdentityStatus(input: {
	enp?: IdentityStatusProfile | null
	client?: IdentityStatusProfile | null
}): EffectiveIdentityResolution {
	const candidates = [
		{ source: "enp" as const, profile: input.enp },
		{ source: "client" as const, profile: input.client },
	].filter((candidate): candidate is { source: "enp" | "client"; profile: IdentityStatusProfile } =>
		Boolean(candidate.profile)
	)

	for (const status of ["verified", "pending", "failed"] as const) {
		const selected = candidates.find(candidate => candidate.profile.identityStatus === status)
		if (selected) return { status, source: selected.source, profile: selected.profile }
	}

	return { status: "unverified", source: null, profile: null }
}
