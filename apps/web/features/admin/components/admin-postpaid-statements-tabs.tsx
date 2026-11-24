"use client"

import * as React from "react"
import { useQuery } from "@tanstack/react-query"

import type {
	AdminListPostpaidReloadRequestsInput,
	AdminListPostpaidReloadRequestsResult,
	AdminListPostpaidWaiveRequestsInput,
	AdminListPostpaidWaiveRequestsResult,
} from "@repo/contracts"

import { Badge } from "@/core/components/ui/badge"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/core/components/ui/tabs"
import { orpcClient } from "@/services/orpc/client"
import {
	AdminPostpaidReloadRequestsPanel,
	RELOAD_REQUESTS_QUERY_KEY,
} from "@/features/admin/components/admin-postpaid-reload-requests-card"
import {
	AdminPostpaidStatementsContent,
	type AdminPostpaidStatementsActions,
} from "@/features/admin/components/admin-postpaid-statements-content"
import {
	AdminPostpaidWaiveRequestsPanel,
	WAIVE_REQUESTS_QUERY_KEY,
} from "@/features/admin/components/admin-postpaid-waive-requests-card"
import {
	parsePostpaidAdminTab,
	POSTPAID_ADMIN_TABS,
	type PostpaidAdminTab,
} from "@/features/admin/lib/postpaid-admin-tabs"

type PendingCountClient = {
	tokens: {
		adminListPostpaidWaiveRequests: (
			input: AdminListPostpaidWaiveRequestsInput
		) => Promise<AdminListPostpaidWaiveRequestsResult>
		adminListPostpaidReloadRequests: (
			input: AdminListPostpaidReloadRequestsInput
		) => Promise<AdminListPostpaidReloadRequestsResult>
	}
}

const client = orpcClient as unknown as PendingCountClient

function PendingCount({ count }: { count: number | undefined }) {
	if (!count) return null
	return (
		<Badge variant="secondary" className="ml-1.5 tabular-nums">
			{count}
		</Badge>
	)
}

/** Waive requests / Reload requests / Statements, with the tab kept in `?tab=`. */
export function AdminPostpaidStatementsTabs({
	initialTab,
	tabs = POSTPAID_ADMIN_TABS,
	statementActions,
}: {
	initialTab: PostpaidAdminTab
	/** Tabs to show (T-008: Operations Admin has no Reload requests). */
	tabs?: readonly PostpaidAdminTab[]
	statementActions?: AdminPostpaidStatementsActions
}) {
	const [tab, setTab] = React.useState<PostpaidAdminTab>(initialTab)
	const showReload = tabs.includes("reload")

	React.useEffect(() => {
		const onPop = () =>
			setTab(parsePostpaidAdminTab(new URLSearchParams(window.location.search).get("tab"), tabs))
		window.addEventListener("popstate", onPop)
		return () => window.removeEventListener("popstate", onPop)
	}, [tabs])

	const changeTab = (value: unknown) => {
		const next = parsePostpaidAdminTab(typeof value === "string" ? value : null, tabs)
		setTab(next)
		const url = new URL(window.location.href)
		url.searchParams.set("tab", next)
		// Shallow URL update: keep the page shell and each panel's query cache mounted.
		window.history.replaceState(window.history.state, "", url)
	}

	const waivePendingQ = useQuery({
		queryKey: [...WAIVE_REQUESTS_QUERY_KEY, "pending-count"],
		staleTime: 15_000,
		queryFn: () =>
			client.tokens.adminListPostpaidWaiveRequests({
				status: "pending",
				monthKey: "all",
				limit: 1,
				offset: 0,
			}),
	})
	const reloadPendingQ = useQuery({
		queryKey: [...RELOAD_REQUESTS_QUERY_KEY, "pending-count"],
		enabled: showReload,
		staleTime: 15_000,
		queryFn: () =>
			client.tokens.adminListPostpaidReloadRequests({ status: "pending", limit: 1, offset: 0 }),
	})

	return (
		<Tabs value={tab} onValueChange={changeTab} className="gap-4">
			<TabsList>
				<TabsTrigger value="waive">
					Waive requests
					<PendingCount count={waivePendingQ.data?.total} />
				</TabsTrigger>
				{showReload ? (
					<TabsTrigger value="reload">
						Reload requests
						<PendingCount count={reloadPendingQ.data?.total} />
					</TabsTrigger>
				) : null}
				<TabsTrigger value="statements">Statements</TabsTrigger>
			</TabsList>
			<TabsContent value="waive">
				<AdminPostpaidWaiveRequestsPanel />
			</TabsContent>
			{showReload ? (
				<TabsContent value="reload">
					<AdminPostpaidReloadRequestsPanel />
				</TabsContent>
			) : null}
			<TabsContent value="statements">
				<AdminPostpaidStatementsContent actions={statementActions} />
			</TabsContent>
		</Tabs>
	)
}
