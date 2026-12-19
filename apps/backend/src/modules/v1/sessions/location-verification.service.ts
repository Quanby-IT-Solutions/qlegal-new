import { Injectable, Logger } from "@nestjs/common"
import { randomUUID } from "node:crypto"
import { ORPCError } from "@orpc/server"
import { and, desc, eq, gte, inArray, isNull } from "drizzle-orm"
import type { Request } from "express"

import type {
	CheckVpnInput,
	CheckVpnResult,
	DisputeVpnBlockInput,
	DisputeVpnBlockResult,
	LobbyLocationStatusResult,
	LocationReason,
	VerifyLocationInput,
	VerifyLocationResult,
	VerifyUploadLocationInput,
	VpnGateDecision,
	VpnGateMode,
} from "@repo/contracts"
import {
	appointments,
	auditEvents,
	commissionHearingOppositions,
	commissionHearingRooms,
	enpCommissionApplications,
	subOrgs,
	tickets,
	users,
} from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import {
	recordLocationAdvisorySignal,
	recordLocationVerdict,
	recordUploadLocationEvent,
} from "@/common/metrics/observe-location-verdict"
import type { QlegalRole, QlegalSessionContext } from "@/common/session/qlegal-session.types"
import { env } from "@/config/env.config"

import {
	resolveEffectiveClientIp,
	resolveHardenedEffectiveClientIp,
	type EffectiveClientIpResult,
	type TrustedProxyConfig,
} from "./lib/get-client-ip"
import { getCountryFromCoordinates } from "./lib/google-maps-geocode"
import { checkIpApi, type IpApiCheckResult } from "./lib/ip-api-client"
import {
	type LocationVerificationResult,
	type QlegalRoleForLocation,
} from "./lib/location-verification"
import { decidePhilippinesLocation } from "./lib/philippines-location-decision"
import { checkVpnStatus, type ProxyCheckIpData, type VpnCheckResult } from "./lib/proxycheck-client"
import { isSessionDevRelaxLocation } from "./lib/session-dev-relax-location"
import { manilaCalendarDate } from "./lib/manila-calendar-date"
import { UPLOAD_LOCATION_AUDIT_EVENT } from "./lib/upload-location-guard"
import {
	decideGpsFirstVerify,
	decideQuickVpnCheck,
	GPS_FIRST_NETWORK_WARNING,
	isVpnOrProxyActive,
	resolveIpCountryCode,
	vpnDetectionIpInfo,
	vpnProviderSummary,
	type VpnPolicyDecision,
} from "./lib/vpn-detection"

const SESSION_LOCATION_AUDIT_EVENT = "session_location_verify"
const SESSION_LOCATION_DISPUTE_AUDIT_EVENT = "session_location_vpn_disputed"
/** What a verification attempt is recorded against: a lobby appointment, or a client upload. */
type VerificationTarget = { kind: "appointment"; appointmentId: string } | { kind: "upload" }

interface VerificationRunParams {
	ctx: QlegalSessionContext
	req: Request
	latitude: number
	longitude: number
	accuracyMeters?: number
	browserPublicIp?: string
	vpnDetectionEnabled: boolean
	target: VerificationTarget
	/** Log fragment identifying the target, e.g. `appointmentId=…`. */
	scope: string
	resolveClientIp: (
		req: Request,
		browserPublicIp?: string | null,
		config?: TrustedProxyConfig
	) => EffectiveClientIpResult
}

interface SessionLocationAuditPayload {
	appointmentId?: string
	allowed?: boolean
	reason?: string
	countryCode?: string | null
	accuracyMeters?: number | null
	clientIp?: string | null
	requestId?: string
	errorCode?: string | null
	details?: VerifyLocationResult["details"]
	vpnDetails?: unknown
	ipApiDetails?: unknown
	stage?: "check_vpn" | "verify_location"
	decision?: VpnGateDecision
	gateMode?: VpnGateMode
	reputationFlagged?: boolean
	/** Policy reason (`confirmed_vpn_gps_ph`, `ip_country_mismatch_gps_ph`, …). */
	vpnReason?: string | null
	providerSummary?: unknown
	vpnWarning?: string | null
}

/** Drop the country fields (name and ISO code) from a proxycheck record before it leaves the server. */
function withoutProviderCountry(data: ProxyCheckIpData | null): ProxyCheckIpData | null {
	if (!data) return data
	// eslint-disable-next-line @typescript-eslint/no-unused-vars
	const { country, isocode, ...rest } = data
	return rest
}

async function checkIpReputation(ip: string) {
	const [ipApiData, vpnCheck] = await Promise.all([checkIpApi(ip), checkVpnStatus(ip)])
	return {
		ipApiData,
		vpnCheck,
		ipData: vpnCheck.ipData,
		isVpn: isVpnOrProxyActive(ipApiData, vpnCheck),
		countryCode: resolveIpCountryCode(ipApiData, vpnCheck.ipData),
	}
}

/**
 * Map the q-legal session context role to the role union used by the location
 * rules. `none` and unknown roles fall through to PRINCIPAL semantics so we
 * never accidentally lock anyone out who has somehow made it into the lobby.
 */
function readVpnGateMode(): VpnGateMode {
	return env.SESSION_VPN_GATE_MODE === "strict" ? "strict" : "gps_first"
}

function trustedProxyConfig(): TrustedProxyConfig {
	const hops = env.SESSION_TRUSTED_PROXY_HOPS
	const raw = env.SESSION_TRUSTED_PROXY_CIDRS
	const cidrs =
		typeof raw === "string"
			? raw
					.split(",")
					.map(entry => entry.trim())
					.filter(Boolean)
			: undefined
	return {
		hops: typeof hops === "number" && hops >= 1 ? hops : 1,
		cidrs: cidrs && cidrs.length > 0 ? cidrs : undefined,
	}
}

/**
 * Rows the dispute button can attach to. Includes pre-GPS warnings, because that
 * check used to block without writing `reason: vpn_detected` and the modal then
 * answered "No recent VPN block found".
 */
function isDisputableVpnAudit(payload: SessionLocationAuditPayload): boolean {
	if (payload.reason === "vpn_detected" || payload.decision === "block") return true
	if (payload.stage === "check_vpn" && payload.decision === "warn") return true
	if (payload.stage === "check_vpn" && payload.reputationFlagged === true) return true
	return false
}

function mapRoleForLocation(role: QlegalSessionContext["role"]): QlegalRoleForLocation {
	if (role === "enp") return "enp"
	if (role === "client") return "client"
	if (role === "admin" || role === "super_admin") return "admin"
	if (role === "sub_org_admin") return "sub_org_admin"
	return "client"
}

@Injectable()
export class LocationVerificationService {
	private readonly log = new Logger(LocationVerificationService.name)

