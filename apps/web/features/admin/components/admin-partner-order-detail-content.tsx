"use client"

import * as React from "react"
import type { Route } from "next"
import Link from "next/link"

import type { AdminPartnerOrder } from "@repo/contracts"

import { brand } from "@/core/brand/brand"
import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/core/components/ui/card"
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/core/components/ui/select"
import { Separator } from "@/core/components/ui/separator"
import { Skeleton } from "@/core/components/ui/skeleton"
import {
	useAdminPartnerOrderQuery,
	useUpdateAdminPartnerOrderStatusMutation,
} from "@/features/admin/api/admin.hooks"

type PartnerOrderStatus = AdminPartnerOrder["status"]

const STATUS_OPTIONS: PartnerOrderStatus[] = ["new", "contacted", "qualified", "closed"]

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

function domainManagementLabel(value: string | null): string {
	if (value === "quanby") return `${brand.shortName} registers and manages domain`
	if (value === "partner") return "Domain managed by partner"
	return "—"
}

function DetailItem({ label, value }: { label: string; value: React.ReactNode }) {
	return (
		<div>
			<p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">{label}</p>
			<div className="mt-1 text-sm whitespace-pre-wrap">{value}</div>
		</div>
	)
}

interface AdminPartnerOrderDetailContentProps {
	orderId: number
	ordersBasePath?: string
}

export function AdminPartnerOrderDetailContent({
	orderId,
	ordersBasePath = "/admin/orders",
}: AdminPartnerOrderDetailContentProps) {
	const orderQ = useAdminPartnerOrderQuery(orderId)
	const updateStatus = useUpdateAdminPartnerOrderStatusMutation()
	const [nextStatus, setNextStatus] = React.useState<PartnerOrderStatus | null>(null)

	React.useEffect(() => {
		if (orderQ.data) {
			setNextStatus(orderQ.data.status)
		}
	}, [orderQ.data])

	async function onUpdateStatus() {
		if (!nextStatus) return
		await updateStatus.mutateAsync({ id: orderId, status: nextStatus })
	}

	if (orderQ.isPending) {
		return (
			<div className="space-y-4">
				<Skeleton className="h-20 w-full" />
				<Skeleton className="h-40 w-full" />
			</div>
		)
	}

	if (orderQ.isError || !orderQ.data) {
		return (
			<p className="text-destructive text-sm" role="alert">
				{orderQ.error instanceof Error ? orderQ.error.message : "Partner order not found."}
			</p>
		)
	}

	const order = orderQ.data
	const statusChanged = nextStatus !== null && nextStatus !== order.status

	return (
		<div className="space-y-6">
			<div className="flex items-center justify-between gap-3">
				<Link
					href={ordersBasePath as Route}
					className="text-muted-foreground text-sm hover:underline"
				>
					{"<- Back to orders"}
				</Link>
				<Badge variant={statusBadgeVariant(order.status)}>{prettyLabel(order.status)}</Badge>
			</div>

			<Card>
				<CardHeader className="gap-2">
					<CardTitle>{order.fullLegalBusinessName}</CardTitle>
					<p className="text-muted-foreground text-sm">
						{prettyLabel(order.businessType)}
						{order.businessType === "other" && order.businessTypeOther
							? ` · ${order.businessTypeOther}`
							: ""}
					</p>
				</CardHeader>
				<CardContent className="space-y-4">
					<div className="grid gap-3 sm:grid-cols-2">
						<DetailItem label="Authorized representative" value={order.authorizedRepresentative} />
						<DetailItem
							label="Email"
							value={
								<a href={`mailto:${order.email}`} className="hover:underline">
									{order.email}
								</a>
							}
						/>
						<DetailItem label="Mobile" value={order.mobile} />
						<DetailItem label="Submitted" value={new Date(order.createdAt).toLocaleString()} />
					</div>
					<Separator />
					<DetailItem label="Address" value={order.address} />
				</CardContent>
			</Card>

			<Card>
				<CardHeader>
					<CardTitle className="text-base">1. Target Date & Term</CardTitle>
				</CardHeader>
				<CardContent className="grid gap-3 sm:grid-cols-2">
					<DetailItem label="Effective date" value={order.effectiveDate} />
					<DetailItem
						label="Initial term"
						value={
							order.initialTerm === "other" && order.initialTermOther
								? order.initialTermOther
								: prettyLabel(order.initialTerm)
						}
					/>
				</CardContent>
			</Card>

			{order.includeWhiteLabel ? (
				<Card>
					<CardHeader>
						<CardTitle className="text-base">White-Label Portal Details</CardTitle>
					</CardHeader>
					<CardContent className="space-y-4">
						<p className="text-muted-foreground text-xs font-semibold tracking-wide uppercase">
							New Domain
						</p>
						<div className="grid gap-3 sm:grid-cols-2">
							<DetailItem
								label="Partner preferred domain"
								value={order.whiteLabelPreferredDomain || "—"}
							/>
							<DetailItem
								label="Domain management"
								value={domainManagementLabel(order.whiteLabelDomainManagement)}
							/>
						</div>
						<DetailItem
							label="Description of service required"
							value={order.whiteLabelServiceDescription || "—"}
						/>
					</CardContent>
				</Card>
			) : null}

			{order.includeApiIntegration ? (
				<Card>
					<CardHeader>
						<CardTitle className="text-base">API / Integration Details</CardTitle>
					</CardHeader>
					<CardContent className="space-y-4">
						<div className="grid gap-3 sm:grid-cols-2">
							<DetailItem
								label="System for integration"
								value={order.apiSystemForIntegration || "—"}
							/>
							<DetailItem
								label="Hosting"
								value={order.apiHostingType ? prettyLabel(order.apiHostingType) : "—"}
							/>
						</div>
						<p className="text-muted-foreground text-xs font-semibold tracking-wide uppercase">
							Existing Domain
						</p>
						<div className="grid gap-3 sm:grid-cols-2">
							<DetailItem
								label="Partner preferred domain"
								value={order.apiPreferredDomain || "—"}
							/>
							<DetailItem
								label="Domain management"
								value={domainManagementLabel(order.apiDomainManagement)}
							/>
						</div>
						<DetailItem
							label="Description of service required"
							value={order.apiServiceDescription || "—"}
						/>
					</CardContent>
				</Card>
			) : null}

			<Card>
				<CardHeader>
					<CardTitle className="text-base">Order status</CardTitle>
				</CardHeader>
				<CardContent className="space-y-3">
					<div className="max-w-xs">
						<Select
							value={nextStatus ?? order.status}
							onValueChange={value => setNextStatus(value as PartnerOrderStatus)}
						>
							<SelectTrigger>
								<SelectValue />
							</SelectTrigger>
							<SelectContent>
								{STATUS_OPTIONS.map(option => (
									<SelectItem key={option} value={option}>
										{prettyLabel(option)}
									</SelectItem>
								))}
							</SelectContent>
						</Select>
					</div>
					<Button
						type="button"
						disabled={!statusChanged || updateStatus.isPending}
						onClick={() => void onUpdateStatus()}
					>
						{updateStatus.isPending ? "Updating…" : "Update status"}
					</Button>
				</CardContent>
			</Card>
		</div>
	)
}
