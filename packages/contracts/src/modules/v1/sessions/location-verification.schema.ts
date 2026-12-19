import { z } from "zod"

/**
 * Embassy/consulate metadata on verification details. New verifications are PH-only;
 * `near_embassy` / `enp_at_embassy_abroad` remain on the reason enum for legacy audit replay.
 */
export const EmbassyLocationSchema = z.object({
	name: z.string(),
	type: z.enum(["embassy", "consulate", "honorary_consul"]),
	country: z.string(),
	city: z.string(),
	coordinates: z.object({
		lat: z.number(),
		lng: z.number(),
	}),
	address: z.string().optional(),
})

/**
 * Mirrors quanby-legal's union (`features/sessions/lib/location-verification.ts`).
 * Includes both server-side outcomes and client-side-only reasons (`permission_denied`,
 * `unavailable`, `timeout`, `geolocation_error`) so the same dialog can render any state.
 */
export const LocationReasonEnum = z.enum([
	"in_philippines",
	"near_embassy",
	"outside_philippines",
	"enp_at_embassy_abroad",
	"location_unknown",
	"vpn_detected",
	"vpn_check_unavailable",
	"geolocation_error",
	"permission_denied",
	"unavailable",
	"timeout",
	"gps_accuracy_low",
	"google_maps_api_error",
	"server_error",
])

export const LocationVerificationDetailsSchema = z.object({
	isInPhilippines: z.boolean().optional(),
	nearbyEmbassy: EmbassyLocationSchema.optional(),
	distanceToEmbassyKm: z.number().optional(),
	countryCode: z.string().optional(),
	formattedAddress: z.string().optional(),
})

export const LocationDebugInfoSchema = z.object({
	errorCode: z.string().optional(),
	errorMessage: z.string().optional(),
	userMessage: z.string().optional(),
	suggestedAction: z.string().optional(),
	timestamp: z.string().optional(),
	accuracyMeters: z.number().optional(),
	apiStatusCode: z.string().optional(),
	requestId: z.string().optional(),
})

const ProxyCheckIpDataSchema = z
	.object({
		status: z.enum(["ok", "error"]).optional(),
		proxy: z.enum(["yes", "no"]).optional(),
		type: z.string().optional(),
		/** Full country name ("Philippines") — display only. */
		country: z.string().optional(),
		/** ISO-3166-1 alpha-2 ("PH") — the only field comparable to a geocoded code. */
		isocode: z.string().optional(),
		asn: z.string().optional(),
		provider: z.string().optional(),
		organisation: z.string().optional(),
	})
	.passthrough()

const IpApiDetailsSchema = z.object({
	checked: z.boolean(),
	isProxy: z.boolean(),
	countryCode: z.string().nullable(),
	isp: z.string().nullable(),
	org: z.string().nullable(),
	transportMode: z.enum(["secure_https", "insecure_http"]).optional(),
	authoritative: z.boolean().optional(),
	message: z.string().optional(),
})

const ParsedAddressSchema = z.object({
	homeStreet: z.string().nullable(),
	barangay: z.string().nullable(),
	cityProvince: z.string().nullable(),
	fullAddress: z.string().nullable(),
})

export const VerifyLocationInputSchema = z.object({
	latitude: z.number().min(-90).max(90),
	longitude: z.number().min(-180).max(180),
	accuracyMeters: z.number().min(0).optional(),
	appointmentId: z.string().uuid(),
	/** Browser egress IPv4 from ipify/WebRTC — required when API is proxied via localhost. */
	browserPublicIp: z.string().optional(),
})

/**
 * Upload-scoped location verification (client document upload, notarization only).
 * Same inputs as the lobby verify minus `appointmentId` — an upload has no appointment yet.
 */
export const VerifyUploadLocationInputSchema = VerifyLocationInputSchema.omit({
	appointmentId: true,
})

export const VpnGateModeSchema = z.enum(["gps_first", "strict"])

export const VpnGateDecisionSchema = z.enum(["allow", "warn", "block", "inconclusive"])

export const CheckVpnInputSchema = z.object({
	browserPublicIp: z.string().optional(),
	/**
	 * Lobby appointment this pre-check belongs to. Stored on the audit row so a
	 * dispute can find the check. Omitted by older clients; the check still runs.
	 */
	appointmentId: z.string().uuid().optional(),
})

export const VerifyLocationResultSchema = z.object({
	allowed: z.boolean(),
	reason: LocationReasonEnum,
	details: LocationVerificationDetailsSchema.optional(),
	debugInfo: LocationDebugInfoSchema.optional(),
	vpnDetails: ProxyCheckIpDataSchema.nullable().optional(),
	ipApiDetails: IpApiDetailsSchema.nullable().optional(),
	parsedAddress: ParsedAddressSchema.nullable().optional(),
	clientIp: z.string().optional(),
	/** Active gate. Older clients ignore this and keep using `allowed` / `reason`. */
	gateMode: VpnGateModeSchema.optional(),
	/**
	 * Reputation outcome separate from the PH country `reason`.
	 * `warn` still allows entry when `allowed` is true.
	 */
	vpnDecision: VpnGateDecisionSchema.optional(),
	/** Non-blocking notice when `vpnDecision` is `warn`. */
	vpnWarning: z.string().nullable().optional(),
})