	async verifyLocation(
		ctx: QlegalSessionContext | null,
		req: Request,
		input: VerifyLocationInput
	): Promise<VerifyLocationResult> {
		if (!ctx?.userId) {
			throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
		}

		const access = await this.assertAppointmentAccess(ctx.userId, input.appointmentId, ctx)
		const isConsultation = access.appointmentPurpose === "consultation"

		return this.runVerification({
			ctx,
			req,
			latitude: input.latitude,
			longitude: input.longitude,
			accuracyMeters: input.accuracyMeters,
			browserPublicIp: input.browserPublicIp,
			vpnDetectionEnabled: !isConsultation && env.SESSION_VPN_DETECTION_ENABLED === "true",
			target: { kind: "appointment", appointmentId: input.appointmentId },
			scope: `appointmentId=${input.appointmentId}`,
			resolveClientIp: resolveEffectiveClientIp,
		})
	}

	/**
	 * Upload-scoped verification (client document upload, notarization only). Same geocode,
	 * PH-country decision and VPN lanes as {@link verifyLocation}, but with no appointment: the
	 * caller only needs to be authenticated. Every attempt is recorded as an `upload_location_verify`
	 * audit row (allowed or not), whether or not server enforcement is enabled, so turning the flag
	 * on later needs no re-verification. Uses the hardened client-IP helper.
	 */
	async verifyUploadLocation(
		ctx: QlegalSessionContext | null,
		req: Request,
		input: VerifyUploadLocationInput
	): Promise<VerifyLocationResult> {
		if (!ctx?.userId) {
			throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
		}

		return this.runVerification({
			ctx,
			req,
			latitude: input.latitude,
			longitude: input.longitude,
			accuracyMeters: input.accuracyMeters,
			browserPublicIp: input.browserPublicIp,
			vpnDetectionEnabled: env.SESSION_VPN_DETECTION_ENABLED === "true",
			target: { kind: "upload" },
			scope: "scope=upload",
			resolveClientIp: resolveHardenedEffectiveClientIp,
		})
	}

