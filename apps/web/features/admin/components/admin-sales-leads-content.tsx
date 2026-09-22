"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { Link04Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import type { AdminSalesLead, PreparedEnterpriseFormManagement } from "@repo/contracts"

import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/core/components/ui/card"
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
	DialogTrigger,
} from "@/core/components/ui/dialog"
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
import { useAdminSalesLeadsQuery } from "@/features/admin/api/admin.hooks"
import { useEnterprisePrefilledFormsListQuery } from "@/features/enterprise-prefilled-forms/api/enterprise-prefilled-forms.hooks"
import { SalesPrefilledEnterpriseForm } from "@/features/enterprise-prefilled-forms/components/sales-prefilled-enterprise-form"

const PAGE_SIZE = 20

type SalesLeadStatus = AdminSalesLead["status"]
type SalesLeadHelpTopic = AdminSalesLead["helpTopic"]

type StatusFilter = SalesLeadStatus | "all"
type HelpTopicFilter = SalesLeadHelpTopic | "all"

const STATUS_OPTIONS: StatusFilter[] = ["all", "new", "contacted", "qualified", "closed"]

const HELP_TOPIC_OPTIONS: { value: HelpTopicFilter; label: string }[] = [
	{ value: "all", label: "All topics" },
	{ value: "demo", label: "Product demo" },
	{ value: "enterprise", label: "Enterprise firm setup" },
	{ value: "integration", label: "API / integration" },
	{ value: "partnership", label: "Partnership" },
	{ value: "other", label: "Something else" },
]

function prettyLabel(value: string): string {
	return value.replace(/_/g, " ")
}

