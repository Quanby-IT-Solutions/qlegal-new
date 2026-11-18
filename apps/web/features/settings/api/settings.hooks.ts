"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

import type {
	AccountSessionList,
	EmailMfaPreference,
	EmailMfaStatus,
	RequestEmailMfaOtpResult,
	RevokeOtherAccountSessionsResult,
} from "@repo/contracts"

import { authClient } from "@/services/better-auth/auth-client"
import { getAuthUrl } from "@/services/better-auth/lib/utils"
import { orpc, orpcClient } from "@/services/orpc/client"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
const api = orpc as any

interface LinkedAccount {
	id: string
	providerId: string
	accountId: string
}

interface GoogleCalendarStatus {
	status: "not_connected" | "connected" | "reauthorize_required" | "disconnected"
	googleEmail: string | null
	selectedCalendarId: string | null
	selectedCalendarName: string | null
	selectedCalendarTimeZone: string | null
	lastValidatedAt: string | null
	lastError: string | null
}

async function authFetch<T>(path: string, init?: RequestInit): Promise<T> {
	const res = await fetch(`${getAuthUrl()}${path}`, {
		credentials: "include",
		headers: { "Content-Type": "application/json", ...init?.headers },
		...init,
	})
	const body = (await res.json().catch(() => null)) as { message?: string; error?: string } | T
	if (!res.ok) {
		const message =
			(body && typeof body === "object" && ("message" in body || "error" in body)
				? (body.message ?? body.error)
				: null) ?? `Request failed (${res.status})`
		throw new Error(message)
	}
	return body as T
}

export function useLinkedAccountsQuery() {
	return useQuery({
		queryKey: ["auth", "linked-accounts"],
		queryFn: async () => {
			const data = await authFetch<LinkedAccount[] | { accounts?: LinkedAccount[] }>(
				"/list-accounts"
			)
			if (Array.isArray(data)) return data
			return data.accounts ?? []
		},
		staleTime: 60_000,
	})
}

export function useEmailMfaStatusQuery() {
	return useQuery<EmailMfaStatus>({
		...api.emailMfa.status.queryOptions(),
		staleTime: 30_000,
	})
}

export function useEmailMfaPreferenceQuery() {
	return useQuery<EmailMfaPreference>({
		...api.emailMfa.getPreference.queryOptions(),
		staleTime: 30_000,
	})
}

export function useSetEmailMfaPreferenceMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: { enabled: boolean }) =>
			(
				orpcClient as {
					emailMfa: {
						setPreference: (input: { enabled: boolean }) => Promise<EmailMfaPreference>
					}
				}
			).emailMfa.setPreference(input),
		onSuccess: async () => {
			await Promise.all([
				queryClient.invalidateQueries({ queryKey: api.emailMfa.getPreference.key() }),
				queryClient.invalidateQueries({ queryKey: api.emailMfa.status.key() }),
			])
		},
	})
}

export function useGoogleCalendarStatusQuery() {
	return useQuery<GoogleCalendarStatus>({
		...api.googleCalendar.status.queryOptions(),
		staleTime: 30_000,
	})
}

export function useDisconnectGoogleCalendarMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async () => (orpcClient as any).googleCalendar.disconnect(),
		onSuccess: async () => {
			await queryClient.invalidateQueries({ queryKey: api.googleCalendar.status.key() })
		},
	})
}

export function useChangePasswordMutation() {
	return useMutation({
		mutationFn: async (input: { currentPassword: string; newPassword: string }) => {
			const client = authClient as typeof authClient & {
				changePassword?: (payload: {
					currentPassword: string
					newPassword: string
					revokeOtherSessions?: boolean
				}) => Promise<{ error?: { message?: string } | null }>
			}

			if (client.changePassword) {
				const result = await client.changePassword({
					...input,
					revokeOtherSessions: true,
				})
				if (result.error) {
					throw new Error(result.error.message ?? "Could not change password")
				}
				return
			}

			await authFetch("/change-password", {
				method: "POST",
				body: JSON.stringify({ ...input, revokeOtherSessions: true }),
			})
		},
	})
}

export function useRevokeOtherSessionsMutation() {
	return useMutation({
		mutationFn: async () => {
			const client = authClient as typeof authClient & {
				revokeOtherSessions?: () => Promise<{ error?: { message?: string } | null }>
			}

			if (client.revokeOtherSessions) {
				const result = await client.revokeOtherSessions()
				if (result.error) {
					throw new Error(result.error.message ?? "Could not revoke sessions")
				}
				return
			}

			await authFetch("/revoke-other-sessions", { method: "POST" })
		},
	})
}

interface EmailMfaRequestClient {
	emailMfa: { requestOtp: () => Promise<unknown> }
}

export function useRequestEmailMfaOtpMutation() {
	return useMutation({
		mutationFn: async () => (orpcClient as unknown as EmailMfaRequestClient).emailMfa.requestOtp(),
	})
}

/** T-008 §4A.3: the caller's own sessions (server-side; no tokens reach the browser). */
type AccountSessionsClient = {
	accountSessions: {
		list: () => Promise<AccountSessionList>
		revoke: (input: { sessionId: string }) => Promise<{ ok: true }>
		revokeOthers: () => Promise<RevokeOtherAccountSessionsResult>
	}
}

const accountSessionsClient = orpcClient as unknown as AccountSessionsClient

export const ACCOUNT_SESSIONS_QUERY_KEY = ["account", "sessions"] as const

export function useAccountSessionsQuery() {
	return useQuery({
		queryKey: ACCOUNT_SESSIONS_QUERY_KEY,
		queryFn: () => accountSessionsClient.accountSessions.list(),
		staleTime: 15_000,
	})
}

export function useRevokeAccountSessionMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: (sessionId: string) => accountSessionsClient.accountSessions.revoke({ sessionId }),
		onSettled: () => queryClient.invalidateQueries({ queryKey: ACCOUNT_SESSIONS_QUERY_KEY }),
	})
}

export function useRevokeOtherAccountSessionsMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: () => accountSessionsClient.accountSessions.revokeOthers(),
		onSettled: () => queryClient.invalidateQueries({ queryKey: ACCOUNT_SESSIONS_QUERY_KEY }),
	})
}

/** T-008 §4A: confirmation code for turning two-step verification on or off. */
type EmailMfaStepUpClient = {
	emailMfa: {
		requestStepUpOtp: (input?: { resend?: boolean }) => Promise<RequestEmailMfaOtpResult>
		verifyStepUpOtp: (input: { otp: string }) => Promise<{ ok: true }>
	}
}

export function useRequestStepUpOtpMutation() {
	return useMutation({
		mutationFn: (input?: { resend?: boolean }) =>
			(orpcClient as unknown as EmailMfaStepUpClient).emailMfa.requestStepUpOtp(input),
	})
}

export function useVerifyStepUpOtpMutation() {
	return useMutation({
		mutationFn: (otp: string) =>
			(orpcClient as unknown as EmailMfaStepUpClient).emailMfa.verifyStepUpOtp({ otp }),
	})
}
