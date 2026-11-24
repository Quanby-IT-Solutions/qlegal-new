import type { VerifyLocationResult } from "@repo/contracts"

import { shouldTreatAsVpnBlock } from "@/features/sessions/lib/vpn-block-ui"

/**
 * THE client-side decision step: how the app reads the server's location verdict.
 *
 * What counts as inside or outside the Philippines is decided on the server (see
 * `decidePhilippinesLocation` in the backend). This is the one place the web turns that verdict
 * into an outcome, shared by the lobby blocker and the upload location gate so neither carries
 * its own copy of the rule. A more accurate server decision (T-003) changes the verdict, not this
 * mapping, and no gate UI needs to change.
 *
 * - `vpn`: show the VPN/proxy state (only when the VPN lane is enabled here).
 * - `allowed_needs_network_cross_check`: allowed, but the WebRTC cross-check still has to run
 *   (VPN lane on and the server reported a client IP).
 * - `allowed`: verified.
 * - `outside_philippines`: the server says the position is not in the Philippines.
 * - `error`: anything else that is not allowed (geocoder, server or accuracy problems).
 */
export type VerifyLocationOutcome =
	| "vpn"
	| "allowed_needs_network_cross_check"
	| "allowed"
	| "outside_philippines"
	| "error"

export function classifyVerifyLocationResult(
	result: VerifyLocationResult,
	options: { vpnDetectionEnabled: boolean }
): VerifyLocationOutcome {
	if (options.vpnDetectionEnabled && shouldTreatAsVpnBlock(result)) return "vpn"
	if (result.allowed) {
		return options.vpnDetectionEnabled && result.clientIp
			? "allowed_needs_network_cross_check"
			: "allowed"
	}
	if (result.reason === "outside_philippines") return "outside_philippines"
	return "error"
}
