"use client"

import * as React from "react"
import type { Route } from "next"
import Link from "next/link"

import type { AdminEnpPartnerApplication } from "@repo/contracts"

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
	useAdminEnpPartnerApplicationQuery,
	useUpdateAdminEnpPartnerApplicationStatusMutation,
} from "@/features/admin/api/admin.hooks"

type ApplicationStatus = AdminEnpPartnerApplication["status"]

const STATUS_OPTIONS: ApplicationStatus[] = ["new", "under_review", "approved", "rejected"]

const SERVICE_COVERAGE_LABELS: Record<string, string> = {
	electronic: "Electronic Notarization",
	remote: "Remote Electronic Notarization",
	inPerson: "In-Person Notarization",
	both: "Both Electronic and In-Person Notarization",
}

const AVAILABILITY_LABELS: Record<string, string> = {
	weekdays: "Weekdays",
	weekends: "Weekends",
	afterHours: "After Office Hours",
	always: "24/7 Availability (In demand ENP)",
}

const INTEREST_LABELS: Record<string, string> = {
	expand: "Expand my notarial practice",
	remote: "Serve clients remotely",
	reach: "Increase client reach",
	technology: "Access electronic notarization technology",
	records: "Streamline notarial recordkeeping",
	opportunities: "Generate additional professional opportunities",
	other: "Other",
}

const CLIENT_COVERAGE_LABELS: Record<string, string> = {
	individual: "Individual Clients",
	business: "Businesses / Corporations",
	government: "Government Agencies",
	realEstate: "Real Estate / Property Transactions",
	legalDocs: "Legal Documents",
	contracts: "Contracts and Agreements",
	affidavits: "Affidavits and Sworn Statements",
	other: "Other",
}

const DOCUMENT_LABELS: Record<string, string> = {
	govId: "Valid Government-Issued ID",
	commission: "Supreme Court Notarial Commission",
	businessPermit: "Business Permit",
	tin: "TIN IDs",
	other: "Other Documents",
}

function prettyLabel(value: string): string {
	return value.replace(/_/g, " ")
}

function statusBadgeVariant(
	status: ApplicationStatus
): "default" | "secondary" | "outline" | "destructive" {
	switch (status) {
		case "new":
			return "outline"
		case "under_review":
			return "secondary"
		case "approved":
			return "default"
		case "rejected":
			return "destructive"
		default:
			return "outline"
	}
}

function yesNoLabel(value: string): string {
	if (value === "yes") return "Yes"
	if (value === "no") return "No"
	return prettyLabel(value)
}

function enpStatusLabel(status: AdminEnpPartnerApplication["electronicNotaryStatus"]): string {
	switch (status) {
		case "yes":
			return "Yes — commissioned ENP"
		case "pending":
			return "Application pending"
		case "no":
			return "No"
		default:
			return prettyLabel(status)
	}
}

function DetailItem({ label, value }: { label: string; value: React.ReactNode }) {
	return (
		<div>
			<p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">{label}</p>
			<div className="mt-1 text-sm whitespace-pre-wrap">{value}</div>
		</div>
	)
}

function listLabel(value: string, labels: Record<string, string>): string {
	return labels[value] ?? prettyLabel(value)
}

function ListDetailItem({
	label,
	values,
	labels,
}: {
	label: string
	values: string[]
	labels: Record<string, string>
}) {
	return (
		<DetailItem
			label={label}
			value={
				values.length > 0 ? (
					<ul className="list-disc space-y-1 pl-5">
						{values.map(value => (
							<li key={value}>{listLabel(value, labels)}</li>
						))}
					</ul>
				) : (
					"—"
				)
			}
		/>
	)
}

interface AdminEnpPartnerApplicationDetailContentProps {
	applicationId: number
	applicationsBasePath?: string
}

