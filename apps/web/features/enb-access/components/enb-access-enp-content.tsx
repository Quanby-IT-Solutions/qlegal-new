"use client"

import * as React from "react"
import { useRouter, useSearchParams } from "next/navigation"

import type { EnbAccessRequest, RegistryAct as RegistryActApi } from "@repo/contracts"

import {
	useEnbAccessRequestsQuery,
	useRegistryActsQuery,
} from "@/features/registry/api/registry.hooks"
import { mapApiRegistryActToRow } from "@/features/registry/lib/map-api-registry-act"
import { useRefetchOnPaymentReturn } from "@/core/hooks/use-refetch-on-payment-return"
import { useAuthProfileMeQuery } from "@/features/dashboard/api/dashboard.hooks"
import { subscribeQlegalEvent } from "@/services/ws/ws-client"

import { EnbAccessRequestsPanel } from "./enb-access-requests-panel"

export function EnbAccessEnpContent() {
	const profileQ = useAuthProfileMeQuery()
	const isEnp = profileQ.data?.role === "enp"
	const searchParams = useSearchParams()
	const router = useRouter()

	const decideFromUrl = searchParams.get("decide")
	const [openDecideRequestId, setOpenDecideRequestId] = React.useState<string | null>(
		decideFromUrl
	)

	React.useEffect(() => {
		if (decideFromUrl) {
			setOpenDecideRequestId(decideFromUrl)
		}
	}, [decideFromUrl])

	const clearDecideParam = React.useCallback(() => {
		if (!searchParams.has("decide")) return
		const next = new URLSearchParams(searchParams.toString())
		next.delete("decide")
		const qs = next.toString()
		router.replace(qs ? `/enb-access?${qs}` : "/enb-access", { scroll: false })
	}, [router, searchParams])

	const listQ = useRegistryActsQuery(Boolean(isEnp && !profileQ.isPending))
	const enbRequestsQ = useEnbAccessRequestsQuery(Boolean(isEnp && !profileQ.isPending))

	const rawList = Array.isArray(listQ.data) ? (listQ.data as RegistryActApi[]) : []
	const registryActs = React.useMemo(() => rawList.map(mapApiRegistryActToRow), [rawList])

	const enbRequestsFromActs = React.useMemo(() => {
		const map = new Map<string, EnbAccessRequest>()
		for (const act of registryActs) {
			for (const req of act.enbAccessRequests ?? []) {
				map.set(req.id, req)
			}
		}
		return [...map.values()]
	}, [registryActs])

	const enbRequestsFromQuery: EnbAccessRequest[] = Array.isArray(enbRequestsQ.data)
		? (enbRequestsQ.data as EnbAccessRequest[])
		: []

	const enbRequests = React.useMemo(() => {
		const map = new Map<string, EnbAccessRequest>()
		for (const req of enbRequestsFromActs) map.set(req.id, req)
		for (const req of enbRequestsFromQuery) map.set(req.id, req)
		return [...map.values()].sort(
			(a, b) => new Date(b.requestedAt).getTime() - new Date(a.requestedAt).getTime()
		)
	}, [enbRequestsFromActs, enbRequestsFromQuery])

	const refetchEnbRequests = React.useCallback(() => {
		void enbRequestsQ.refetch()
	}, [enbRequestsQ])

	const hasUnpaidOnlineRequest = enbRequests.some(
		row =>
			row.requesterPaymentMethod === "online" &&
			row.outcome === "pending" &&
			row.ctcPaymentStatus !== "succeeded"
	)
	useRefetchOnPaymentReturn(refetchEnbRequests, Boolean(isEnp) && hasUnpaidOnlineRequest)

	React.useEffect(() => {
		if (!isEnp) return
		const offCtc = subscribeQlegalEvent("signed:ctc-payment-updated", refetchEnbRequests)
		const offEnb = subscribeQlegalEvent("enb-access:payment-updated", refetchEnbRequests)
		return () => {
			offCtc()
			offEnb()
		}
	}, [isEnp, refetchEnbRequests])

	if (profileQ.isPending) {
		return <p className="text-muted-foreground text-sm">Loading…</p>
	}

	return (
		<div className="rounded-lg border p-4">
			<EnbAccessRequestsPanel
				requests={enbRequests}
				isLoading={enbRequestsQ.isLoading}
				isError={enbRequestsQ.isError}
				onRetry={() => void enbRequestsQ.refetch()}
				openDecideRequestId={openDecideRequestId}
				onOpenDecideRequestIdChange={id => {
					setOpenDecideRequestId(id)
					if (id === null) clearDecideParam()
				}}
			/>
		</div>
	)
}