	private async runVerification(params: VerificationRunParams): Promise<VerifyLocationResult> {
		if (isSessionDevRelaxLocation(env.NODE_ENV, env.SESSION_DEV_RELAX_LOCATION)) {
			return {
				allowed: true,
				reason: "in_philippines",
				details: { isInPhilippines: true, countryCode: "PH" },
			}
		}

		const { ctx, req, latitude, longitude, accuracyMeters, browserPublicIp, target, scope } = params
		const userId = ctx.userId
		const role = mapRoleForLocation(ctx.role)
		const timestamp = new Date().toISOString()
		const requestId = randomUUID()
		const maxAccuracy = env.SESSION_GPS_MAX_ACCURACY_M
		const requireCountry = env.SESSION_REQUIRE_COUNTRY.toUpperCase()
		const vpnDetectionEnabled = params.vpnDetectionEnabled

		let ipData: ProxyCheckIpData | null = null
		let ipApiData: IpApiCheckResult | null = null
		let clientIp: string | null = null
		let storedVpnCheck: VpnCheckResult | null = null
		const gateMode = readVpnGateMode()
		const appointmentId = target.kind === "appointment" ? target.appointmentId : undefined

		try {
			if (accuracyMeters !== undefined && accuracyMeters > maxAccuracy) {
				this.log.warn(`GPS_ACCURACY_ADVISORY userId=${userId} ${scope} accuracy=${accuracyMeters}m`)
			}

			let browserIpCountryCode: string | null = null
			let pathMismatchFlagged = false
			if (vpnDetectionEnabled) {
				const effective = params.resolveClientIp(req, browserPublicIp, trustedProxyConfig())
				clientIp = effective.ip

				if (effective.ipPathMismatch && effective.browserIp) {
					this.log.warn(
						`VPN_IP_PATH_MISMATCH userId=${userId} ${scope} headerIp=${effective.headerIp} browserIp=${effective.browserIp}`
					)
					const browserCheck = await checkIpReputation(effective.browserIp)
					browserIpCountryCode = browserCheck.countryCode

					if (gateMode === "strict" && browserCheck.isVpn) {
						const result: VerifyLocationResult = {
							allowed: false,
							reason: "vpn_detected",
							vpnDetails: browserCheck.ipData,
							ipApiDetails: browserCheck.ipApiData,
							clientIp: effective.browserIp,
							gateMode,
							vpnDecision: "block",
							debugInfo: {
								errorCode: "VPN_IP_PATH_MISMATCH",
								// Addresses stay in the VPN_IP_PATH_MISMATCH server log, not in the response.
								errorMessage: "The network path of this request matches a VPN or proxy",
								userMessage: "Turn off your VPN or proxy before verifying location.",
								suggestedAction:
									"Disconnect VPN or proxy services and browser proxy extensions, then tap Try again.",
								timestamp,
								requestId,
							},
						}
						return this.emitAudit(ctx, result, {
							target,
							clientIp: effective.browserIp,
							ipApiData: browserCheck.ipApiData,
							ipData: browserCheck.ipData,
							requestId,
							accuracyMeters,
							decision: "block",
							reputationFlagged: true,
						})
					}

					if (gateMode === "gps_first" && browserCheck.isVpn) {
						pathMismatchFlagged = true
						this.logVpnDecision({
							action: "warning",
							mode: gateMode,
							stage: "verify_location",
							userId,
							appointmentId,
							clientIp: effective.browserIp,
							reason: "ip_path_mismatch",
							ipApi: browserCheck.ipApiData,
							proxycheck: browserCheck.vpnCheck,
						})
					}
				}

				if (!clientIp) {
					this.log.warn(`CLIENT_IP_UNKNOWN userId=${userId} ${scope} timestamp=${timestamp}`)
				}

				if (clientIp) {
					ipApiData = await checkIpApi(clientIp)
					const vpnCheck = await checkVpnStatus(clientIp)
					storedVpnCheck = vpnCheck
					ipData = vpnCheck.ipData

					if (gateMode === "strict" && isVpnOrProxyActive(ipApiData, vpnCheck)) {
						this.log.log(
							`VPN_DETECTED userId=${userId} ${scope} clientIp=${clientIp} proxycheck=${vpnCheck.isVpn} ipApiProxy=${ipApiData.isProxy}`
						)
						const result: VerifyLocationResult = {
							allowed: false,
							reason: "vpn_detected",
							vpnDetails: ipData,
							ipApiDetails: ipApiData,
							clientIp: clientIp ?? undefined,
							gateMode,
							vpnDecision: "block",
						}
						return this.emitAudit(ctx, result, {
							target,
							clientIp,
							ipApiData,
							ipData,
							requestId,
							accuracyMeters,
							decision: "block",
							reputationFlagged: true,
						})
					}

					if (!ipApiData.checked && !vpnCheck.checked) {
						this.log.warn(`VPN_CHECK_UNAVAILABLE userId=${userId} ${scope}`)
					}
				}
			}

			const { countryCode, formattedAddress, parsedAddress, error } =
				await getCountryFromCoordinates(latitude, longitude)

			if (!countryCode) {
				const status = error?.status ?? "UNKNOWN"
				const message = error?.message ?? "Unable to determine country from coordinates"
				// The provider's raw error_message is kept here, in the server log, and never returned.
				this.log.error(
					`GEOCODE_LOOKUP_FAILED status=${status} statusCode=${error?.statusCode ?? "n/a"} userId=${userId} ${scope} requestId=${requestId} providerMessage=${JSON.stringify(message)}`
				)

				const result = this.buildGeocodingErrorResult({
					status,
					formattedAddress,
					timestamp,
					requestId,
					clientIp,
				})
				return this.emitAudit(ctx, result, {
					target,
					clientIp,
					ipApiData,
					ipData,
					requestId,
					accuracyMeters,
				})
			}

			const gpsCountryCode = countryCode.toUpperCase()
			// Compare the effective-IP country first and only fall back to the browser-IP
			// country when the effective lane produced nothing. Treating the two as equals
			// meant a harmless carrier-geolocation difference on one lane blocked the user
			// even when the lane we actually verified against agreed with GPS.
			const networkCountryCode =
				resolveIpCountryCode(ipApiData, ipData) ?? browserIpCountryCode ?? null
			const gpsCountryComparable = /^[A-Z]{2}$/.test(gpsCountryCode)
			const ipCountryCode =
				gpsCountryComparable && networkCountryCode && networkCountryCode !== gpsCountryCode
					? networkCountryCode
					: null

			let pendingVpn: VpnPolicyDecision | null = null
			if (vpnDetectionEnabled && gateMode === "gps_first") {
				pendingVpn = decideGpsFirstVerify({
					ipApi: ipApiData,
					proxycheck: storedVpnCheck,
					gpsCountry: countryCode,
					requireCountry,
				})
				if (pathMismatchFlagged && pendingVpn.decision === "allow") {
					pendingVpn = {
						...pendingVpn,
						decision: "warn",
						reputationFlagged: true,
						reason: "ip_path_mismatch",
					}
				}
				if (pendingVpn.decision === "block") {
					const errorCode = pendingVpn.errorCode ?? "VPN_DETECTED"
					this.logVpnDecision({
						action: "block",
						mode: gateMode,
						stage: "verify_location",
						userId,
						appointmentId,
						clientIp,
						reason: pendingVpn.reason,
						ipApi: ipApiData,
						proxycheck: storedVpnCheck,
					})
					const outsideCountry = errorCode === "VPN_CONFIRMED_OUTSIDE_COUNTRY"
					const gpsUnavailable = errorCode === "VPN_CONFIRMED_GPS_UNAVAILABLE"
					const result: VerifyLocationResult = {
						allowed: false,
						reason: "vpn_detected",
						vpnDetails: ipData,
						ipApiDetails: ipApiData,
						clientIp: clientIp ?? undefined,
						gateMode,
						vpnDecision: "block",
						debugInfo: {
							errorCode,
							errorMessage: outsideCountry
								? "Confirmed VPN or TOR exit while the device is outside the required country"
								: gpsUnavailable
									? "Confirmed VPN or TOR exit and the device did not provide a location"
									: "Network country does not match GPS country",
							userMessage: outsideCountry
								? "Your device location is outside the Philippines. Entry stays blocked while this network is a VPN or TOR exit."
								: gpsUnavailable
									? "We couldn't confirm a device location in the Philippines, and this network is a VPN or TOR exit."
									: "Your network and your device location don't agree. Turn off any VPN or private relay, then try again. If you aren't using one, use the report option.",
							suggestedAction: outsideCountry
								? "Try again from inside the Philippines. Turn off any VPN or private relay if you are using one."
								: "Turn off VPN, iCloud Private Relay, or Cloudflare WARP, allow location access, then try again.",
							timestamp,
							requestId,
						},
					}
					return this.emitAudit(ctx, result, {
						target,
						clientIp,
						ipApiData,
						ipData,
						requestId,
						accuracyMeters,
						decision: "block",
						reputationFlagged: true,
						vpnReason: pendingVpn.reason,
					})
				}
			}

			if (gateMode === "strict" && ipCountryCode) {
				this.log.warn(
					`VPN_COUNTRY_MISMATCH userId=${userId} ${scope} ipCountry=${ipCountryCode} geoCountry=${countryCode} clientIp=${clientIp ?? "unknown"}`
				)
				const result: VerifyLocationResult = {
					allowed: false,
					reason: "vpn_detected",
					// The detected network country is never returned: the audit row below keeps the
					// full provider data, the response carries it with the country fields removed.
					vpnDetails: withoutProviderCountry(ipData),
					ipApiDetails: ipApiData ? { ...ipApiData, countryCode: null } : ipApiData,
					clientIp: clientIp ?? undefined,
					gateMode,
					vpnDecision: "block",
					debugInfo: {
						errorCode: "VPN_COUNTRY_MISMATCH",
						// The detected countries stay in the VPN_COUNTRY_MISMATCH server log only.
						errorMessage: "Network location does not match device location",
						userMessage:
							"Turn off your VPN or proxy. Your network location and GPS location must match.",
						suggestedAction:
							"Disconnect VPN or proxy services and browser proxy extensions, then tap Try again.",
						timestamp,
						requestId,
					},
				}
				return this.emitAudit(ctx, result, {
					target,
					clientIp,
					ipApiData,
					ipData,
					requestId,
					accuracyMeters,
				})
			}

			const verification: LocationVerificationResult = decidePhilippinesLocation({
				role,
				latitude,
				longitude,
				accuracyMeters,
				countryCode,
				requiredCountry: requireCountry,
			})

			if (verification.details) {
				verification.details.countryCode = countryCode
				verification.details.formattedAddress = formattedAddress ?? undefined
			} else {
				verification.details = {
					countryCode,
					formattedAddress: formattedAddress ?? undefined,
				}
			}

			const vpnWarning = pendingVpn?.decision === "warn" ? GPS_FIRST_NETWORK_WARNING : undefined
			if (pendingVpn?.decision === "warn") {
				recordLocationAdvisorySignal("vpn_gate_warning")
				this.logVpnDecision({
					action: "warning",
					mode: gateMode,
					stage: "verify_location",
					userId,
					appointmentId,
					clientIp,
					reason: pendingVpn.reason,
					ipApi: ipApiData,
					proxycheck: storedVpnCheck,
				})
			}

			const result: VerifyLocationResult = {
				...verification,
				ipApiDetails: ipApiData,
				parsedAddress: parsedAddress ?? null,
				clientIp: clientIp ?? undefined,
				gateMode: vpnDetectionEnabled ? gateMode : undefined,
				vpnDecision: pendingVpn?.decision,
				vpnWarning,
			}
			return this.emitAudit(ctx, result, {
				target,
				clientIp,
				ipApiData,
				ipData,
				requestId,
				accuracyMeters,
				countryCode,
				decision: pendingVpn?.decision,
				reputationFlagged: pendingVpn?.reputationFlagged,
				vpnReason: pendingVpn?.reason ?? null,
			})
		} catch (error) {
			this.log.error(`SERVER_ERROR userId=${userId} ${scope} requestId=${requestId}`, error)
			const result: VerifyLocationResult = {
				allowed: false,
				reason: "server_error",
				debugInfo: {
					errorCode: "SERVER_ERROR",
					// The cause is in the SERVER_ERROR log above, never in the response.
					errorMessage: "Unexpected server error",
					userMessage: "An unexpected server error occurred during location verification.",
					suggestedAction: "Please retry. If the issue persists, contact support.",
					timestamp,
					requestId,
				},
			}
			return this.emitAudit(ctx, result, {
				target,
				clientIp,
				ipApiData,
				ipData,
				requestId,
				accuracyMeters,
			})
		}
	}

