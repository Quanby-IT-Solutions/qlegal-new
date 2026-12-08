import type { IenAttestationRole } from "@repo/contracts"

/**
 * RON-208: acts the ENP performs alone. A Certified True Copy has no principal or witness
 * signing, and there is no system text for those roles on a pre-signed copy certification, so
 * requiring their templates stranded every paid CTC before QuickSign.
 */
const ENP_ALONE_NOTARIZATION_TYPES: ReadonlySet<string> = new Set(["copy_certification"])

export function isEnpAloneNotarialAct(notarizationType: string | null | undefined): boolean {
	return Boolean(notarizationType && ENP_ALONE_NOTARIZATION_TYPES.has(notarizationType))
}

/** Attestation template roles to require for `notarizationType` (ENP only for ENP-alone acts). */
export function attestationTemplateRolesFor<Role extends IenAttestationRole>(
	notarizationType: string | null | undefined,
	roles: readonly Role[]
): Role[] {
	return isEnpAloneNotarialAct(notarizationType) ? roles.filter(role => role === "enp") : [...roles]
}
