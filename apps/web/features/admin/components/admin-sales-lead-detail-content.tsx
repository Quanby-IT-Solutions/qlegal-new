"use client"

import * as React from "react"
import type { Route } from "next"
import Link from "next/link"

import type { AdminSalesLead } from "@repo/contracts"

import { Badge } from "@/core/components/ui/badge"
import { Button, buttonVariants } from "@/core/components/ui/button"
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
	useAdminSalesLeadQuery,
	useUpdateAdminSalesLeadStatusMutation,
} from "@/features/admin/api/admin.hooks"
import { isEnterpriseFirmInterestLead } from "@/features/auth/register/lib/register-account-type"

type SalesLeadStatus = AdminSalesLead["status"]
type SalesLeadHelpTopic = AdminSalesLead["helpTopic"]

const STATUS_OPTIONS: SalesLeadStatus[] = ["new", "contacted", "qualified", "closed"]

const HELP_TOPIC_LABELS: Record<SalesLeadHelpTopic, string> = {
	demo: "Request a product demo",
	enterprise: "Enterprise firm setup / pricing",
	integration: "API / system integration",
	partnership: "Partnership opportunity",
	other: "Something else",
}

function prettyLabel(value: string): string {
	return value.replace(/_/g, " ")
}

function statusBadgeVariant(
	status: SalesLeadStatus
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

interface AdminSalesLeadDetailContentProps {
	leadId: number
	leadsBasePath?: string
}

export function AdminSalesLeadDetailContent({
	leadId,
	leadsBasePath = "/admin/sales-leads",
}: AdminSalesLeadDetailContentProps) {
	const leadQ = useAdminSalesLeadQuery(leadId)
	const updateStatus = useUpdateAdminSalesLeadStatusMutation()
	const [nextStatus, setNextStatus] = React.useState<SalesLeadStatus | null>(null)

	React.useEffect(() => {
		if (leadQ.data) {
			setNextStatus(leadQ.data.status)
		}
	}, [leadQ.data])

	async function onUpdateStatus() {
		if (!nextStatus) return
		await updateStatus.mutateAsync({ id: leadId, status: nextStatus })
	}

	if (leadQ.isPending) {
		return (
			<div className="space-y-4">
				<Skeleton className="h-20 w-full" />
				<Skeleton className="h-40 w-full" />
			</div>
		)
	}

	if (leadQ.isError || !leadQ.data) {
		return (
			<p className="text-destructive text-sm" role="alert">
				{leadQ.error instanceof Error ? leadQ.error.message : "Sales inquiry not found."}
			</p>
		)
	}

	const lead = leadQ.data
	const statusChanged = nextStatus !== null && nextStatus !== lead.status
	const enterpriseFirmSetup = isEnterpriseFirmInterestLead(lead)

	return (
		<div className="space-y-6">
			<div className="flex items-center justify-between gap-3">
				<Link
					href={leadsBasePath as Route}
					className="text-muted-foreground text-sm hover:underline"
				>
					{"<- Back to sales inquiries"}
				</Link>
				<Badge variant={statusBadgeVariant(lead.status)}>{prettyLabel(lead.status)}</Badge>
			</div>

			{enterpriseFirmSetup ? (
				<Card>
					<CardHeader className="gap-2">
						<CardTitle className="text-base">Enterprise firm setup</CardTitle>
						<p className="text-muted-foreground text-sm">
							This inquiry came from Enterprise account signup (or an enterprise sales topic). After
							sales follow-up, a superadmin creates the firm on ENP Onboarding — same DocOnChain
							flow as today — then the firm admin activates via the set-password invite email.
						</p>
					</CardHeader>
					<CardContent className="flex flex-col gap-3 sm:flex-row sm:items-center">
						<Link
							href={"/admin/sub-orgs" as Route}
							className={buttonVariants()}
						>
							Create firm in ENP Onboarding
						</Link>
						<p className="text-muted-foreground text-xs">
							Use firm name &quot;{lead.companyName}&quot;, admin name &quot;{lead.firstName}{" "}
							{lead.lastName}&quot;, and admin email &quot;{lead.email}&quot;. Firm address and notes
							are in the details below.
						</p>
					</CardContent>
				</Card>
			) : null}

			<Card>
				<CardHeader className="gap-2">
					<CardTitle>
						{lead.firstName} {lead.lastName}
					</CardTitle>
					<p className="text-muted-foreground text-sm">
						{lead.title} · {lead.companyName}
					</p>
				</CardHeader>
				<CardContent className="space-y-4">
					<div className="grid gap-3 sm:grid-cols-2">
						<div>
							<p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
								Email
							</p>
							<a href={`mailto:${lead.email}`} className="text-sm hover:underline">
								{lead.email}
							</a>
						</div>
						<div>
							<p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
								Phone
							</p>
							<p className="text-sm">{lead.phone?.trim() || "—"}</p>
						</div>
						<div>
							<p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
								Topic
							</p>
							<p className="text-sm">{HELP_TOPIC_LABELS[lead.helpTopic]}</p>
						</div>
						<div>
							<p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
								Submitted
							</p>
							<p className="text-sm">{new Date(lead.createdAt).toLocaleString()}</p>
						</div>
					</div>
					{lead.helpDetails?.trim() ? (
						<>
							<Separator />
							<div>
								<p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
									How they can be helped
								</p>
								<p className="mt-1 text-sm whitespace-pre-wrap">{lead.helpDetails}</p>
							</div>
						</>
					) : null}
					<Separator />
					<div className="grid gap-3 sm:grid-cols-2">
						<div>
							<p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
								Company
							</p>
							<p className="text-sm">{lead.companyName}</p>
						</div>
						<div>
							<p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
								Title
							</p>
							<p className="text-sm">{lead.title}</p>
						</div>
					</div>
				</CardContent>
			</Card>

			<Card>
				<CardHeader>
					<CardTitle className="text-base">Inquiry status</CardTitle>
				</CardHeader>
				<CardContent className="space-y-3">
					<div className="max-w-xs">
						<Select
							value={nextStatus ?? lead.status}
							onValueChange={value => setNextStatus(value as SalesLeadStatus)}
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
					{updateStatus.isError ? (
						<p className="text-destructive text-sm" role="alert">
							{updateStatus.error instanceof Error
								? updateStatus.error.message
								: "Could not update status."}
						</p>
					) : null}
				</CardContent>
			</Card>
		</div>
	)
}