	/**
	 * Returns whether this user already passed lobby location verification for the
	 * appointment within the configured TTL (survives HyperVerge full-page redirect).
	 */
	async getLobbyStatus(
		ctx: QlegalSessionContext | null,
		appointmentId: string
	): Promise<LobbyLocationStatusResult> {
		if (!ctx?.userId) {
			throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
		}

		await this.assertAppointmentAccess(ctx.userId, appointmentId, ctx)

		const recent = await getRecentAllowedLocationAudit(ctx.userId, appointmentId)
		if (!recent) {
			return { verified: false }
		}

		const payload = recent.payload
		const reason = (payload.reason as LocationReason | undefined) ?? "in_philippines"

		return {
			verified: true,
			verifiedAt: recent.occurredAt.toISOString(),
			reusedFromToday: recent.reusedFromToday,
			result: {
				allowed: true,
				reason,
				details: payload.details ?? {
					countryCode: payload.countryCode ?? undefined,
					isInPhilippines: payload.countryCode?.toUpperCase() === "PH",
				},
				clientIp: payload.clientIp ?? undefined,
			},
		}
	}

	async checkVpn(
		ctx: QlegalSessionContext | null,
		req: Request,
		input: CheckVpnInput = {}
	): Promise<CheckVpnResult> {
		if (!ctx?.userId) {
			throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
		}
		if (input.appointmentId) {
			await this.assertAppointmentAccess(ctx.userId, input.appointmentId, ctx)
		}

		const gateMode = readVpnGateMode()
		const requestId = randomUUID()
		const browserPublicIp = input.browserPublicIp

		const finish = async (
			result: CheckVpnResult,
			audit: {
				clientIp: string | null
				ipApi: IpApiCheckResult | null
				proxycheck: VpnCheckResult | null
			}
		): Promise<CheckVpnResult> => {
			const decision = result.decision ?? "allow"
			this.logVpnDecision({
				action:
					decision === "block"
						? "block"
						: decision === "warn"
							? "warning"
							: decision === "inconclusive"
								? "inconclusive"
								: "allow",
				mode: gateMode,
				stage: "check_vpn",
				userId: ctx.userId,
				appointmentId: input.appointmentId,
				clientIp: audit.clientIp,
				reason: result.reason ?? decision,
				ipApi: audit.ipApi,
				proxycheck: audit.proxycheck,
			})
			await this.emitCheckVpnAudit(ctx, result, {
				appointmentId: input.appointmentId,
				clientIp: audit.clientIp,
				ipApi: audit.ipApi,
				proxycheck: audit.proxycheck,
				requestId,
			})
			return result
		}

		if (env.SESSION_VPN_DETECTION_ENABLED !== "true") {
			return finish(
				{
					checked: false,
					isVpn: false,
					message: "VPN detection is disabled",
					ipInfo: null,
					gateMode,
					decision: "allow",
					reputationFlagged: false,
					warning: null,
					reason: "detection_disabled",
				},
				{ clientIp: null, ipApi: null, proxycheck: null }
			)
		}

		const effective = resolveEffectiveClientIp(req, browserPublicIp, trustedProxyConfig())
		const clientIp = effective.ip
		let pathMismatchFlagged = false
		let pathIpApi: IpApiCheckResult | null = null
		let pathProxycheck: VpnCheckResult | null = null

		if (effective.ipPathMismatch && effective.browserIp) {
			this.log.warn(
				`VPN_IP_PATH_MISMATCH checkVpn headerIp=${effective.headerIp} browserIp=${effective.browserIp}`
			)
			const browserCheck = await checkIpReputation(effective.browserIp)
			if (browserCheck.isVpn) {
				pathMismatchFlagged = true
				pathIpApi = browserCheck.ipApiData
				pathProxycheck = browserCheck.vpnCheck
				if (gateMode === "strict") {
					return finish(
						{
							checked: true,
							isVpn: true,
							ipInfo: vpnDetectionIpInfo(browserCheck.ipApiData, browserCheck.vpnCheck),
							gateMode,
							decision: "block",
							reputationFlagged: true,
							warning: null,
							reason: "ip_path_mismatch",
						},
						{
							clientIp: effective.browserIp,
							ipApi: browserCheck.ipApiData,
							proxycheck: browserCheck.vpnCheck,
						}
					)
				}
			}
		}

		if (!clientIp) {
			return finish(
				{
					checked: false,
					isVpn: false,
					message: "Could not determine client IP",
					ipInfo: null,
					gateMode,
					decision: "inconclusive",
					reputationFlagged: false,
					warning: null,
					reason: "client_ip_unknown",
				},
				{ clientIp: null, ipApi: pathIpApi, proxycheck: pathProxycheck }
			)
		}

		const ipApiCheckResult =
			pathIpApi && clientIp === effective.browserIp ? pathIpApi : await checkIpApi(clientIp)
		const vpnCheckResult =
			pathProxycheck && clientIp === effective.browserIp
				? pathProxycheck
				: await checkVpnStatus(clientIp)
		let policy = decideQuickVpnCheck(ipApiCheckResult, vpnCheckResult, gateMode)
		if (gateMode === "gps_first" && pathMismatchFlagged && policy.decision === "allow") {
			policy = {
				...policy,
				decision: "warn",
				reputationFlagged: true,
				reason: "ip_path_mismatch",
			}
		}
		const hardBlock = policy.decision === "block"
		const warning = policy.decision === "warn" ? GPS_FIRST_NETWORK_WARNING : null
		if (policy.decision === "inconclusive") {
			this.log.warn(
				`VPN check inconclusive for ${clientIp}: ip-api=${ipApiCheckResult.message ?? "unknown"}, proxycheck=${vpnCheckResult.message ?? "unknown"}`
			)
		}

		return finish(
			{
				checked: true,
				isVpn: hardBlock,
				ipInfo:
					policy.decision === "allow" ? null : vpnDetectionIpInfo(ipApiCheckResult, vpnCheckResult),
				gateMode,
				decision: policy.decision,
				reputationFlagged: policy.reputationFlagged,
				warning,
				reason: policy.reason,
			},
			{ clientIp, ipApi: ipApiCheckResult, proxycheck: vpnCheckResult }
		)
	}

