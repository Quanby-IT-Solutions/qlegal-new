import {
	verifyLocationForRole,
	type LocationVerificationResult,
	type QlegalRoleForLocation,
} from "./location-verification"

/**
 * THE decision step: does this position count as inside the Philippines?
 *
 * This is the single, isolated place that turns "where the position is" into an allowed or
 * outside verdict. The lobby (`verifyLocation`) and the upload gate (`verifyUploadLocation`) both
 * reach it through the shared `runVerification` pipeline, so changing the rule here changes both
 * and touches no gate UI. It does not geocode and does not look at the network: the geocoded
 * country, the VPN lanes and the IP-versus-GPS comparison are separate steps that run before it.
 *
 * T-003 is expected to replace the body with a more accurate check (for example one that also
 * looks at the position itself). Keep the signature stable.
 *
 * Today's rule: the reverse-geocoded country code must equal the required country
 * (`SESSION_REQUIRE_COUNTRY`, default `PH`), case-insensitively. Accuracy is passed through for a
 * future rule and is not used yet.
 */
export interface PhilippinesLocationDecisionInput {
	role: QlegalRoleForLocation
	latitude: number
	longitude: number
	/** Reported GPS accuracy, when known. Unused by today's rule. */
	accuracyMeters?: number
	/** Country code from the reverse geocode of the position. */
	countryCode: string
	/** Country every role must be in (`SESSION_REQUIRE_COUNTRY`). */
	requiredCountry: string
}

export function decidePhilippinesLocation(
	input: PhilippinesLocationDecisionInput
): LocationVerificationResult {
	const isInRequiredCountry =
		input.countryCode.toUpperCase() === input.requiredCountry.toUpperCase()
	return verifyLocationForRole(input.role, input.latitude, input.longitude, isInRequiredCountry)
}
