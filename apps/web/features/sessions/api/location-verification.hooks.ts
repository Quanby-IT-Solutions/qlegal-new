"use client"

import { useCallback, useState } from "react"
import { useMutation, useQuery } from "@tanstack/react-query"

import type {
	CheckVpnResult,
	VerifyLocationInput,
	VerifyLocationResult,
} from "@repo/contracts"

import { orpc, orpcClient } from "@/services/orpc/client"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap vs contract router
const api = orpc as any

interface LocationVerificationClient {
	session: {
		locationVerification: {
			verifyLocation: (p: VerifyLocationInput) => Promise<VerifyLocationResult>
			checkVpn: () => Promise<CheckVpnResult>
		}
	}
}

/**
 * Returns the two mutating/reading helpers the lobby blocker needs. Mirrors the
 * shape of quanby-legal's `useLocationVerification` (verifyLocation mutation +
 * checkVpn query) but wired to the oRPC client instead of trpc.
 */
export function useLocationVerification() {
	const verifyLocation = useMutation({
		mutationFn: async (input: VerifyLocationInput) =>
			(orpcClient as unknown as LocationVerificationClient).session.locationVerification.verifyLocation(
				input
			),
	})

	const checkVpn = useQuery<CheckVpnResult>({
		...api.session.locationVerification.checkVpn.queryOptions(),
		retry: false,
		refetchOnWindowFocus: false,
	})

	return {
		verifyLocation,
		checkVpn,
	}
}

/**
 * One-shot VPN check that does not subscribe to the query (used as the first
 * gate before requesting the geolocation prompt). Exposes `performVpnCheck()`
 * which always resolves to a terminal state, even when the server returns no
 * data or an error.
 */
export function useQuickVpnCheck() {
	const [vpnCheckResult, setVpnCheckResult] = useState<CheckVpnResult | null>(null)
	const [isChecking, setIsChecking] = useState(false)

	const performVpnCheck = useCallback(async () => {
		setIsChecking(true)
		try {
			const result = await (
				orpcClient as unknown as LocationVerificationClient
			).session.locationVerification.checkVpn()
			setVpnCheckResult(result)
		} catch (error) {
			// eslint-disable-next-line no-console
			console.error("[Quick VPN Check] Error:", error)
			setVpnCheckResult({
				checked: false,
				isVpn: false,
				message:
					error instanceof Error
						? error.message
						: "VPN check failed. Proceeding with location-only verification.",
			})
		} finally {
			setIsChecking(false)
		}
	}, [])

	return {
		vpnCheckResult,
		isChecking,
		performVpnCheck,
	}
}