export function AdminEnpPartnerApplicationDetailContent({
	applicationId,
	applicationsBasePath = "/admin/enp-partner-applications",
}: AdminEnpPartnerApplicationDetailContentProps) {
	const applicationQ = useAdminEnpPartnerApplicationQuery(applicationId)
	const updateStatus = useUpdateAdminEnpPartnerApplicationStatusMutation()
	const [nextStatus, setNextStatus] = React.useState<ApplicationStatus | null>(null)

	React.useEffect(() => {
		if (applicationQ.data) {
			setNextStatus(applicationQ.data.status)
		}
	}, [applicationQ.data])

	async function onUpdateStatus() {
		if (!nextStatus) return
		await updateStatus.mutateAsync({ id: applicationId, status: nextStatus })
	}

	if (applicationQ.isPending) {
		return (
			<div className="space-y-4">
				<Skeleton className="h-20 w-full" />
				<Skeleton className="h-40 w-full" />
			</div>
		)
	}

	if (applicationQ.isError || !applicationQ.data) {
		return (
			<p className="text-destructive text-sm" role="alert">
				{applicationQ.error instanceof Error
					? applicationQ.error.message
					: "ENP partner application not found."}
			</p>
		)
	}

	const application = applicationQ.data
	const statusChanged = nextStatus !== null && nextStatus !== application.status

	return (
		<div className="space-y-6">
			<div className="flex items-center justify-between gap-3">
				<Link
					href={applicationsBasePath as Route}
					className="text-muted-foreground text-sm hover:underline"
				>
					{"<- Back to ENP partner applications"}
				</Link>
				<Badge variant={statusBadgeVariant(application.status)}>
					{prettyLabel(application.status)}
				</Badge>
			</div>

			<Card>
				<CardHeader className="gap-2">
					<CardTitle>{application.fullName}</CardTitle>
					<p className="text-muted-foreground text-sm">
						{application.lawOffice} · {application.email}
					</p>
				</CardHeader>
				<CardContent className="grid gap-3 sm:grid-cols-2">
					<DetailItem label="Mobile" value={application.mobileNumber} />
					<DetailItem label="Submitted" value={new Date(application.createdAt).toLocaleString()} />
				</CardContent>
			</Card>

			<Card>
				<CardHeader>
					<CardTitle className="text-base">Partner attribution</CardTitle>
				</CardHeader>
				<CardContent className="grid gap-3 sm:grid-cols-2">
					<DetailItem label="Partner group" value={application.subOrgName ?? "—"} />
					<DetailItem label="Sub-org ID" value={application.subOrgId ?? "—"} />
				</CardContent>
			</Card>

			<Card>
				<CardHeader>
					<CardTitle className="text-base">I. Personal Information</CardTitle>
				</CardHeader>
				<CardContent className="grid gap-3 sm:grid-cols-2">
					<DetailItem label="Full name" value={application.fullName} />
					<DetailItem
						label="Name as appearing in Supreme Court commission"
						value={application.commissionName}
					/>
					<DetailItem label="Date of birth" value={application.dateOfBirth} />
					<DetailItem label="Email" value={application.email} />
					<div className="sm:col-span-2">
						<DetailItem label="Residential address" value={application.residentialAddress} />
					</div>
				</CardContent>
			</Card>

			<Card>
				<CardHeader>
					<CardTitle className="text-base">II. Professional Information</CardTitle>
				</CardHeader>
				<CardContent className="grid gap-3 sm:grid-cols-2">
					<DetailItem label="Roll of Attorneys No." value={application.rollNumber} />
					<DetailItem label="IBP Chapter" value={application.ibpChapter} />
					<DetailItem label="IBP Membership No." value={application.ibpMembershipNo} />
					<DetailItem label="PTR No." value={application.ptrNo} />
					<DetailItem label="MCLE Compliance No." value={application.mcleComplianceNo} />
					<DetailItem label="Years in legal practice" value={application.yearsInPractice} />
					<DetailItem label="Current law office / firm" value={application.lawOffice} />
					<div className="sm:col-span-2">
						<DetailItem label="Law office address" value={application.lawOfficeAddress} />
					</div>
				</CardContent>
			</Card>

			<Card>
				<CardHeader>
					<CardTitle className="text-base">III. Notarial Commission Information</CardTitle>
				</CardHeader>
				<CardContent className="grid gap-3 sm:grid-cols-2">
					<DetailItem
						label="Commissioned Notary Public"
						value={yesNoLabel(application.commissionedNotary)}
					/>
					<DetailItem
						label="Electronic Notary Public status"
						value={enpStatusLabel(application.electronicNotaryStatus)}
					/>
					<DetailItem
						label="Notarial commission no."
						value={application.notarialCommissionNo || "—"}
					/>
					<DetailItem label="Date issued" value={application.commissionDateIssued || "—"} />
					<DetailItem
						label="Commission valid until"
						value={application.commissionValidUntil || "—"}
					/>
				</CardContent>
			</Card>

			<Card>
				<CardHeader>
					<CardTitle className="text-base">IV. Electronic Notarization Information</CardTitle>
				</CardHeader>
				<CardContent className="space-y-4">
					<div className="grid gap-3 sm:grid-cols-2">
						<DetailItem
							label="Affiliated with ENF"
							value={yesNoLabel(application.affiliatedWithEnf)}
						/>
						<DetailItem
							label="Electronic seal and digital signing"
							value={yesNoLabel(application.hasElectronicSeal)}
						/>
						{application.affiliatedWithEnf === "yes" ? (
							<>
								<DetailItem label="Name of ENF" value={application.enfName || "—"} />
								<DetailItem
									label="ENF accreditation details"
									value={application.enfAccreditation || "—"}
								/>
							</>
						) : null}
					</div>
					<Separator />
					<div className="grid gap-3 sm:grid-cols-2">
						<ListDetailItem
							label="Preferred service coverage"
							values={application.serviceCoverage}
							labels={SERVICE_COVERAGE_LABELS}
						/>
						<ListDetailItem
							label="Preferred availability"
							values={application.availability}
							labels={AVAILABILITY_LABELS}
						/>
					</div>
				</CardContent>
			</Card>

			<Card>
				<CardHeader>
					<CardTitle className="text-base">V. {brand.shortName} Partner Preferences</CardTitle>
				</CardHeader>
				<CardContent className="space-y-4">
					<ListDetailItem
						label="Interests"
						values={application.interests}
						labels={INTEREST_LABELS}
					/>
					{application.interestOther ? (
						<DetailItem label="Other interest" value={application.interestOther} />
					) : null}
					<ListDetailItem
						label="Preferred client coverage"
						values={application.clientCoverage}
						labels={CLIENT_COVERAGE_LABELS}
					/>
					{application.clientCoverageOther ? (
						<DetailItem label="Other client coverage" value={application.clientCoverageOther} />
					) : null}
				</CardContent>
			</Card>

			<Card>
				<CardHeader>
					<CardTitle className="text-base">VI. Required Documents</CardTitle>
				</CardHeader>
				<CardContent className="space-y-4">
					<ListDetailItem
						label="Documents applicant can provide"
						values={application.documents}
						labels={DOCUMENT_LABELS}
					/>
					{application.documentsOther ? (
						<DetailItem label="Other documents" value={application.documentsOther} />
					) : null}
				</CardContent>
			</Card>

			<Card>
				<CardHeader>
					<CardTitle className="text-base">VII. Declaration and Consent</CardTitle>
				</CardHeader>
				<CardContent className="grid gap-3 sm:grid-cols-2">
					<DetailItem label="Applicant full name" value={application.applicantFullName} />
					<DetailItem label="Signature" value={application.signature} />
					<DetailItem label="Declaration date" value={application.declarationDate} />
					<DetailItem
						label="Declaration confirmed"
						value={application.acceptedDeclaration ? "Yes" : "No"}
					/>
				</CardContent>
			</Card>

			<Card>
				<CardHeader>
					<CardTitle className="text-base">Application status</CardTitle>
				</CardHeader>
				<CardContent className="space-y-3">
					<div className="max-w-xs">
						<Select
							value={nextStatus ?? application.status}
							onValueChange={value => setNextStatus(value as ApplicationStatus)}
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