export const CheckVpnResultSchema = z.object({
	checked: z.boolean(),
	/**
	 * Hard block. `gps_first` leaves this false and reports the flag via
	 * `reputationFlagged` / `decision: "warn"` so the lobby can continue to GPS.
	 */
	isVpn: z.boolean(),
	message: z.string().optional(),
	ipInfo: z
		.object({
			isp: z.string().optional(),
			org: z.string().optional(),
			country: z.string().optional(),
		})
		.nullable()
		.optional(),
	gateMode: VpnGateModeSchema.optional(),
	decision: VpnGateDecisionSchema.optional(),
	/** True when a provider flag was present, including flags that only warn. */
	reputationFlagged: z.boolean().optional(),
	/** Short non-blocking notice for `decision: "warn"`. */
	warning: z.string().nullable().optional(),
	/**
	 * Machine reason (`confirmed_vpn`, `reputation_flag`, `providers_unavailable`, …).
	 * After GPS, gps_first warnings use `confirmed_vpn_gps_ph` and
	 * `ip_country_mismatch_gps_ph` on the verify-location audit row.
	 */
	reason: z.string().optional(),
})

/**
 * Report a VPN block the user believes is wrong.
 *
 * Detection runs on third-party reputation data about shared carrier NAT
 * addresses, so a false positive is always possible. Without this the block is a
 * dead end: the dialog offers only "try again" and "go back".
 */
export const DisputeVpnBlockInputSchema = z.object({
	appointmentId: z.string().uuid(),
	/** Optional free-text context from the user, e.g. "on Smart mobile data". */
	note: z.string().trim().max(1000).optional(),
})

export const DisputeVpnBlockResultSchema = z.object({
	recorded: z.boolean(),
	/** Support ticket opened for the dispute, when one could be created. */
	ticketId: z.number().int().nullable(),
	/** Request id of the blocking verification this dispute refers to. */
	requestId: z.string().nullable(),
	message: z.string(),
})

/** Restore lobby UI after HyperVerge redirect without re-prompting GPS. */
export const LobbyLocationStatusInputSchema = z.object({
	appointmentId: z.string().uuid(),
})

export const LobbyLocationStatusResultSchema = z.object({
	verified: z.boolean(),
	verifiedAt: z.string().datetime().optional(),
	/** True when today's earlier Philippines pass (upload or prior session) was reused. */
	reusedFromToday: z.boolean().optional(),
	result: VerifyLocationResultSchema.optional(),
})

export type EmbassyLocation = z.infer<typeof EmbassyLocationSchema>
export type LocationReason = z.infer<typeof LocationReasonEnum>
export type LocationVerificationDetails = z.infer<typeof LocationVerificationDetailsSchema>
export type LocationDebugInfo = z.infer<typeof LocationDebugInfoSchema>
export type VerifyLocationInput = z.infer<typeof VerifyLocationInputSchema>
export type VerifyUploadLocationInput = z.infer<typeof VerifyUploadLocationInputSchema>
export type CheckVpnInput = z.infer<typeof CheckVpnInputSchema>
export type VerifyLocationResult = z.infer<typeof VerifyLocationResultSchema>
export type CheckVpnResult = z.infer<typeof CheckVpnResultSchema>
export type VpnGateMode = z.infer<typeof VpnGateModeSchema>
export type VpnGateDecision = z.infer<typeof VpnGateDecisionSchema>
export type DisputeVpnBlockInput = z.infer<typeof DisputeVpnBlockInputSchema>
export type DisputeVpnBlockResult = z.infer<typeof DisputeVpnBlockResultSchema>
export type LobbyLocationStatusInput = z.infer<typeof LobbyLocationStatusInputSchema>
export type LobbyLocationStatusResult = z.infer<typeof LobbyLocationStatusResultSchema>

/**
 * Stable machine-readable code carried in `error.data.code` when
 * `documentReviewRequest.create` rejects a notarization request because the caller has no
 * recent allowed upload location verification (server enforcement, flag-controlled).
 */
export const UPLOAD_LOCATION_VERIFICATION_REQUIRED_CODE = "UPLOAD_LOCATION_VERIFICATION_REQUIRED"

/** User-facing message for that rejection. Safe to show as is; leaks no location detail. */
export const UPLOAD_LOCATION_VERIFICATION_REQUIRED_MESSAGE =
	"Please verify your location again to submit this request."
