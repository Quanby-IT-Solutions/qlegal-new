"use client"

import * as React from "react"
import type { Route } from "next"
import Link from "next/link"
import { ArrowLeft01Icon, Download01Icon, EyeIcon, File01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { useQuery } from "@tanstack/react-query"
import { toast } from "sonner"

import {
	ENTERPRISE_APPLICATION_DOCUMENT_LABELS,
	ENTERPRISE_APPLICATION_DOCUMENT_TYPES,
	type EnterpriseApplication,
	type EnterpriseApplicationDocumentType,
	type EnterpriseDeploymentMethod,
	type EnterpriseInHouseLegalTeamStatus,
} from "@repo/contracts"

import { ScrollablePdfPreview } from "@/core/components/scrollable-pdf-preview"
import { Badge } from "@/core/components/ui/badge"
import { Button, buttonVariants } from "@/core/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/core/components/ui/card"
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@/core/components/ui/dialog"
import { Separator } from "@/core/components/ui/separator"
import { Skeleton } from "@/core/components/ui/skeleton"
import { cn } from "@/core/lib/utils"
import { orpcClient } from "@/services/orpc/client"
import { env } from "@/env"

type ApplicationDocument = EnterpriseApplication["documents"][number]

const DEPLOYMENT_METHOD_LABELS: Record<EnterpriseDeploymentMethod, string> = {
	web_platform_only: "Web platform only",
	api_sandbox_integration: "API / sandbox integration",
	corporate_website: "Corporate website embedding",
}

const IN_HOUSE_LEGAL_LABELS: Record<EnterpriseInHouseLegalTeamStatus, string> = {
	yes_in_house_enps: "Yes — in-house ENPs",
	no_ondemand_network: "No — on-demand network",
	hybrid_fallback_ondemand: "Hybrid — fallback to on-demand",
}

interface EnterpriseAppClient {
	enterpriseApplication: {
		getById: (input: { id: string }) => Promise<EnterpriseApplication>
	}
}

export function EnterpriseApplicationDetailContent({
	applicationId,
	backHref,
	backLabel = "Back to inquiries",
}: {
	applicationId: string
	backHref: string
	backLabel?: string
}) {
	const [preview, setPreview] = React.useState<{
		title: string
		fileName: string
		url: string
		mimeType: string
	} | null>(null)
	const [busyDocId, setBusyDocId] = React.useState<string | null>(null)
	const apiBase = env.NEXT_PUBLIC_API_BASE_URL.replace(/\/$/, "")
	const applicationQ = useQuery({
		queryKey: ["enterprise-application", applicationId],
		queryFn: async () =>
			(orpcClient as unknown as EnterpriseAppClient).enterpriseApplication.getById({
				id: applicationId,
			}),
	})

	React.useEffect(() => {
		return () => {
			if (preview?.url) URL.revokeObjectURL(preview.url)
		}
	}, [preview?.url])

	async function handleViewDocument(args: {
		applicationId: string
		doc: ApplicationDocument
		label: string
	}) {
		setBusyDocId(args.doc.id)
		try {
			const blob = await fetchDocumentBlob(
				documentUrl(apiBase, args.applicationId, args.doc.id, true)
			)
			const url = URL.createObjectURL(blob)
			setPreview(current => {
				if (current?.url) URL.revokeObjectURL(current.url)
				return { title: args.label, fileName: args.doc.fileName, url, mimeType: blob.type }
			})
		} catch (error) {
			toast.error(error instanceof Error ? error.message : "Could not open document")
		} finally {
			setBusyDocId(null)
		}
	}

	async function handleDownloadDocument(args: { applicationId: string; doc: ApplicationDocument }) {
		setBusyDocId(args.doc.id)
		try {
			const blob = await fetchDocumentBlob(
				documentUrl(apiBase, args.applicationId, args.doc.id, false)
			)
			const url = URL.createObjectURL(blob)
			const anchor = document.createElement("a")
			anchor.href = url
			anchor.download = args.doc.fileName
			anchor.click()
			URL.revokeObjectURL(url)
		} catch (error) {
			toast.error(error instanceof Error ? error.message : "Could not download document")
		} finally {
			setBusyDocId(null)
		}
	}

	if (applicationQ.isPending) {
		return (
			<div className="space-y-4">
				<Skeleton className="h-10 w-40" />
				<Skeleton className="h-80 w-full" />
			</div>
		)
	}

	if (applicationQ.isError || !applicationQ.data) {
		return (
			<p className="text-destructive text-sm" role="alert">
				{applicationQ.error instanceof Error
					? applicationQ.error.message
					: "Could not load enterprise application details."}
			</p>
		)
	}

	const application = applicationQ.data
	const submittedDocs = application.documents.length

	return (
		<div className="space-y-6">
			<Link
				href={backHref as Route}
				className={cn(
					buttonVariants({ variant: "ghost", size: "sm" }),
					"text-muted-foreground -ml-2 gap-1.5"
				)}
			>
				<HugeiconsIcon icon={ArrowLeft01Icon} className="size-4" strokeWidth={2} />
				{backLabel}
			</Link>

			<Card>
				<CardHeader className="flex flex-row items-start justify-between gap-3 space-y-0">
					<div className="space-y-1">
						<CardTitle className="text-base">Application details</CardTitle>
						<p className="text-muted-foreground text-sm">
							Read-only enterprise application submitted by the customer.
						</p>
					</div>
					<Badge variant="secondary" className="shrink-0">
						Submitted
					</Badge>
				</CardHeader>
				<CardContent>
					<EnterpriseApplicationFields application={application} />
				</CardContent>
			</Card>

			<Card>
				<CardHeader className="flex flex-row items-center justify-between gap-3 space-y-0">
					<div className="space-y-1">
						<CardTitle className="text-base">Submitted documents</CardTitle>
						<p className="text-muted-foreground text-sm">
							Compliance PDFs uploaded with the enterprise application.
						</p>
					</div>
					<Badge variant="outline" className="shrink-0">
						{submittedDocs} {submittedDocs === 1 ? "file" : "files"}
					</Badge>
				</CardHeader>
				<CardContent>
					<ul className="divide-border divide-y rounded-lg border">
						{ENTERPRISE_APPLICATION_DOCUMENT_TYPES.map(documentType => {
							const doc = documentsByType(application.documents).get(documentType)
							const label = ENTERPRISE_APPLICATION_DOCUMENT_LABELS[documentType]
							return (
								<li
									key={documentType}
									className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
								>
									<div className="flex min-w-0 items-start gap-3">
										<div className="bg-muted text-muted-foreground flex size-9 shrink-0 items-center justify-center rounded-md border">
											<HugeiconsIcon icon={File01Icon} className="size-4" strokeWidth={2} />
										</div>
										<div className="min-w-0">
											<p className="font-medium">{label}</p>
											{doc ? (
												<p className="text-muted-foreground text-xs">
													{doc.fileName} · {formatFileSize(doc.sizeBytes)} · uploaded{" "}
													{formatDateTime(doc.createdAt)}
												</p>
											) : (
												<p className="text-destructive text-xs">Not submitted</p>
											)}
										</div>
									</div>
									{doc ? (
										<div className="flex shrink-0 items-center gap-2 self-end sm:self-auto">
											<Button
												type="button"
												variant="outline"
												size="sm"
												disabled={busyDocId === doc.id}
												onClick={() =>
													void handleViewDocument({
														applicationId: application.id,
														doc,
														label,
													})
												}
											>
												<HugeiconsIcon icon={EyeIcon} className="size-3.5" strokeWidth={2} />
												View
											</Button>
											<Button
												type="button"
												variant="outline"
												size="sm"
												disabled={busyDocId === doc.id}
												onClick={() =>
													void handleDownloadDocument({
														applicationId: application.id,
														doc,
													})
												}
											>
												<HugeiconsIcon icon={Download01Icon} className="size-3.5" strokeWidth={2} />
												Download
											</Button>
										</div>
									) : null}
								</li>
							)
						})}
					</ul>
				</CardContent>
			</Card>

			<Dialog
				open={Boolean(preview)}
				onOpenChange={open => {
					if (!open) {
						setPreview(current => {
							if (current?.url) URL.revokeObjectURL(current.url)
							return null
						})
					}
				}}
			>
				<DialogContent className="flex max-h-[90vh] w-full flex-col gap-3 sm:max-w-4xl">
					<DialogHeader>
						<DialogTitle>{preview?.title ?? "Document"}</DialogTitle>
						<DialogDescription>{preview?.fileName}</DialogDescription>
					</DialogHeader>
					{preview &&
					(preview.mimeType.startsWith("image/") ||
						/\.(png|jpe?g|gif|webp|avif|bmp|svg)$/i.test(preview.fileName)) ? (
						<div className="bg-muted h-[70vh] overflow-auto rounded-md border p-2">
							{/* eslint-disable-next-line @next/next/no-img-element -- authenticated image blob */}
							<img src={preview.url} alt={preview.fileName} className="mx-auto max-w-full" />
						</div>
					) : preview ? (
						<ScrollablePdfPreview
							title={preview.fileName}
							src={preview.url}
							className="bg-muted h-[70vh] w-full rounded-md border"
						/>
					) : null}
				</DialogContent>
			</Dialog>
		</div>
	)
}

function prettyLabel(value: string): string {
	return value.replace(/_/g, " ")
}

function formatFileSize(bytes: number): string {
	if (bytes < 1024) return `${bytes} B`
	if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
	return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

function formatDateTime(value: Date | string): string {
	return new Date(value).toLocaleString()
}

function trainingSlotLabels(application: EnterpriseApplication): string[] {
	if (application.trainingScheduleOption === "custom") {
		return [application.customSchedule1, application.customSchedule2, application.customSchedule3]
			.map(slot => slot?.trim())
			.filter((slot): slot is string => Boolean(slot))
	}
	const slots: string[] = []
	if (application.standardSlotTuesday) slots.push("Tuesday 10:00 AM – 11:00 AM PHT")
	if (application.standardSlotThursday) slots.push("Thursday 2:00 PM – 3:00 PM PHT")
	if (application.standardSlotSaturday) slots.push("Saturday 1:00 PM – 3:00 PM PHT")
	return slots
}

function documentsByType(
	documents: EnterpriseApplication["documents"]
): Map<EnterpriseApplicationDocumentType, ApplicationDocument> {
	const map = new Map<EnterpriseApplicationDocumentType, ApplicationDocument>()
	for (const doc of documents) {
		map.set(doc.documentType, doc)
	}
	return map
}

function documentUrl(apiBase: string, applicationId: string, documentId: string, inline = false) {
	const url = `${apiBase}/v1/enterprise-applications/${applicationId}/documents/${documentId}/download`
	return inline ? `${url}?inline=1` : url
}

async function fetchDocumentBlob(url: string): Promise<Blob> {
	const res = await fetch(url, { credentials: "include" })
	if (!res.ok) {
		throw new Error(res.status === 401 || res.status === 403 ? "Not authorized" : "Download failed")
	}
	return res.blob()
}

function EnterpriseApplicationFields({ application }: { application: EnterpriseApplication }) {
	const slots = trainingSlotLabels(application)

	return (
		<div className="space-y-6 text-sm">
			<section className="space-y-3">
				<SectionTitle>Part I — Company</SectionTitle>
				<div className="grid gap-3 sm:grid-cols-2">
					<Detail label="Registered corporate name" value={application.registeredCorporateName} />
					<Detail label="Trade / DBA name" value={application.tradeDbaName || "—"} />
					<Detail
						label="SEC / DTI registration number"
						value={application.secDtiRegistrationNumber}
					/>
					<Detail
						label="TIN"
						value={`${application.tin} (${application.taxRegistrationType.toUpperCase()})`}
					/>
					<Detail
						label="Registered head office address"
						value={application.registeredHeadOfficeAddress}
						className="sm:col-span-2"
					/>
					<Detail
						label="Primary corporate website"
						value={application.primaryCorporateWebsite || "—"}
					/>
					<Detail label="Whitelisted email domains" value={application.whitelistedEmailDomains} />
				</div>
			</section>

			<Separator />

			<section className="space-y-3">
				<SectionTitle>Part II — Contacts</SectionTitle>
				<div className="grid gap-4 sm:grid-cols-2">
					<div className="space-y-3">
						<p className="text-muted-foreground text-[0.6875rem] font-semibold tracking-wider uppercase">
							Authorized signatory
						</p>
						<Detail label="Full name" value={application.signatoryFullName} />
						<Detail label="Corporate title" value={application.signatoryCorporateTitle} />
						<Detail
							label="Email"
							value={application.signatoryEmail}
							href={`mailto:${application.signatoryEmail}`}
						/>
						<Detail label="Phone" value={application.signatoryPhone} />
						<Detail
							label="Presented ID type & number"
							value={application.signatoryIdTypeAndNumber}
						/>
					</div>
					<div className="space-y-3">
						<p className="text-muted-foreground text-[0.6875rem] font-semibold tracking-wider uppercase">
							System administrator
						</p>
						<Detail label="Full name" value={application.adminFullName} />
						<Detail label="Corporate title" value={application.adminCorporateTitle} />
						<Detail
							label="Email"
							value={application.adminEmail}
							href={`mailto:${application.adminEmail}`}
						/>
						<Detail label="Phone" value={application.adminPhone} />
					</div>
				</div>
			</section>

			<Separator />

			<section className="space-y-3">
				<SectionTitle>Part III — Scope</SectionTitle>
				<div className="grid gap-3 sm:grid-cols-2">
					<Detail label="Estimated monthly volume" value={application.estimatedMonthlyVolume} />
					<Detail
						label="In-house legal team"
						value={IN_HOUSE_LEGAL_LABELS[application.inHouseLegalTeamStatus]}
					/>
					<Detail
						label="Deployment methods"
						value={application.deploymentMethods
							.map(method => DEPLOYMENT_METHOD_LABELS[method] ?? prettyLabel(method))
							.join(", ")}
						className="sm:col-span-2"
					/>
					<div className="sm:col-span-2">
						<p className="text-muted-foreground text-[0.6875rem] font-semibold tracking-wider uppercase">
							Primary objective
						</p>
						<p className="mt-1 whitespace-pre-wrap">{application.primaryObjective}</p>
					</div>
				</div>
			</section>

			<Separator />

			<section className="space-y-3">
				<SectionTitle>Part IV — Training</SectionTitle>
				<div className="grid gap-3 sm:grid-cols-2">
					<Detail
						label="Schedule option"
						value={
							application.trainingScheduleOption === "standard"
								? "Standard weekly slots"
								: "Custom preferred dates"
						}
					/>
					<Detail label="Approximate attendees" value={application.approximateAttendees} />
					<div className="sm:col-span-2">
						<p className="text-muted-foreground text-[0.6875rem] font-semibold tracking-wider uppercase">
							Selected slots / dates
						</p>
						{slots.length > 0 ? (
							<div className="mt-2 flex flex-wrap gap-2">
								{slots.map(slot => (
									<Badge key={slot} variant="secondary" className="font-normal">
										{slot}
									</Badge>
								))}
							</div>
						) : (
							<p className="mt-1">—</p>
						)}
					</div>
				</div>
			</section>

			<Separator />

			<section className="space-y-3">
				<SectionTitle>Part V — Compliance & sign-off</SectionTitle>
				<div className="grid gap-3 sm:grid-cols-2">
					<Detail label="Printed signatory name" value={application.signatoryPrintedName} />
					<Detail label="Designated corporate title" value={application.designatedCorporateTitle} />
					<Detail label="Signed date" value={application.signedAtDate} />
					<Detail label="Terms accepted at" value={formatDateTime(application.acceptedTermsAt)} />
					<div className="sm:col-span-2">
						<p className="text-muted-foreground mb-2 text-[0.6875rem] font-semibold tracking-wider uppercase">
							Signature
						</p>
						{application.signatureDataUrl ? (
							<div className="bg-muted/40 inline-block rounded-md border p-3">
								{/* eslint-disable-next-line @next/next/no-img-element */}
								<img
									src={application.signatureDataUrl}
									alt={`Signature of ${application.signatoryPrintedName}`}
									className="max-h-40 max-w-full bg-white"
								/>
							</div>
						) : (
							<p>—</p>
						)}
					</div>
				</div>
			</section>

			<p className="text-muted-foreground text-xs">
				Application ID {application.id} · submitted {formatDateTime(application.createdAt)}
			</p>
		</div>
	)
}

function SectionTitle({ children }: { children: React.ReactNode }) {
	return <h3 className="text-sm font-semibold tracking-tight">{children}</h3>
}

function Detail({
	label,
	value,
	href,
	className,
}: {
	label: string
	value: string
	href?: string
	className?: string
}) {
	return (
		<div className={className}>
			<p className="text-muted-foreground text-[0.6875rem] font-semibold tracking-wider uppercase">
				{label}
			</p>
			{href ? (
				<a href={href} className="mt-0.5 block hover:underline">
					{value}
				</a>
			) : (
				<p className="mt-0.5 whitespace-pre-wrap">{value}</p>
			)}
		</div>
	)
}