	/**
	 * Record a VPN block the caller believes is wrong, and open a support ticket.
	 *
	 * VPN detection reads third-party reputation data about shared carrier NAT
	 * addresses, so a false positive is always possible and no amount of tuning
	 * removes that. Without this the block is a dead end — the dialog offers only
	 * "try again" and "go back to appointments" — so a wrongly-blocked user loses
	 * their appointment and we only hear about it anecdotally. The dispute carries
	 * the provider evidence to support and leaves an audit trail against the exact
	 * verification that blocked.
	 */
	async disputeVpnBlock(
		ctx: QlegalSessionContext | null,
		input: DisputeVpnBlockInput
	): Promise<DisputeVpnBlockResult> {
		if (!ctx?.userId) {
			throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
		}

		await this.assertAppointmentAccess(ctx.userId, input.appointmentId, ctx)

		const blocked = await findRecentVpnBlockAudit(ctx.userId, input.appointmentId)
		if (!blocked) {
			throw new ORPCError("BAD_REQUEST", {
				message: "No recent VPN block found for this appointment.",
			})
		}

		const requestId = blocked.payload.requestId ?? null
		const evidence = describeVpnBlockEvidence(blocked.payload)

		this.log.warn(
			`VPN_BLOCK_DISPUTED userId=${ctx.userId} appointmentId=${input.appointmentId} requestId=${requestId} clientIp=${blocked.payload.clientIp ?? "unknown"} errorCode=${blocked.payload.errorCode ?? "none"}`
		)
		recordLocationVerdict({
			reason: "vpn_disputed",
			allowed: false,
			errorCode: blocked.payload.errorCode,
		})

		const ticketId = await this.openVpnDisputeTicket({
			ctx,
			input,
			blockedAt: blocked.occurredAt,
			requestId,
			evidence,
		})

		await this.emitDisputeAudit(ctx, input, requestId, ticketId, blocked.payload)

		return {
			recorded: true,
			ticketId,
			requestId,
			message: ticketId
				? "Thanks — we logged the network details and support will follow up."
				: "Thanks — we logged the network details for review.",
		}
	}

	/** Reuses the existing support queue rather than introducing a dispute table. */
	private async openVpnDisputeTicket(args: {
		ctx: QlegalSessionContext
		input: DisputeVpnBlockInput
		blockedAt: Date
		requestId: string | null
		evidence: string
	}): Promise<number | null> {
		try {
			const [account] = await db
				.select({ name: users.name, email: users.email })
				.from(users)
				.where(eq(users.id, args.ctx.userId))
				.limit(1)

			if (!account?.email) {
				this.log.error(
					`VPN_DISPUTE_TICKET_SKIPPED userId=${args.ctx.userId} — no email on the account`
				)
				return null
			}

			const concern = [
				"A user was blocked from a session lobby by the VPN/proxy check and reports they are not using a VPN.",
				"",
				`Appointment: ${args.input.appointmentId}`,
				`Blocked at: ${args.blockedAt.toISOString()}`,
				`Verification request id: ${args.requestId ?? "unknown"}`,
				"",
				"Network evidence recorded at the time of the block:",
				args.evidence,
				"",
				`User note: ${args.input.note?.trim() || "(none provided)"}`,
			].join("\n")

			const [ticket] = await db
				.insert(tickets)
				.values({
					name: account.name ?? "Unknown",
					email: account.email,
					subject: "Lobby blocked by VPN check — user reports no VPN",
					priority: "high",
					concern,
					category: "technical",
					authorId: args.ctx.userId,
				})
				.returning({ id: tickets.id })

			return ticket?.id ?? null
		} catch (error) {
			// The dispute itself is still worth recording even if the ticket insert fails.
			this.log.error("Failed to open VPN dispute ticket", error)
			return null
		}
	}

	private async emitDisputeAudit(
		ctx: QlegalSessionContext,
		input: DisputeVpnBlockInput,
		requestId: string | null,
		ticketId: number | null,
		blockedPayload: SessionLocationAuditPayload
	): Promise<void> {
		try {
			await db.insert(auditEvents).values({
				id: randomUUID(),
				actorUserId: ctx.userId,
				subOrgId: ctx.subOrgIds[0] ?? null,
				eventType: SESSION_LOCATION_DISPUTE_AUDIT_EVENT,
				targetTable: "appointments",
				targetId: input.appointmentId,
				payload: {
					appointmentId: input.appointmentId,
					disputedRequestId: requestId,
					ticketId,
					note: input.note?.trim() ?? null,
					blockedReason: blockedPayload.reason ?? null,
					blockedErrorCode: blockedPayload.errorCode ?? null,
					clientIp: blockedPayload.clientIp ?? null,
					vpnDetails: blockedPayload.vpnDetails ?? null,
					ipApiDetails: blockedPayload.ipApiDetails ?? null,
				},
				occurredAt: new Date(),
			})
		} catch (error) {
			this.log.error("Failed to emit session_location_vpn_disputed audit event", error)
		}
	}

