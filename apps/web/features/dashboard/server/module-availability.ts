import type { SessionBootstrap } from "@repo/contracts"

/**
 * Distinguish "this module is switched off" from "we could not find out".
 *
 * `loadSessionBootstrap` returns null for three unrelated situations — no session
 * cookie, a non-OK response, and a failed fetch — and pages were reading that
 * null as `moduleEnabled === false`. A backend that was briefly unreachable
 * therefore told people "Appointments will resume once Electronic Notaries Public
 * are accredited by the Supreme Court", which is a statement about regulatory
 * status, not about a dropped request. It is alarming, it is wrong, and support
 * cannot tell the two apart from a screenshot.
 *
 * A flag that is explicitly false still means paused. Anything else means we do
 * not know yet, and should say so.
 */
export type ModuleAvailability = "enabled" | "paused" | "unknown"

export type PlatformModuleKey =
	| "appointmentsModuleEnabled"
	| "notarizeModuleEnabled"
	| "commissionApplicationsModuleEnabled"

export function resolveModuleAvailability(
	profile: SessionBootstrap | null | undefined,
	key: PlatformModuleKey
): ModuleAvailability {
	if (!profile) return "unknown"
	const value = profile[key]
	if (value === true) return "enabled"
	if (value === false) return "paused"
	return "unknown"
}
