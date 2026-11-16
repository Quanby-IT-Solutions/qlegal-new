import { oc } from "@orpc/contract"

import {
	CheckVpnInputSchema,
	CheckVpnResultSchema,
	DisputeVpnBlockInputSchema,
	DisputeVpnBlockResultSchema,
	LobbyLocationStatusInputSchema,
	LobbyLocationStatusResultSchema,
	VerifyLocationInputSchema,
	VerifyLocationResultSchema,
	VerifyUploadLocationInputSchema,
} from "./location-verification.schema.js"

/**
 * Location verification routes — gates lobby entry by reverse-geocoding the
 * caller's coordinates, cross-checking with their IP, and (for ENP) requiring
 * physical presence in the Philippines.
 *
 * Nested under `session.locationVerification.*` to keep the routes co-located
 * with the existing session lobby flow.
 */
export const locationVerificationContract = {
	verifyLocation: oc
		.route({
			method: "POST",
			path: "/sessions/location/verify",
			summary: "Verify caller's coordinates + IP for lobby entry",
			tags: ["Sessions"],
		})
		.input(VerifyLocationInputSchema)
		.output(VerifyLocationResultSchema),

	/**
	 * Upload-scoped verify (client document upload, notarization). Needs no `appointmentId`.
	 * Deliberately NOT under `/sessions/*`: partner delegation allows every method on that
	 * prefix, which would let a partner mint location records with arbitrary coordinates.
	 */
	verifyUploadLocation: oc
		.route({
			method: "POST",
			path: "/upload-location/verify",
			summary: "Verify caller's coordinates + IP before a client notarization upload",
			tags: ["Sessions"],
		})
		.input(VerifyUploadLocationInputSchema)
		.output(VerifyLocationResultSchema),

	checkVpn: oc
		.route({
			method: "POST",
			path: "/sessions/location/vpn-check",
			summary: "Quick VPN/proxy pre-check (no geolocation required)",
			tags: ["Sessions"],
		})
		.input(CheckVpnInputSchema)
		.output(CheckVpnResultSchema),

	disputeVpnBlock: oc
		.route({
			method: "POST",
			path: "/sessions/location/vpn-dispute",
			summary: "Report a VPN/proxy block the caller believes is a false positive",
			tags: ["Sessions"],
		})
		.input(DisputeVpnBlockInputSchema)
		.output(DisputeVpnBlockResultSchema),

	getLobbyStatus: oc
		.route({
			method: "GET",
			path: "/sessions/location/lobby-status",
			summary: "Whether lobby location was verified recently for this appointment",
			tags: ["Sessions"],
		})
		.input(LobbyLocationStatusInputSchema)
		.output(LobbyLocationStatusResultSchema),
}