	/**
	 * Caller must be a party (or guest signer) for the appointment they claim to be verifying.
	 * Returns purpose so verifyLocation can skip VPN lanes for consultation.
	 */
	private async assertAppointmentAccess(
		userId: string,
		appointmentId: string,
		ctx?: QlegalSessionContext
	): Promise<{ appointmentPurpose: string | null }> {
		const [apt] = await db
			.select({
				enpUserId: appointments.enpUserId,
				clientUserId: appointments.clientUserId,
				kind: appointments.kind,
				appointmentPurpose: appointments.appointmentPurpose,
			})
			.from(appointments)
			.where(eq(appointments.id, appointmentId))
			.limit(1)

		if (!apt) {
			throw new ORPCError("NOT_FOUND", { message: "Appointment not found" })
		}

		const accessMeta = {
			appointmentPurpose: apt.appointmentPurpose ?? null,
		}

		const isParty = userId === apt.enpUserId || userId === apt.clientUserId
		if (isParty) return accessMeta

		if (apt.kind === "commission_hearing") {
			const [hearingParty] = await db
				.select({
					enaUserId: commissionHearingRooms.enaUserId,
					applicantUserId: commissionHearingRooms.applicantUserId,
					subOrgId: enpCommissionApplications.subOrgId,
				})
				.from(enpCommissionApplications)
				.innerJoin(
					commissionHearingRooms,
					eq(commissionHearingRooms.applicationId, enpCommissionApplications.id)
				)
				.where(eq(enpCommissionApplications.summaryHearingAppointmentId, appointmentId))
				.limit(1)
			if (
				hearingParty &&
				(hearingParty.enaUserId === userId || hearingParty.applicantUserId === userId)
			) {
				return accessMeta
			}

			const access = await this.resolveHearingAdminAccess(userId, ctx)

			if (access.role === "admin" || access.role === "super_admin") {
				if (hearingParty) return accessMeta
			}
			if (
				access.role === "sub_org_admin" &&
				hearingParty &&
				access.subOrgIds.includes(hearingParty.subOrgId)
			) {
				return accessMeta
			}

			const [oppositor] = await db
				.select({ id: commissionHearingOppositions.id })
				.from(commissionHearingOppositions)
				.innerJoin(
					commissionHearingRooms,
					eq(commissionHearingRooms.id, commissionHearingOppositions.hearingRoomId)
				)
				.innerJoin(
					enpCommissionApplications,
					eq(enpCommissionApplications.id, commissionHearingRooms.applicationId)
				)
				.where(
					and(
						eq(enpCommissionApplications.summaryHearingAppointmentId, appointmentId),
						eq(commissionHearingOppositions.oppositorUserId, userId)
					)
				)
				.limit(1)
			if (oppositor) return accessMeta

			throw new ORPCError("FORBIDDEN", { message: "You cannot access this appointment" })
		}

		// Guests still need a recent location audit row; we permit verification without
		// matching them to the appointment row directly (the lobby gate already
		// validates their guest invite token).
		return accessMeta
	}

	/** When oRPC omits hydrated `qlegal`, re-read platform_role for ENA-capable admins. */
	private async resolveHearingAdminAccess(
		userId: string,
		ctx?: QlegalSessionContext
	): Promise<{ role: QlegalRole; subOrgIds: string[] }> {
		const role = ctx?.role
		const subOrgIds = ctx?.subOrgIds ?? []
		if (role === "admin" || role === "super_admin" || role === "sub_org_admin") {
			return { role, subOrgIds }
		}

		const [userRow] = await db
			.select({ platformRole: users.platformRole })
			.from(users)
			.where(eq(users.id, userId))
			.limit(1)
		const platformRole = userRow?.platformRole
		if (
			platformRole !== "admin" &&
			platformRole !== "super_admin" &&
			platformRole !== "sub_org_admin"
		) {
			return { role: role ?? "none", subOrgIds }
		}

		if (platformRole !== "sub_org_admin") {
			return { role: platformRole, subOrgIds }
		}

		if (subOrgIds.length > 0) {
			return { role: platformRole, subOrgIds }
		}

		const owned = await db
			.select({ id: subOrgs.id })
			.from(subOrgs)
			.where(and(eq(subOrgs.ownerId, userId), isNull(subOrgs.deletedAt)))
		return { role: platformRole, subOrgIds: owned.map(row => row.id) }
	}

	private buildGeocodingErrorResult(args: {
		status: string
		formattedAddress: string | null
		timestamp: string
		requestId: string
		clientIp: string | null
	}): VerifyLocationResult {
		const { status, formattedAddress, timestamp, requestId, clientIp } = args
		const baseDetails = {
			isInPhilippines: false,
			formattedAddress: formattedAddress ?? undefined,
		}
		const baseClientIp = clientIp ?? undefined

		if (status === "OVER_DAILY_LIMIT" || status === "OVER_QUERY_LIMIT") {
			return {
				allowed: false,
				reason: "google_maps_api_error",
				details: baseDetails,
				debugInfo: {
					errorCode: "GOOGLE_MAPS_QUOTA_EXCEEDED",
					errorMessage: "Location lookup quota exceeded",
					userMessage: "Location verification service is temporarily at capacity.",
					suggestedAction: "Please retry in a few minutes or contact support if this persists.",
					timestamp,
					apiStatusCode: status,
					requestId,
				},
				clientIp: baseClientIp,
			}
		}

		if (status === "REQUEST_DENIED") {
			return {
				allowed: false,
				reason: "google_maps_api_error",
				details: baseDetails,
				debugInfo: {
					errorCode: "GOOGLE_MAPS_REQUEST_DENIED",
					errorMessage: "Location lookup request was denied",
					userMessage: "Location service configuration is currently unavailable.",
					suggestedAction:
						"Please contact support and share the request ID shown in technical details.",
					timestamp,
					apiStatusCode: status,
					requestId,
				},
				clientIp: baseClientIp,
			}
		}

		if (status === "ZERO_RESULTS") {
			return {
				allowed: false,
				reason: "location_unknown",
				details: baseDetails,
				debugInfo: {
					errorCode: "GOOGLE_MAPS_ZERO_RESULTS",
					errorMessage: "Coordinates appear to be in an unmapped area",
					userMessage: "We could not match your coordinates to a known address.",
					suggestedAction: "Move to an open area with stronger GPS signal and try again.",
					timestamp,
					apiStatusCode: status,
					requestId,
				},
				clientIp: baseClientIp,
			}
		}

		if (status === "NETWORK_ERROR" || status === "HTTP_ERROR") {
			return {
				allowed: false,
				reason: "server_error",
				details: baseDetails,
				debugInfo: {
					errorCode: "LOCATION_SERVICE_NETWORK_ERROR",
					errorMessage: "Location lookup service could not be reached",
					userMessage: "We could not reach the location verification service.",
					suggestedAction: "Please check your connection and retry.",
					timestamp,
					apiStatusCode: status,
					requestId,
				},
				clientIp: baseClientIp,
			}
		}

		return {
			allowed: false,
			reason: "google_maps_api_error",
			details: baseDetails,
			debugInfo: {
				errorCode: "GOOGLE_MAPS_API_ERROR",
				errorMessage: "Location lookup failed",
				userMessage: "Location verification is temporarily unavailable.",
				suggestedAction: "Please retry shortly.",
				timestamp,
				apiStatusCode: status,
				requestId,
			},
			clientIp: baseClientIp,
		}
	}