function helpTopicLabel(topic: SalesLeadHelpTopic): string {
	return HELP_TOPIC_OPTIONS.find(option => option.value === topic)?.label ?? prettyLabel(topic)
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

function preparedFormStatusLabel(
	form: PreparedEnterpriseFormManagement
): "Prepared" | "Link generated" | "Submitted" {
	if (form.status === "submitted") return "Submitted"
	if (form.status === "sent") return "Link generated"
	return "Prepared"
}

function preparedFormStatusVariant(
	form: PreparedEnterpriseFormManagement
): "default" | "secondary" | "outline" {
	if (form.status === "submitted") return "default"
	if (form.status === "sent") return "secondary"
	return "outline"
}

function preparedFormCompany(form: PreparedEnterpriseFormManagement): string {
	const value = form.values.registeredCorporateName
	return typeof value === "string" && value.trim() ? value : "Unnamed enterprise form"
}

function preparedFormSignatory(form: PreparedEnterpriseFormManagement): string {
	const value = form.values.signatoryFullName
	return typeof value === "string" && value.trim() ? value : "Signatory not set"
}

function preparedFormSource(form: PreparedEnterpriseFormManagement): string {
	if (form.salesLeadId) return `Sales inquiry #${form.salesLeadId}`
	if (form.conversationId) return "QChat conversation"
	return "Standalone form"
}

export function AdminSalesLeadsContent({
	leadsBasePath = "/admin/sales-leads",
}: {
	leadsBasePath?: string
}) {
	const router = useRouter()
	const [page, setPage] = React.useState(0)
	const [searchInput, setSearchInput] = React.useState("")
	const [query, setQuery] = React.useState("")
	const [status, setStatus] = React.useState<StatusFilter>("all")
	const [helpTopic, setHelpTopic] = React.useState<HelpTopicFilter>("all")
	const [enterpriseFormOpen, setEnterpriseFormOpen] = React.useState(false)

	React.useEffect(() => {
		const timer = window.setTimeout(() => {
			setQuery(searchInput.trim())
			setPage(0)
		}, 250)
		return () => window.clearTimeout(timer)
	}, [searchInput])

	const offset = page * PAGE_SIZE
	const leadsQ = useAdminSalesLeadsQuery({
		limit: PAGE_SIZE,
		offset,
		...(query ? { q: query } : {}),
		...(status !== "all" ? { status } : {}),
		...(helpTopic !== "all" ? { helpTopic } : {}),
	})
	const preparedFormsQ = useEnterprisePrefilledFormsListQuery({ limit: 10, offset: 0 })

	const items = leadsQ.data?.items ?? []
	const preparedForms = preparedFormsQ.data?.items ?? []
	const total = leadsQ.data?.total ?? 0
	const canPrev = page > 0
	const canNext = offset + PAGE_SIZE < total
	const rangeStart = total > 0 ? offset + 1 : 0
	const rangeEnd = Math.min(offset + items.length, total)

	return (
		<div className="space-y-4">
			<Card>
				<CardHeader className="gap-4">
					<div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
						<div>
							<CardTitle>Sales inquiries</CardTitle>
							<p className="text-muted-foreground mt-1 text-sm">
								Review Contact Sales and Enterprise account signup inquiries, then prepare a secure
								enterprise application link for qualified customers.
							</p>
						</div>
						<Dialog open={enterpriseFormOpen} onOpenChange={setEnterpriseFormOpen}>
							<DialogTrigger render={<Button type="button" className="shrink-0" />}>
								<HugeiconsIcon icon={Link04Icon} className="size-4" strokeWidth={2} />
								Create enterprise form
							</DialogTrigger>
							<DialogContent className="max-h-[92vh] w-[min(94vw,56rem)] max-w-[min(94vw,56rem)] overflow-y-auto p-0 sm:max-w-none">
								<DialogHeader className="px-4 pt-4 pr-12">
									<DialogTitle>Create enterprise form</DialogTitle>
									<DialogDescription>
										Prefill the enterprise application, lock any fields the customer can&apos;t
										edit, then generate a secure link to send through sales communication.
									</DialogDescription>
								</DialogHeader>
								<div className="px-4 pb-6">
									<SalesPrefilledEnterpriseForm />
								</div>
							</DialogContent>
						</Dialog>
					</div>
					<div className="grid grid-cols-1 gap-3 sm:max-w-4xl sm:grid-cols-3">
						<Input
							placeholder="Search name, email, company, title"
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
						<Select
							value={helpTopic}
							onValueChange={value => {
								setHelpTopic(value as HelpTopicFilter)
								setPage(0)
							}}
						>
							<SelectTrigger>
								<SelectValue>
									{HELP_TOPIC_OPTIONS.find(option => option.value === helpTopic)?.label ??
										"All topics"}
								</SelectValue>
							</SelectTrigger>
							<SelectContent>
								{HELP_TOPIC_OPTIONS.map(option => (
									<SelectItem key={option.value} value={option.value}>
										{option.label}
									</SelectItem>
								))}
							</SelectContent>
						</Select>
					</div>
				</CardHeader>
				<CardContent>
					{leadsQ.isPending ? (
						<div className="space-y-2">
							<Skeleton className="h-10 w-full" />
							<Skeleton className="h-10 w-full" />
							<Skeleton className="h-10 w-full" />
						</div>
					) : leadsQ.isError ? (
						<p className="text-destructive text-sm" role="alert">
							{leadsQ.error instanceof Error
								? leadsQ.error.message
								: "Could not load sales inquiries."}
						</p>
					) : items.length === 0 ? (
						<p className="text-muted-foreground text-sm">No sales inquiries found.</p>
					) : (
						<>
							<Table>
								<TableHeader>
									<TableRow>
										<TableHead>Submitted</TableHead>
										<TableHead>Contact</TableHead>
										<TableHead>Company</TableHead>
										<TableHead>Topic</TableHead>
										<TableHead>Status</TableHead>
										<TableHead className="text-right">Action</TableHead>
									</TableRow>
								</TableHeader>
								<TableBody>
									{items.map(lead => (
										<TableRow key={lead.id}>
											<TableCell className="text-sm whitespace-nowrap">
												{new Date(lead.createdAt).toLocaleString()}
											</TableCell>
											<TableCell className="max-w-[18rem]">
												<p className="truncate text-sm font-medium">
													{lead.firstName} {lead.lastName}
												</p>
												<p className="text-muted-foreground truncate text-xs">{lead.email}</p>
											</TableCell>
											<TableCell className="max-w-[16rem]">
												<p className="truncate text-sm">{lead.companyName}</p>
												<p className="text-muted-foreground truncate text-xs">{lead.title}</p>
											</TableCell>
											<TableCell>
												<div className="max-w-[14rem]">
													<Badge variant="secondary">{helpTopicLabel(lead.helpTopic)}</Badge>
													{lead.helpDetails?.trim() ? (
														<p className="text-muted-foreground mt-1 line-clamp-2 text-xs">
															{lead.helpDetails}
														</p>
													) : null}
												</div>
											</TableCell>
											<TableCell>
												<Badge variant={statusBadgeVariant(lead.status)}>
													{prettyLabel(lead.status)}
												</Badge>
											</TableCell>
											<TableCell className="text-right">
												<Button
													type="button"
													variant="outline"
													size="sm"
													onClick={() => router.push(`${leadsBasePath}/${lead.id}`)}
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
										disabled={!canPrev || leadsQ.isFetching}
										onClick={() => setPage(prev => Math.max(0, prev - 1))}
									>
										Previous
									</Button>
									<Button
										type="button"
										variant="outline"
										size="sm"
										disabled={!canNext || leadsQ.isFetching}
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
			<Card>
				<CardHeader>
					<CardTitle>Generated enterprise forms</CardTitle>
					<p className="text-muted-foreground mt-1 text-sm">
						Track prepared enterprise application links created by sales and whether the applicant
						has submitted them.
					</p>
				</CardHeader>
				<CardContent>
					{preparedFormsQ.isPending ? (
						<div className="space-y-2">
							<Skeleton className="h-10 w-full" />
							<Skeleton className="h-10 w-full" />
						</div>
					) : preparedFormsQ.isError ? (
						<p className="text-destructive text-sm" role="alert">
							{preparedFormsQ.error instanceof Error
								? preparedFormsQ.error.message
								: "Could not load generated enterprise forms."}
						</p>
					) : preparedForms.length === 0 ? (
						<p className="text-muted-foreground text-sm">
							No generated enterprise forms yet. Create one when sales has enough verified
							information to prepare the application.
						</p>
					) : (
						<Table>
							<TableHeader>
								<TableRow>
									<TableHead>Created</TableHead>
									<TableHead>Company</TableHead>
									<TableHead>Signatory</TableHead>
									<TableHead>Source</TableHead>
									<TableHead>Status</TableHead>
									<TableHead>Updated</TableHead>
								</TableRow>
							</TableHeader>
							<TableBody>
								{preparedForms.map(form => (
									<TableRow key={form.id}>
										<TableCell className="text-sm whitespace-nowrap">
											{new Date(form.createdAt).toLocaleString()}
										</TableCell>
										<TableCell className="max-w-[18rem]">
											<p className="truncate text-sm font-medium">{preparedFormCompany(form)}</p>
											<p className="text-muted-foreground truncate text-xs">{form.id}</p>
										</TableCell>
										<TableCell className="max-w-[14rem]">
											<p className="truncate text-sm">{preparedFormSignatory(form)}</p>
										</TableCell>
										<TableCell>
											<span className="text-muted-foreground text-sm">
												{preparedFormSource(form)}
											</span>
										</TableCell>
										<TableCell>
											<Badge variant={preparedFormStatusVariant(form)}>
												{preparedFormStatusLabel(form)}
											</Badge>
										</TableCell>
										<TableCell className="text-sm whitespace-nowrap">
											{new Date(form.updatedAt).toLocaleString()}
										</TableCell>
									</TableRow>
								))}
							</TableBody>
						</Table>
					)}
				</CardContent>
			</Card>
		</div>
	)
}
