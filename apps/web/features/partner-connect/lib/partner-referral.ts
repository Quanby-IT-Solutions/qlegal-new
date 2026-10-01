"use client"

import * as React from "react"
import { useSearchParams } from "next/navigation"

import { getPlatformId, PLATFORM_ID_HEADER } from "@/core/lib/platform-id"
import { orpcClient } from "@/services/orpc/client"

const STORAGE_KEY = "qlegal-partner-referral"
const HANDOFF_STORAGE_KEY = "qlegal-partner-handoff"
const REFERRAL_TTL_MS = 24 * 60 * 60 * 1000
const CLIENT_ID_PATTERN = /^[A-Za-z0-9_-]{1,100}$/
const HANDOFF_REDIRECT_PATTERN = /^\/partner-handoff\/(qlh_[A-Za-z0-9_-]{20,200})(?:[/?#]|$)/
/** Must match `SIGNUP_SOURCE_HEADER` in `@repo/auth` (server-only package). */
const SIGNUP_SOURCE_HEADER = "x-qlegal-signup-source"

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

function saveHandoffToken(token: string) {
	try {
		localStorage.setItem(HANDOFF_STORAGE_KEY, JSON.stringify({ token, savedAt: Date.now() }))
	} catch {
		/* private mode / quota */
	}
}

function readHandoffToken(): string | null {
	try {
		const raw = localStorage.getItem(HANDOFF_STORAGE_KEY)
		if (!raw) return null
		const parsed = JSON.parse(raw) as { token?: unknown; savedAt?: unknown }
		if (
			typeof parsed.token !== "string" ||
			typeof parsed.savedAt !== "number" ||
			Date.now() - parsed.savedAt > REFERRAL_TTL_MS
		) {
			localStorage.removeItem(HANDOFF_STORAGE_KEY)
			return null
		}
		return parsed.token
	} catch {
		return null
	}
}

/**
 * Sign-up request options that tell the backend this account came from a partner handoff or
 * referral link (used to provision the partner-side account). Undefined for regular sign-ups.
 */
export function partnerSignUpFetchOptions(): { headers: Record<string, string> } | undefined {
	const handoffToken = readHandoffToken()
	const clientId = handoffToken ? null : readPartnerReferral()
	const source = handoffToken ? `handoff:${handoffToken}` : clientId ? `partner:${clientId}` : null
	return source
		? { headers: { [SIGNUP_SOURCE_HEADER]: source, [PLATFORM_ID_HEADER]: getPlatformId() } }
		: undefined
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

/** Save `?partner=<clientId>` and `?redirect=/partner-handoff/<token>` from login/register links. */
export function usePartnerReferralCapture() {
	const searchParams = useSearchParams()
	const clientId = searchParams?.get("partner")?.trim() ?? ""
	const handoffToken = HANDOFF_REDIRECT_PATTERN.exec(searchParams?.get("redirect") ?? "")?.[1] ?? ""
	React.useEffect(() => {
		if (clientId) savePartnerReferral(clientId)
	}, [clientId])
	React.useEffect(() => {
		if (handoffToken) saveHandoffToken(handoffToken)
	}, [handoffToken])
}

/** Retry a pending referral on authenticated pages (e.g. email-verification sign-in paths). */
export function PartnerReferralFlush() {
	React.useEffect(() => {
		void flushPartnerReferral()
	}, [])
	return null
}