	/**
	 * Persist the verdict as an audit row and return the verdict to hand back to the caller.
	 *
	 * Upload verdicts fail closed: the audit row IS the record server enforcement later looks up,
	 * so an `allowed` verdict whose row could not be written must not reach the client as
	 * verified (it would pass the web gate and then be rejected by the server). That case becomes
	 * `server_error` with `allowed: false`. A verdict that was already a block is returned as is,
	 * because its reason is more useful to the user than a generic error. Lobby verdicts keep the
	 * old behavior: a failed write is logged and the verdict is returned unchanged.
	 */
	private async emitAudit(
		ctx: QlegalSessionContext,
		result: VerifyLocationResult,
		extras: {
			target: VerificationTarget
			clientIp: string | null
			ipApiData: IpApiCheckResult | null
			ipData: ProxyCheckIpData | null
			requestId: string
			accuracyMeters: number | undefined
			countryCode?: string
			decision?: VpnGateDecision
			reputationFlagged?: boolean
			vpnReason?: string | null
		}
	): Promise<VerifyLocationResult> {
		const { target } = extras
		let final = result

		try {
			const subOrgId = ctx.subOrgIds[0] ?? null
			const decision =
				extras.decision ??
				result.vpnDecision ??
				(result.reason === "vpn_detected" && result.allowed === false ? "block" : undefined)
			await db.insert(auditEvents).values({
				id: randomUUID(),
				actorUserId: ctx.userId,
				subOrgId,
				eventType:
					target.kind === "upload" ? UPLOAD_LOCATION_AUDIT_EVENT : SESSION_LOCATION_AUDIT_EVENT,
				targetTable: target.kind === "upload" ? "users" : "appointments",
				targetId: target.kind === "upload" ? ctx.userId : target.appointmentId,
				payload: {
					...(target.kind === "appointment" ? { appointmentId: target.appointmentId } : {}),
					allowed: result.allowed,
					reason: result.reason,
					countryCode: extras.countryCode ?? result.details?.countryCode ?? null,
					accuracyMeters: extras.accuracyMeters ?? null,
					clientIp: extras.clientIp,
					requestId: extras.requestId,
					// Without this, VPN_DETECTED and VPN_COUNTRY_MISMATCH both persist as a
					// bare `reason: "vpn_detected"` and are indistinguishable after the fact.
					errorCode: result.debugInfo?.errorCode ?? null,
					details: result.details ?? null,
					vpnDetails: extras.ipData,
					ipApiDetails: extras.ipApiData,
					stage: "verify_location",
					gateMode: result.gateMode ?? readVpnGateMode(),
					decision,
					reputationFlagged: extras.reputationFlagged ?? decision === "block",
					vpnReason: extras.vpnReason ?? null,
					providerSummary: vpnProviderSummary(extras.ipApiData, extras.ipData),
					vpnWarning: result.vpnWarning ?? null,
				},
				occurredAt: new Date(),
			})
		} catch (error) {
			this.log.error(
				`Failed to emit ${target.kind === "upload" ? UPLOAD_LOCATION_AUDIT_EVENT : SESSION_LOCATION_AUDIT_EVENT} audit event`,
				error
			)
			if (target.kind === "upload" && result.allowed) {
				final = {
					allowed: false,
					reason: "server_error",
					debugInfo: {
						errorCode: "AUDIT_WRITE_FAILED",
						errorMessage: "The upload location record could not be saved",
						userMessage: "We couldn’t save your location check. Please try again.",
						suggestedAction: "Please retry. If the issue persists, contact support.",
						timestamp: new Date().toISOString(),
						requestId: extras.requestId,
					},
				}
			}
		}

		// Every outcome funnels through here, so it is the one place a verdict counter
		// cannot drift out of sync with what was actually returned to the caller.
		// Upload outcomes use their own counter so lobby VPN-rate alerts are not diluted.
		if (target.kind === "upload") {
			recordUploadLocationEvent({
				event: final.allowed ? "verify_allowed" : "verify_blocked",
				reason: final.reason,
			})
		} else {
			recordLocationVerdict({
				reason: final.reason,
				allowed: final.allowed,
				errorCode: final.debugInfo?.errorCode ?? null,
			})
		}
		return final
	}

	private logVpnDecision(args: {
		action: "block" | "warning" | "allow" | "inconclusive"
		mode: VpnGateMode
		stage: "check_vpn" | "verify_location"
		userId: string
		appointmentId?: string
		clientIp: string | null
		reason: string
		ipApi: IpApiCheckResult | null
		proxycheck: VpnCheckResult | null
	}): void {
		const summary = vpnProviderSummary(args.ipApi, args.proxycheck)
		const line =
			`VPN_DETECTED action=${args.action} mode=${args.mode} stage=${args.stage} ` +
			`userId=${args.userId} appointmentId=${args.appointmentId ?? "none"} ` +
			`clientIp=${args.clientIp ?? "unknown"} reason=${args.reason} ` +
			`proxycheckProxy=${summary.proxycheck.proxy ?? "none"} proxycheckType=${summary.proxycheck.type ?? "none"} ` +
			`ipApiProxy=${summary.ipApi.proxy === null ? "none" : String(summary.ipApi.proxy)}`
		if (args.action === "allow") this.log.log(line)
		else this.log.warn(line)
	}

	/** Every quick-check outcome, including a clean or inconclusive result. */
	private async emitCheckVpnAudit(
		ctx: QlegalSessionContext,
		result: CheckVpnResult,
		extras: {
			appointmentId?: string
			clientIp: string | null
			ipApi: IpApiCheckResult | null
			proxycheck: VpnCheckResult | null
			requestId: string
		}
	): Promise<void> {
		const decision = result.decision ?? "allow"
		if (decision === "block") {
			recordLocationVerdict({
				reason: "vpn_detected",
				allowed: false,
				errorCode: result.reason ?? "VPN_DETECTED",
			})
		} else if (decision === "warn") {
			recordLocationAdvisorySignal("vpn_gate_warning")
		}

		const reason =
			decision === "block"
				? "vpn_detected"
				: decision === "warn"
					? "vpn_warning"
					: decision === "inconclusive"
						? "vpn_check_inconclusive"
						: "vpn_check_clean"

		try {
			await db.insert(auditEvents).values({
				id: randomUUID(),
				actorUserId: ctx.userId,
				subOrgId: ctx.subOrgIds[0] ?? null,
				eventType: SESSION_LOCATION_AUDIT_EVENT,
				targetTable: "appointments",
				targetId: extras.appointmentId ?? null,
				payload: {
					appointmentId: extras.appointmentId ?? null,
					allowed: false,
					reason,
					clientIp: extras.clientIp,
					requestId: extras.requestId,
					errorCode: decision === "block" ? (result.reason ?? "VPN_DETECTED") : null,
					stage: "check_vpn",
					gateMode: result.gateMode ?? readVpnGateMode(),
					decision,
					reputationFlagged: result.reputationFlagged ?? false,
					vpnReason: result.reason ?? null,
					providerSummary: vpnProviderSummary(extras.ipApi, extras.proxycheck),
					vpnDetails: extras.proxycheck?.ipData ?? null,
					ipApiDetails: extras.ipApi,
					vpnWarning: result.warning ?? null,
				},
				occurredAt: new Date(),
			})
		} catch (error) {
			this.log.error("Failed to emit session_location_verify audit event", error)
		}
	}
}

function startOfManilaDay(now = new Date()): Date {
	return new Date(`${manilaCalendarDate(now)}T00:00:00+08:00`)
}

