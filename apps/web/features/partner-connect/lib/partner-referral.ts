"use client"

import * as React from "react"
import { useSearchParams } from "next/navigation"

import { orpcClient } from "@/services/orpc/client"

const STORAGE_KEY = "qlegal-partner-referral"
const REFERRAL_TTL_MS = 24 * 60 * 60 * 1000
const CLIENT_ID_PATTERN = /^[A-Za-z0-9_-]{1,100}$/

type StoredReferral = { clientId: string; savedAt: number }

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
const rpc = orpcClient as any

/** localStorage (not sessionStorage) so the referral survives email verification in a new tab. */
export function savePartnerReferral(clientId: string) {
	if (!CLIENT_ID_PATTERN.test(clientId)) return
	try {
		const value: StoredReferral = { clientId, savedAt: Date.now() }
		localStorage.setItem(STORAGE_KEY, JSON.stringify(value))
	} catch {
		/* private mode / quota */
	}
}

function readPartnerReferral(): string | null {
	try {
		const raw = localStorage.getItem(STORAGE_KEY)
		if (!raw) return null
		const parsed = JSON.parse(raw) as Partial<StoredReferral>
		if (
			typeof parsed.clientId !== "string" ||
			typeof parsed.savedAt !== "number" ||
			Date.now() - parsed.savedAt > REFERRAL_TTL_MS
		) {
			localStorage.removeItem(STORAGE_KEY)
			return null
		}
		return parsed.clientId
	} catch {
		return null
	}
}

function clearPartnerReferral() {
	try {
		localStorage.removeItem(STORAGE_KEY)
	} catch {
		/* ignore */
	}
}

function isClientError(error: unknown): boolean {
	const status = (error as { status?: unknown } | null)?.status
	return typeof status === "number" && status >= 400 && status < 500
}

let inFlight: Promise<void> | null = null

/**
 * After sign-in/sign-up: link the user to the partner that referred them. The backend pushes
 * `user.registered` (with the user token) to the partner webhook. Keeps the referral on network
 * errors so the next authenticated page load retries.
 */
export function flushPartnerReferral(): Promise<void> {
	inFlight ??= (async () => {
		const clientId = readPartnerReferral()
		if (!clientId) return
		try {
			await rpc.partnerConnect.attribute({ clientId })
			clearPartnerReferral()
		} catch (error) {
			if (isClientError(error)) clearPartnerReferral()
			// eslint-disable-next-line no-console -- attribution is best-effort; surface failures in devtools only
			console.error("[PartnerReferral] attribution failed", error)
		}
	})().finally(() => {
		inFlight = null
	})
	return inFlight
}

/** Save `?partner=<clientId>` from login/register links. */
export function usePartnerReferralCapture() {
	const searchParams = useSearchParams()
	const clientId = searchParams?.get("partner")?.trim() ?? ""
	React.useEffect(() => {
		if (clientId) savePartnerReferral(clientId)
	}, [clientId])
}

/** Retry a pending referral on authenticated pages (e.g. email-verification sign-in paths). */
export function PartnerReferralFlush() {
	React.useEffect(() => {
		void flushPartnerReferral()
	}, [])
	return null
}
