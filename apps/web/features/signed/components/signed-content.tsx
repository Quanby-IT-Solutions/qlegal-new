"use client"

import * as React from "react"
import { useSearchParams } from "next/navigation"
import { ArrowDown01Icon, File01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import type { CtcComplianceForm, SignedDocument, UserProfile } from "@repo/contracts"

import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import { Card, CardContent } from "@/core/components/ui/card"
import {
	Collapsible,
	CollapsibleContent,
	CollapsibleTrigger,
} from "@/core/components/ui/collapsible"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { cn } from "@/core/lib/utils"
import { orpc } from "@/services/orpc/client"
import { subscribeQlegalEvent } from "@/services/ws/ws-client"
import { NOTARIZATION_TYPE_LABELS } from "@/features/appointments/lib/labels"
import { useAuthProfileMeQuery } from "@/features/dashboard/api/dashboard.hooks"
import { DocumentReviewPagination } from "@/features/document-review/components/document-review-pagination"
import { VerifyDocumentLink } from "@/features/document-verification/components/verify-document-link"
import { isProfileKycVerified } from "@/features/kyc/lib/profile-kyc-gate"

import {
	useRequestCertifiedTrueCopyMutation,
	useRequestVoidDocumentMutation,
	useSignedCtcPaymentReturnFromAltPayNet,
	useSignedDocumentsQuery,
} from "../api/signed.hooks"
import { uploadVoidRequestAttachment } from "../api/void-request-attachment"
import {
	notarizedHighlightAnnouncement,
	parseNotarizedHighlightSearch,
	resolveNotarizedHighlight,
	type NotarizedHighlightTarget,
} from "../lib/notarized-highlight"
import { NotarizedHighlight } from "./notarized-highlight"
import { defaultRequesterAddress, defaultRequesterName, RequestCtcModal } from "./request-ctc-modal"
import { RequestVoidDialog } from "./request-void-dialog"
import {
	CtcStatusBadge,
	SignedDocumentActions,
	VoidRequestStatusBadge,
} from "./signed-document-actions"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
const signedApi = orpc as any

function formatCompletedAt(iso: string): string {
	try {
		return new Date(iso).toLocaleString("en-PH", {
			month: "short",
			day: "numeric",
			year: "numeric",
			hour: "numeric",
			minute: "2-digit",
		})
	} catch {
		return iso
	}
}

type GroupedSigned = {
	appointmentId: string
	enpName: string
	notarizationType: SignedDocument["notarizationType"]
	appointmentKind: SignedDocument["appointmentKind"]
	completedAt: string
	documents: SignedDocument[]
}

function groupByAppointment(docs: SignedDocument[]): GroupedSigned[] {
	const map = new Map<string, GroupedSigned>()
	for (const doc of docs) {
		const existing = map.get(doc.appointmentId)
		if (existing) {
			existing.documents.push(doc)
			if (new Date(doc.completedAt).getTime() > new Date(existing.completedAt).getTime()) {
				existing.completedAt = doc.completedAt
			}
			continue
		}
		map.set(doc.appointmentId, {
			appointmentId: doc.appointmentId,
			enpName: doc.enpName,
			notarizationType: doc.notarizationType,
			appointmentKind: doc.appointmentKind,
			completedAt: doc.completedAt,
			documents: [doc],
		})
	}
	return [...map.values()].sort(
		(a, b) => new Date(b.completedAt).getTime() - new Date(a.completedAt).getTime()
	)
}

export function SignedContent() {
	const queryClient = useQueryClient()
	const profileQ = useAuthProfileMeQuery()
	const profile = profileQ.data as UserProfile | undefined
	const isPrincipal = profile?.role === "client" || profile?.role === "enp"
	const kycVerified = isProfileKycVerified(profile?.identityStatus)

	useSignedCtcPaymentReturnFromAltPayNet()
	const listQ = useSignedDocumentsQuery(Boolean(isPrincipal && !profileQ.isPending))
	const requestCtc = useRequestCertifiedTrueCopyMutation()
	const requestVoid = useRequestVoidDocumentMutation()
	const [page, setPage] = React.useState(1)
	const [ctcTarget, setCtcTarget] = React.useState<SignedDocument | null>(null)
	const [voidTarget, setVoidTarget] = React.useState<SignedDocument | null>(null)
	const [voidAttachmentUploading, setVoidAttachmentUploading] = React.useState(false)

	React.useEffect(() => {
		if (!isPrincipal) return
		const offUpdated = subscribeQlegalEvent("appointments:updated", payload => {
			if (payload.status === "ended") {
				void queryClient.invalidateQueries({
					queryKey: signedApi.signed.listDocuments.key(),
				})
			}
		})
		const offPayment = subscribeQlegalEvent("signed:ctc-payment-updated", () => {
			void queryClient.invalidateQueries({
				queryKey: signedApi.signed.listDocuments.key(),
			})
		})
		return () => {
			offUpdated()
			offPayment()
		}
	}, [isPrincipal, queryClient])
	const searchParams = useSearchParams()
	const signedDocuments = React.useMemo(
		() => (Array.isArray(listQ.data) ? (listQ.data as SignedDocument[]) : []),
		[listQ.data]
	)
	const grouped = React.useMemo(() => groupByAppointment(signedDocuments), [signedDocuments])
	const highlight = React.useMemo(
		() => resolveNotarizedHighlight(parseNotarizedHighlightSearch(searchParams), signedDocuments),
		[searchParams, signedDocuments]
	)

	const pageSize = 8
	const currentPage = Math.min(page, Math.max(1, Math.ceil(grouped.length / pageSize)))
	const pageGroups = grouped.slice((currentPage - 1) * pageSize, currentPage * pageSize)
	React.useEffect(() => {
		if (highlight.kind !== "session" && highlight.kind !== "document") return
		const index = grouped.findIndex(group => group.appointmentId === highlight.appointmentId)
		if (index >= 0) setPage(Math.floor(index / pageSize) + 1)
	}, [highlight, grouped])

	async function submitCtcRequest(input: {
		requesterAddress: string
		enbCompliance: CtcComplianceForm
		signatureImageData: string
	}) {
		if (!ctcTarget) return
		try {
			await requestCtc.mutateAsync({
				appointmentId: ctcTarget.appointmentId,
				documentFileId: ctcTarget.documentFileId,
				requesterAddress: input.requesterAddress,
				enbCompliance: input.enbCompliance,
				signatureImageData: input.signatureImageData,
			})
			if (input.enbCompliance.paymentMethod === "online") {
				toast.success(
					"Certified true copy request sent. Pay from this page after your notary approves."
				)
			} else {
				toast.success("Certified true copy request sent to your notary.")
			}
			setCtcTarget(null)
		} catch (e) {
			toast.error(getOrpcMutationErrorMessage(e, "Could not submit your request."))
		}
	}

	async function submitVoidRequest(reason: string, file: File | null) {
		if (!voidTarget) return
		let attachmentFileId: string | undefined
		if (file) {
			setVoidAttachmentUploading(true)
			try {
				attachmentFileId = await uploadVoidRequestAttachment({
					file,
					appointmentId: voidTarget.appointmentId,
					documentFileId: voidTarget.documentFileId,
				})
			} catch (e) {
				toast.error(e instanceof Error ? e.message : "Could not upload your PDF.")
				return
			} finally {
				setVoidAttachmentUploading(false)
			}
		}
		try {
			await requestVoid.mutateAsync({
				appointmentId: voidTarget.appointmentId,
				documentFileId: voidTarget.documentFileId,
				reason,
				...(attachmentFileId ? { attachmentFileId } : {}),
			})
			toast.success("Void request sent to your notary.")
			setVoidTarget(null)
		} catch (e) {
			toast.error(getOrpcMutationErrorMessage(e, "Could not submit your void request."))
		}
	}

	if (profileQ.isPending) {
		return (
			<Card>
				<CardContent className="text-muted-foreground py-10 text-sm">Loading…</CardContent>
			</Card>
		)
	}

	if (!isPrincipal) {
		return (
			<Card>
				<CardContent className="text-muted-foreground py-10 text-sm">
					Signed documents are available on client accounts.
				</CardContent>
			</Card>
		)
	}

	if (listQ.isError) {
		return (
			<Card>
				<CardContent className="text-destructive py-10 text-sm">
					Unable to load signed documents. Please try again.
				</CardContent>
			</Card>
		)
	}

	if (listQ.isLoading) {
		return (
			<Card>
				<CardContent className="text-muted-foreground py-10 text-sm">
					Loading signed documents…
				</CardContent>
			</Card>
		)
	}

	if (grouped.length === 0) {
		return (
			<Card>
				<CardContent className="text-muted-foreground py-10 text-sm">
					Signed documents will appear here after your notarization session is complete.
				</CardContent>
			</Card>
		)
	}

	return (
		<div className="space-y-4">
			<div className="bg-muted/30 flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3">
				<p className="text-muted-foreground max-w-2xl text-sm leading-relaxed">
					Certified true copy requests are paid online on this page.
				</p>
				<VerifyDocumentLink variant="secondary">Verify a document</VerifyDocumentLink>
			</div>

			<div className="grid items-start gap-4 md:grid-cols-2 lg:hidden">
				{pageGroups.map(group => (
					<SignedSessionCard
						key={group.appointmentId}
						group={group}
						highlight={highlight}
						onRequestCtc={setCtcTarget}
						onRequestVoid={setVoidTarget}
					/>
				))}
			</div>
			<div className="bg-card hidden overflow-x-auto rounded-2xl border lg:block">
				<table className="w-full min-w-[760px] text-left text-sm">
					<thead>
						<tr className="text-muted-foreground border-b text-xs font-medium">
							{["Documents", "Type", "ENP / Lawyer", "Date completed", "Details"].map(label => (
								<th key={label} className="px-4 py-3 font-medium whitespace-nowrap">
									{label}
								</th>
							))}
						</tr>
					</thead>
					<tbody>
						{pageGroups.map(group => (
							<SignedSessionTableRow
								key={group.appointmentId}
								group={group}
								highlight={highlight}
								onRequestCtc={setCtcTarget}
								onRequestVoid={setVoidTarget}
							/>
						))}
					</tbody>
				</table>
			</div>
			<DocumentReviewPagination
				page={currentPage}
				pageSize={pageSize}
				total={grouped.length}
				onPageChange={setPage}
				variant="flat"
			/>

			<RequestCtcModal
				open={Boolean(ctcTarget)}
				onOpenChange={open => !open && setCtcTarget(null)}
				documentTitle={ctcTarget?.documentTitle ?? ""}
				documentType={ctcTarget?.documentType}
				enpName={ctcTarget?.enpName ?? "your notary"}
				entryHint={ctcTarget?.registryEntryHint}
				requesterName={defaultRequesterName(profile)}
				defaultAddress={defaultRequesterAddress(profile)}
				kycVerified={kycVerified}
				isSubmitting={requestCtc.isPending}
				onSubmit={submitCtcRequest}
			/>

			<RequestVoidDialog
				open={Boolean(voidTarget)}
				onOpenChange={open => !open && setVoidTarget(null)}
				documentTitle={voidTarget?.documentTitle ?? ""}
				enpName={voidTarget?.enpName ?? "your notary"}
				isSubmitting={voidAttachmentUploading || requestVoid.isPending}
				onSubmit={(reason, file) => void submitVoidRequest(reason, file)}
			/>
		</div>
	)
}

function SignedSessionCard({
	initiallyOpen = false,
	group,
	highlight,
	onRequestCtc,
	onRequestVoid,
}: {
	group: GroupedSigned
	initiallyOpen?: boolean
	highlight: NotarizedHighlightTarget
	onRequestCtc: (doc: SignedDocument) => void
	onRequestVoid: (doc: SignedDocument) => void
}) {
	const sessionHighlighted =
		highlight.kind === "session" && highlight.appointmentId === group.appointmentId
	const highlightedDocumentFileId =
		highlight.kind === "document" && highlight.appointmentId === group.appointmentId
			? highlight.documentFileId
			: null
	const [open, setOpen] = React.useState(initiallyOpen)
	const typeLabel = NOTARIZATION_TYPE_LABELS[group.notarizationType] ?? group.notarizationType

	React.useEffect(() => {
		if (sessionHighlighted || highlightedDocumentFileId) setOpen(true)
	}, [sessionHighlighted, highlightedDocumentFileId])

	const card = (
		<Collapsible open={open} onOpenChange={setOpen}>
			<Card className="overflow-hidden shadow-sm">
				<CollapsibleTrigger className="hover:bg-muted/30 flex w-full items-center gap-3 px-4 py-3.5 text-left transition-colors sm:px-5">
					<div className="bg-primary/10 text-primary flex size-9 shrink-0 items-center justify-center rounded-lg">
						<HugeiconsIcon icon={File01Icon} className="size-4" strokeWidth={2} aria-hidden />
					</div>
					<div className="min-w-0 flex-1 space-y-1">
						<div className="flex flex-wrap items-center gap-2">
							<p className="text-sm font-semibold tracking-tight">{typeLabel}</p>
							{group.appointmentKind === "quicksign" ? (
								<Badge variant="outline" className="h-5 px-1.5 text-[0.625rem] font-medium">
									QuickSign
								</Badge>
							) : null}
							<Badge variant="secondary" className="h-5 px-1.5 text-[0.625rem] font-medium">
								{group.documents.length} {group.documents.length === 1 ? "document" : "documents"}
							</Badge>
						</div>
						<p className="text-muted-foreground text-xs leading-relaxed">
							<span className="text-foreground/80 font-medium">{group.enpName}</span>
							<span className="mx-1.5 opacity-40">·</span>
							{formatCompletedAt(group.completedAt)}
						</p>
					</div>
					<HugeiconsIcon
						icon={ArrowDown01Icon}
						className={cn(
							"text-muted-foreground size-4 shrink-0 transition-transform duration-200",
							open && "rotate-180"
						)}
						strokeWidth={2}
						aria-hidden
					/>
				</CollapsibleTrigger>

				<CollapsibleContent>
					<CardContent className="divide-y border-t px-0 py-0">
						{group.documents.map(doc => {
							const fileHighlighted = highlightedDocumentFileId === doc.documentFileId
							return (
								<NotarizedHighlight
									key={doc.id}
									active={fileHighlighted}
									announcement={
										fileHighlighted
											? notarizedHighlightAnnouncement({
													kind: "document",
													documentTitle: doc.documentTitle,
												})
											: ""
									}
								>
									<div className="relative space-y-4 p-4 sm:p-5">
										<div className="flex flex-col gap-4">
											<div className="min-w-0 flex-1 space-y-2 pr-14">
												<div className="min-w-0 space-y-0.5">
													<p className="text-sm leading-snug font-medium break-words">
														{doc.documentTitle}
													</p>
													{doc.documentType ? (
														<p className="text-muted-foreground text-xs">{doc.documentType}</p>
													) : null}
													{doc.registryEntryHint ? (
														<p className="text-muted-foreground font-mono text-[0.6875rem]">
															{doc.registryEntryHint}
														</p>
													) : null}
												</div>
											</div>
											<div className="space-y-3 border-t pt-4">
												{(doc.ctcRequest || doc.voidRequest) && (
													<div className="flex flex-wrap gap-1.5">
														{doc.ctcRequest ? <CtcStatusBadge ctc={doc.ctcRequest} /> : null}
														{doc.voidRequest ? (
															<VoidRequestStatusBadge voidRequest={doc.voidRequest} />
														) : null}
													</div>
												)}

												<SignedDocumentActions
													appointmentId={doc.appointmentId}
													documentFileId={doc.documentFileId}
													documentTitle={doc.documentTitle}
													documentPassword={doc.documentPassword}
													qsignVerificationCode={doc.qsignVerificationCode ?? null}
													ctcRequest={doc.ctcRequest}
													voidRequest={doc.voidRequest}
													canRequestVoid={Boolean(doc.registryActId)}
													onRequestCertifiedTrueCopy={() => onRequestCtc(doc)}
													onRequestVoid={() => onRequestVoid(doc)}
												/>
											</div>
										</div>
									</div>
								</NotarizedHighlight>
							)
						})}
					</CardContent>
				</CollapsibleContent>
			</Card>
		</Collapsible>
	)

	if (!sessionHighlighted) return card
	return (
		<NotarizedHighlight active announcement={notarizedHighlightAnnouncement({ kind: "session" })}>
			{card}
		</NotarizedHighlight>
	)
}

function SignedSessionTableRow(props: React.ComponentProps<typeof SignedSessionCard>) {
	const { group, highlight } = props
	const highlighted =
		(highlight.kind === "session" || highlight.kind === "document") &&
		highlight.appointmentId === group.appointmentId
	const [open, setOpen] = React.useState(false)
	const detailsId = React.useId()
	React.useEffect(() => {
		if (highlighted) setOpen(true)
	}, [highlighted])
	return (
		<>
			<tr className="border-b last:border-b-0">
				<td className="px-4 py-3">
					<div className="flex items-center gap-3">
						<span className="bg-primary/10 text-primary flex size-9 shrink-0 items-center justify-center rounded-lg">
							<HugeiconsIcon icon={File01Icon} className="size-4" />
						</span>
						<div className="min-w-0">
							<p
								className="max-w-xs truncate font-semibold"
								title={group.documents[0]?.documentTitle}
							>
								{group.documents[0]?.documentTitle}
								{group.documents.length > 1 ? ` + ${group.documents.length - 1} more` : ""}
							</p>
							<p className="text-muted-foreground text-xs">
								{group.documents.length} {group.documents.length === 1 ? "document" : "documents"}
							</p>
						</div>
					</div>
				</td>
				<td className="px-4 py-3">
					{NOTARIZATION_TYPE_LABELS[group.notarizationType] ?? group.notarizationType}
					{group.appointmentKind === "quicksign" && (
						<Badge variant="outline" className="ml-2">
							QuickSign
						</Badge>
					)}
				</td>
				<td className="px-4 py-3">{group.enpName}</td>
				<td className="px-4 py-3 whitespace-nowrap">{formatCompletedAt(group.completedAt)}</td>
				<td className="px-4 py-3 text-right">
					<Button
						type="button"
						variant="ghost"
						size="sm"
						aria-expanded={open}
						aria-controls={detailsId}
						onClick={() => setOpen(value => !value)}
					>
						{open ? "Hide documents" : "Show documents"}
						<HugeiconsIcon
							icon={ArrowDown01Icon}
							className={cn("size-4 transition-transform", open && "rotate-180")}
						/>
					</Button>
				</td>
			</tr>
			{open && (
				<tr>
					<td colSpan={5} className="bg-muted/20 p-4">
						<div id={detailsId}>
							<SignedSessionCard {...props} initiallyOpen />
						</div>
					</td>
				</tr>
			)}
		</>
	)
}
