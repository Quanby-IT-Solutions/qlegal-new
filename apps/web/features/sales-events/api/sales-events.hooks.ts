"use client"

import * as React from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

import { orpc, orpcClient } from "@/services/orpc/client"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
const api = orpc as any

export type SalesEventStatus = "draft" | "active" | "ended" | "archived"

export interface SalesEventQrMetadata {
	id: string
	eventId: string
	expiresAt: Date | string | null
	revokedAt: Date | string | null
	createdAt: Date | string
	updatedAt: Date | string
}

export interface SalesEventListRow {
	id: string
	name: string
	description: string | null
	location: string | null
	startsAt: Date | string | null
	endsAt: Date | string | null
	status: SalesEventStatus
	createdAt: Date | string
	updatedAt: Date | string
	uniqueSignIns: number
	scanCount: number
	activeQrCode: SalesEventQrMetadata | null
}

export interface SalesEventDetail extends SalesEventListRow {
	createdByUserId: string
	updatedByUserId: string | null
}

export interface SalesEventTimeBucket {
	label: string
	startedAt: Date | string
	uniqueSignIns: number
	scanCount: number
}

export interface SalesEventStats {
	eventId: string
	uniqueSignIns: number
	scanCount: number
	todaySignIns: number
	last24HourSignIns: number
	scanToUniqueRate: number
	buckets: SalesEventTimeBucket[]
}

export interface PublicSalesEventResolve {
	eventName: string
	description: string | null
	location: string | null
	startsAt: Date | string | null
	endsAt: Date | string | null
	status: SalesEventStatus
	requiresAuth: true
}

export interface CreateSalesEventInput {
	name: string
	description?: string | null
	location?: string | null
	startsAt?: Date | string | null
	endsAt?: Date | string | null
	status?: SalesEventStatus
}

interface SalesEventsClient {
	salesEvent: {
		list: (input?: { status?: SalesEventStatus }) => Promise<SalesEventListRow[]>
		get: (input: { id: string }) => Promise<SalesEventDetail>
		stats: (input: { id: string }) => Promise<SalesEventStats>
		create: (input: CreateSalesEventInput) => Promise<SalesEventDetail>
		update: (input: { id: string } & Partial<CreateSalesEventInput>) => Promise<SalesEventDetail>
		createQr: (input: { id: string; expiresAt?: Date | string | null }) => Promise<{
			eventId: string
			qrCodeId: string
			url: string
			expiresAt: Date | string | null
		}>
		revokeQr: (input: { id: string }) => Promise<{ eventId: string; revoked: true }>
		resolvePublic: (input: { token: string }) => Promise<PublicSalesEventResolve>
		signInPublic: (input: { token: string }) => Promise<{
			eventId: string
			eventName: string
			userId: string
			signedInAt: Date | string
			alreadySignedIn: boolean
			scanCount: number
		}>
	}
}

function salesEventsClient() {
	return orpcClient as unknown as SalesEventsClient
}

function invalidateSalesEventQueries(queryClient: ReturnType<typeof useQueryClient>) {
	void queryClient.invalidateQueries({ queryKey: api.salesEvent.key() })
}

export function useSalesEventsQuery(input?: { status?: SalesEventStatus }) {
	return useQuery<SalesEventListRow[]>({
		...api.salesEvent.list.queryOptions({
			input: input ?? {},
			staleTime: 30 * 1000,
		}),
	})
}

export function useSalesEventQuery(id: string) {
	return useQuery<SalesEventDetail>({
		...api.salesEvent.get.queryOptions({
			input: { id },
			staleTime: 30 * 1000,
		}),
		enabled: id.length > 0,
	})
}

export function useSalesEventStatsQuery(id: string) {
	return useQuery<SalesEventStats>({
		...api.salesEvent.stats.queryOptions({
			input: { id },
			staleTime: 30 * 1000,
		}),
		enabled: id.length > 0,
	})
}

export function useCreateSalesEventMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: CreateSalesEventInput) =>
			salesEventsClient().salesEvent.create(input),
		onSuccess: () => invalidateSalesEventQueries(queryClient),
	})
}

export function useUpdateSalesEventMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: { id: string } & Partial<CreateSalesEventInput>) =>
			salesEventsClient().salesEvent.update(input),
		onSuccess: () => invalidateSalesEventQueries(queryClient),
	})
}

export function useCreateSalesEventQrMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: { id: string; expiresAt?: Date | string | null }) =>
			salesEventsClient().salesEvent.createQr(input),
		onSuccess: () => invalidateSalesEventQueries(queryClient),
	})
}

export function useRevokeSalesEventQrMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: { id: string }) => salesEventsClient().salesEvent.revokeQr(input),
		onSuccess: () => invalidateSalesEventQueries(queryClient),
	})
}

export function usePublicSalesEventResolveQuery(token: string) {
	const [tokenFingerprint, setTokenFingerprint] = React.useState<string | null>(null)

	React.useEffect(() => {
		let cancelled = false
		setTokenFingerprint(null)
		if (!token) return

		async function fingerprintToken() {
			if (typeof crypto === "undefined" || !crypto.subtle) {
				if (!cancelled) setTokenFingerprint(`length:${token.length}`)
				return
			}
			const bytes = new TextEncoder().encode(token)
			const digest = await crypto.subtle.digest("SHA-256", bytes)
			const hash = Array.from(new Uint8Array(digest))
				.map(byte => byte.toString(16).padStart(2, "0"))
				.join("")
			if (!cancelled) setTokenFingerprint(hash)
		}

		void fingerprintToken()
		return () => {
			cancelled = true
		}
	}, [token])

	return useQuery<PublicSalesEventResolve>({
		// eslint-disable-next-line @tanstack/query/exhaustive-deps -- raw QR tokens must not be stored in query keys; tokenFingerprint safely separates cached public resolves.
		queryKey: ["sales-event-public-resolve", tokenFingerprint ?? "pending"],
		queryFn: async () => salesEventsClient().salesEvent.resolvePublic({ token }),
		staleTime: 30 * 1000,
		enabled: token.length > 0 && tokenFingerprint !== null,
		retry: false,
	})
}

export function usePublicSalesEventSignInMutation() {
	return useMutation({
		mutationFn: async (input: { token: string }) =>
			salesEventsClient().salesEvent.signInPublic(input),
	})
}
