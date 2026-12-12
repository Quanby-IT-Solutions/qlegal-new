"use client"

import { useCallback, useState } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

import type {
	CheckVpnInput,
	CheckVpnResult,
	DisputeVpnBlockInput,
	DisputeVpnBlockResult,
	LobbyLocationStatusResult,
	VerifyLocationInput,
	VerifyLocationResult,
	VerifyUploadLocationInput,
} from "@repo/contracts"

import { orpc, orpcClient } from "@/services/orpc/client"
import { discoverBrowserPublicIpv4 } from "@/features/sessions/lib/discover-browser-public-ipv4"
import { env } from "@/env"

interface LocationVerificationClient {
	session: {
		locationVerification: {
			verifyLocation: (p: VerifyLocationInput) => Promise<VerifyLocationResult>
			verifyUploadLocation: (p: VerifyUploadLocationInput) => Promise<VerifyLocationResult>
			checkVpn: (p: CheckVpnInput) => Promise<CheckVpnResult>
			disputeVpnBlock: (p: DisputeVpnBlockInput) => Promise<DisputeVpnBlockResult>
		}
	}
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
const api = orpc as any

function lobbyLocationStatusQueryKey(appointmentId: string): readonly unknown[] {
	const fallbackKey = ["session", "locationVerification", "getLobbyStatus", appointmentId] as const
	const queryOptions = api.session?.locationVerification?.getLobbyStatus?.queryOptions as
		| ((args: { input: { appointmentId: string } }) => { queryKey: readonly unknown[] })
		| undefined
	if (typeof queryOptions === "function") {
		return queryOptions({ input: { appointmentId } }).queryKey
	}
	return fallbackKey
}

/**
 * Returns the mutating helpers the lobby blocker needs.
 *
 * On an allowed verify, warms `getLobbyStatus` so `/meeting` does not briefly see a
 * stale `{verified:false}` from the first deep-link bounce and kick them back out.
 */
export function useLocationVerification() {
	const queryClient = useQueryClient()
	const verifyLocation = useMutation({
		mutationFn: async (input: VerifyLocationInput) =>
			(
				orpcClient as unknown as LocationVerificationClient
			).session.locationVerification.verifyLocation(input),
		onSuccess: (result, input) => {
			if (!result.allowed || !input.appointmentId) return
			const status: LobbyLocationStatusResult = {
				verified: true,
				verifiedAt: new Date().toISOString(),
				result,
			}
			queryClient.setQueryData(lobbyLocationStatusQueryKey(input.appointmentId), status)
		},
	})

	return {
		verifyLocation,
	}
}

/**
 * Verifies the signed-in user's location before a notarization upload. There is no appointment,
 * and a successful result also writes the server-side upload location record.
 */
export function useUploadLocationVerification() {
	return useMutation({
		mutationFn: async (input: VerifyUploadLocationInput) =>
			(
				orpcClient as unknown as LocationVerificationClient
			).session.locationVerification.verifyUploadLocation(input),
	})
}

/**
 * One-shot VPN check before geolocation. Discovers browser egress IP first so
 * VPN detection works even when API traffic is proxied via localhost.
 */
export function useQuickVpnCheck(appointmentId?: string) {
	const [vpnCheckResult, setVpnCheckResult] = useState<CheckVpnResult | null>(null)
	const [browserPublicIp, setBrowserPublicIp] = useState<string | null>(null)
	const [isChecking, setIsChecking] = useState(false)

	const performVpnCheck = useCallback(async () => {
		if (env.NEXT_PUBLIC_SESSION_VPN_DETECTION_ENABLED !== "true") {
			const disabledResult: CheckVpnResult = {
				checked: false,
				isVpn: false,
				message: "VPN detection is disabled",
				ipInfo: null,
			}
			setBrowserPublicIp(null)
			setVpnCheckResult(disabledResult)
			setIsChecking(false)
			return disabledResult
		}

		setIsChecking(true)
		try {
			const discoveredIp = await discoverBrowserPublicIpv4()
			setBrowserPublicIp(discoveredIp)

			const result = await (
				orpcClient as unknown as LocationVerificationClient
			).session.locationVerification.checkVpn({
				browserPublicIp: discoveredIp ?? undefined,
				appointmentId,
			})
			setVpnCheckResult(result)
			return result
		} catch (error) {
			// eslint-disable-next-line no-console
			console.error("[Quick VPN Check] Error:", error)
			const fallback: CheckVpnResult = {
				checked: false,
				isVpn: false,
				message:
					error instanceof Error
						? error.message
						: "VPN check failed. Proceeding with location-only verification.",
			}
			setVpnCheckResult(fallback)
			return fallback
		} finally {
			setIsChecking(false)
		}
	}, [appointmentId])

	const resetVpnCheck = useCallback(() => {
		setVpnCheckResult(null)
		setBrowserPublicIp(null)
		setIsChecking(false)
	}, [])

	return {
		vpnCheckResult,
		browserPublicIp,
		isChecking,
		performVpnCheck,
		resetVpnCheck,
	}
}

/**
 * Report a VPN block the user believes is wrong.
 *
 * Detection runs on third-party reputation data about shared carrier NAT
 * addresses, so a false positive is always possible — on PH mobile data a block
 * can land on someone with nothing to turn off. This turns the dialog's dead-end
 * "contact support" line into an action that carries the network evidence with it.
 */
export function useDisputeVpnBlock() {
	return useMutation({
		mutationFn: async (input: DisputeVpnBlockInput) =>
			(
				orpcClient as unknown as LocationVerificationClient
			).session.locationVerification.disputeVpnBlock(input),
	})
}

/**
 * Whether this signed-in user already has a recent allowed lobby location check
 * for the appointment (`session.locationVerification.getLobbyStatus`).
 */
export function useLobbyLocationStatusQuery(
	appointmentId: string | undefined,
	options?: { enabled?: boolean }
) {
	const enabled = Boolean(appointmentId) && (options?.enabled ?? true)
	const appointmentKey = appointmentId ?? "__none__"
	const queryOptions = api.session?.locationVerification?.getLobbyStatus?.queryOptions as
		| ((args: { input: { appointmentId: string } }) => {
				queryKey: readonly unknown[]
				queryFn?: () => Promise<LobbyLocationStatusResult>
		  })
		| undefined
	const generated =
		typeof queryOptions === "function"
			? queryOptions({ input: { appointmentId: appointmentKey } })
			: null

	return useQuery<LobbyLocationStatusResult>({
		queryKey: generated?.queryKey ?? lobbyLocationStatusQueryKey(appointmentKey),
		queryFn: generated?.queryFn,
		enabled: enabled && typeof generated?.queryFn === "function",
		staleTime: 5 * 1000,
		refetchOnMount: "always" as const,
		retry: false,
	})
}
