"use client"

import * as React from "react"
import { useRouter } from "next/navigation"

import type { AdminPartnerOrder } from "@repo/contracts"

import { brand } from "@/core/brand/brand"
import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/core/components/ui/card"
import { Input } from "@/core/components/ui/input"
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/core/components/ui/select"
import { Skeleton } from "@/core/components/ui/skeleton"
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@/core/components/ui/table"
import { useAdminPartnerOrdersQuery } from "@/features/admin/api/admin.hooks"

const PAGE_SIZE = 20

type PartnerOrderStatus = AdminPartnerOrder["status"]
type StatusFilter = PartnerOrderStatus | "all"

const STATUS_OPTIONS: StatusFilter[] = ["all", "new", "contacted", "qualified", "closed"]

function prettyLabel(value: string): string {
	return value.replace(/_/g, " ")
}

function statusBadgeVariant(
	status: PartnerOrderStatus
): "default" | "secondary" | "outline" | "destructive" {
	switch (status) {
		case "new":
			return "outline"
		case "contacted":
			return "secondary"
		case "qualified":
			return "default"
		case "closed":
			return "destructive"
		default:
			return "outline"
	}
}

function servicesLabel(order: AdminPartnerOrder): string {
	const parts: string[] = []
	if (order.includeWhiteLabel) parts.push("White-label")
	if (order.includeApiIntegration) parts.push("API")
	return parts.length > 0 ? parts.join(" · ") : "—"
}

export function AdminPartnerOrdersContent({
	ordersBasePath = "/admin/orders",
}: {
	ordersBasePath?: string
}) {
	const router = useRouter()
	const [page, setPage] = React.useState(0)
	const [searchInput, setSearchInput] = React.useState("")
	const [query, setQuery] = React.useState("")
	const [status, setStatus] = React.useState<StatusFilter>("all")

	React.useEffect(() => {
		const timer = window.setTimeout(() => {
			setQuery(searchInput.trim())
			setPage(0)
		}, 250)
		return () => window.clearTimeout(timer)
	}, [searchInput])

	const offset = page * PAGE_SIZE
	const ordersQ = useAdminPartnerOrdersQuery({
		limit: PAGE_SIZE,
		offset,
		...(query ? { q: query } : {}),
		...(status !== "all" ? { status } : {}),
	})

	const items = ordersQ.data?.items ?? []
	const total = ordersQ.data?.total ?? 0
	const canPrev = page > 0
	const canNext = offset + PAGE_SIZE < total
	const rangeStart = total > 0 ? offset + 1 : 0
	const rangeEnd = Math.min(offset + items.length, total)

	return (
		<Card>
			<CardHeader className="gap-4">
				<div>
					<CardTitle>Orders</CardTitle>
					<p className="text-muted-foreground mt-1 text-sm">
						Review {brand.shortName} Order Form submissions from partner clients.
					</p>
				</div>
				<div className="grid grid-cols-1 gap-3 sm:max-w-2xl sm:grid-cols-2">
					<Input
						placeholder="Search business, contact, email, domain"
						value={searchInput}
						onChange={e => setSearchInput(e.target.value)}
					/>
					<Select
						value={status}
						onValueChange={value => {
							setStatus(value as StatusFilter)
							setPage(0)
						}}
					>
						<SelectTrigger>
							<SelectValue>{status === "all" ? "All statuses" : prettyLabel(status)}</SelectValue>
						</SelectTrigger>
						<SelectContent>
							{STATUS_OPTIONS.map(option => (
								<SelectItem key={option} value={option}>
									{option === "all" ? "All statuses" : prettyLabel(option)}
								</SelectItem>
							))}
						</SelectContent>
					</Select>
				</div>
			</CardHeader>
			<CardContent>
				{ordersQ.isPending ? (
					<div className="space-y-2">
						<Skeleton className="h-10 w-full" />
						<Skeleton className="h-10 w-full" />
						<Skeleton className="h-10 w-full" />
					</div>
				) : ordersQ.isError ? (
					<p className="text-destructive text-sm" role="alert">
						{ordersQ.error instanceof Error
							? ordersQ.error.message
							: "Could not load partner orders."}
					</p>
				) : items.length === 0 ? (
					<p className="text-muted-foreground text-sm">No partner orders found.</p>
				) : (
					<>
						<Table>
							<TableHeader>
								<TableRow>
									<TableHead>Submitted</TableHead>
									<TableHead>Business</TableHead>
									<TableHead>Contact</TableHead>
									<TableHead>Services</TableHead>
									<TableHead>Term</TableHead>
									<TableHead>Status</TableHead>
									<TableHead className="text-right">Action</TableHead>
								</TableRow>
							</TableHeader>
							<TableBody>
								{items.map(order => (
									<TableRow key={order.id}>
										<TableCell className="text-sm whitespace-nowrap">
											{new Date(order.createdAt).toLocaleString()}
										</TableCell>
										<TableCell className="max-w-[16rem]">
											<p className="truncate text-sm font-medium">{order.fullLegalBusinessName}</p>
											<p className="text-muted-foreground truncate text-xs">
												{prettyLabel(order.businessType)}
											</p>
										</TableCell>
										<TableCell className="max-w-[16rem]">
											<p className="truncate text-sm">{order.authorizedRepresentative}</p>
											<p className="text-muted-foreground truncate text-xs">{order.email}</p>
										</TableCell>
										<TableCell className="text-sm">{servicesLabel(order)}</TableCell>
										<TableCell className="text-sm whitespace-nowrap">
											{prettyLabel(order.initialTerm)}
										</TableCell>
										<TableCell>
											<Badge variant={statusBadgeVariant(order.status)}>
												{prettyLabel(order.status)}
											</Badge>
										</TableCell>
										<TableCell className="text-right">
											<Button
												type="button"
												variant="outline"
												size="sm"
												onClick={() => router.push(`${ordersBasePath}/${order.id}`)}
											>
												View
											</Button>
										</TableCell>
									</TableRow>
								))}
							</TableBody>
						</Table>
						<div className="mt-4 flex flex-wrap items-center justify-between gap-2">
							<p className="text-muted-foreground text-xs">
								Showing {rangeStart}-{rangeEnd} of {total}
							</p>
							<div className="flex gap-2">
								<Button
									type="button"
									variant="outline"
									size="sm"
									disabled={!canPrev || ordersQ.isFetching}
									onClick={() => setPage(prev => Math.max(0, prev - 1))}
								>
									Previous
								</Button>
								<Button
									type="button"
									variant="outline"
									size="sm"
									disabled={!canNext || ordersQ.isFetching}
									onClick={() => setPage(prev => prev + 1)}
								>
									Next
								</Button>
							</div>
						</div>
					</>
				)}
			</CardContent>
		</Card>
	)
}