function isPhilippinesAllowedPayload(payload: SessionLocationAuditPayload): boolean {
	if (payload.stage === "check_vpn") return false
	if (payload.allowed !== true) return false
	return (
		payload.countryCode?.toUpperCase() === "PH" ||
		payload.details?.isInPhilippines === true ||
		payload.reason === "in_philippines"
	)
}

/**
 * Most recent allowed location audit row for this user: either a fresh
 * `session_location_verify` for this appointment within the configured TTL, or
 * a same-day (Asia/Manila) passed Philippines check (`upload_location_verify` or
 * `session_location_verify`) reused for today's lobby (mirrors daily liveness).
 */
export async function getRecentAllowedLocationAudit(
	userId: string,
	appointmentId: string
): Promise<{
	payload: SessionLocationAuditPayload
	occurredAt: Date
	reusedFromToday: boolean
} | null> {
	if (isSessionDevRelaxLocation(env.NODE_ENV, env.SESSION_DEV_RELAX_LOCATION)) {
		return {
			occurredAt: new Date(),
			reusedFromToday: false,
			payload: {
				appointmentId,
				allowed: true,
				reason: "in_philippines",
				details: { isInPhilippines: true, countryCode: "PH" },
			},
		}
	}

	const now = new Date()
	const ttlMinutes = env.SESSION_LOCATION_TOKEN_TTL_MIN
	const ttlCutoff = new Date(now.getTime() - ttlMinutes * 60_000)
	const manilaDayStart = startOfManilaDay(now)
	const todayManila = manilaCalendarDate(now)
	const queryCutoff = manilaDayStart.getTime() < ttlCutoff.getTime() ? manilaDayStart : ttlCutoff

	const rows = await db
		.select({
			eventType: auditEvents.eventType,
			payload: auditEvents.payload,
			targetId: auditEvents.targetId,
			occurredAt: auditEvents.occurredAt,
		})
		.from(auditEvents)
		.where(
			and(
				eq(auditEvents.actorUserId, userId),
				inArray(auditEvents.eventType, [
					SESSION_LOCATION_AUDIT_EVENT,
					UPLOAD_LOCATION_AUDIT_EVENT,
				]),
				gte(auditEvents.occurredAt, queryCutoff)
			)
		)
		.orderBy(desc(auditEvents.occurredAt))
		.limit(50)

	// 1. Prefer a fresh appointment-bound session_location_verify row within TTL.
	for (const row of rows) {
		if (row.eventType && row.eventType !== SESSION_LOCATION_AUDIT_EVENT) continue
		if (row.occurredAt.getTime() < ttlCutoff.getTime()) continue
		if (row.targetId && row.targetId !== appointmentId) continue
		const payload = row.payload as SessionLocationAuditPayload | null
		if (!payload) continue
		if (payload.appointmentId && payload.appointmentId !== appointmentId) continue
		// Quick VPN checks are not a location pass. A clean check must not unlock join.
		if (payload.stage === "check_vpn") continue
		if (payload.allowed === true) {
			return { payload, occurredAt: row.occurredAt, reusedFromToday: false }
		}
	}

	// 2. Otherwise reuse a same-day (Asia/Manila) passed Philippines check (upload or prior session).
	for (const row of rows) {
		if (manilaCalendarDate(row.occurredAt) !== todayManila) continue
		const payload = row.payload as SessionLocationAuditPayload | null
		if (!payload) continue
		if (isPhilippinesAllowedPayload(payload)) {
			return { payload, occurredAt: row.occurredAt, reusedFromToday: true }
		}
	}

	return null
}

/**
 * Resolve whether a recent allowed `session_location_verify` audit row exists
 * for this user + appointment within the configured TTL. Used by
 * `sessions.service.ts` to gate join-token mints (mirrors the UI gate so the
 * client cannot skip the check by calling the mint directly).
 */
export async function hasRecentAllowedLocationAudit(
	userId: string,
	appointmentId: string
): Promise<boolean> {
	return (await getRecentAllowedLocationAudit(userId, appointmentId)) !== null
}

/**
 * Most recent `vpn_detected` location audit row for this user + appointment.
 *
 * Unbounded by the token TTL on purpose: a disputing user has just been blocked,
 * but they may take a few minutes to find the report action, and the dispute is
 * worthless without the provider evidence from the row that actually blocked them.
 */
async function findRecentVpnBlockAudit(
	userId: string,
	appointmentId: string
): Promise<{ payload: SessionLocationAuditPayload; occurredAt: Date } | null> {
	const rows = await db
		.select({
			payload: auditEvents.payload,
			targetId: auditEvents.targetId,
			occurredAt: auditEvents.occurredAt,
		})
		.from(auditEvents)
		.where(
			and(
				eq(auditEvents.actorUserId, userId),
				eq(auditEvents.eventType, SESSION_LOCATION_AUDIT_EVENT)
			)
		)
		.orderBy(desc(auditEvents.occurredAt))
		.limit(32)

	for (const row of rows) {
		if (row.targetId && row.targetId !== appointmentId) continue
		const payload = row.payload as SessionLocationAuditPayload | null
		if (!payload) continue
		if (payload.appointmentId && payload.appointmentId !== appointmentId) continue
		if (isDisputableVpnAudit(payload)) {
			return { payload, occurredAt: row.occurredAt }
		}
	}

	return null
}

/** Flatten the stored provider payloads into something a support agent can read. */
function describeVpnBlockEvidence(payload: SessionLocationAuditPayload): string {
	const ipApi = (payload.ipApiDetails ?? null) as Record<string, unknown> | null
	const proxycheck = (payload.vpnDetails ?? null) as Record<string, unknown> | null

	const lines = [
		`- Client IP: ${payload.clientIp ?? "unknown"}`,
		`- Block code: ${payload.errorCode ?? "VPN_DETECTED"}`,
		`- Gate: ${payload.gateMode ?? "unknown"} / ${payload.decision ?? payload.reason ?? "unknown"}`,
		`- GPS country: ${payload.countryCode ?? "unknown"}`,
	]

	if (ipApi) {
		lines.push(
			`- ip-api: isp=${String(ipApi.isp ?? "?")} country=${String(ipApi.countryCode ?? "?")} proxy=${String(ipApi.isProxy ?? "?")} hosting=${String(ipApi.isHosting ?? "?")}`
		)
	} else {
		lines.push("- ip-api: no result recorded")
	}

	if (proxycheck) {
		lines.push(
			`- proxycheck: provider=${String(proxycheck.provider ?? "?")} organisation=${String(proxycheck.organisation ?? "?")} type=${String(proxycheck.type ?? "?")} proxy=${String(proxycheck.proxy ?? "?")} country=${String(proxycheck.country ?? "?")} isocode=${String(proxycheck.isocode ?? "?")} asn=${String(proxycheck.asn ?? "?")}`
		)
	} else {
		lines.push("- proxycheck: not configured or no result recorded")
	}

	return lines.join("\n")
}
