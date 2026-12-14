"use client"

import * as React from "react"
import { useSearchParams } from "next/navigation"
import { ArrowDown01Icon, File01Icon, PencilEdit02Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import type { NotarialRecordRequestSummary, SignedDocument, UserProfile } from "@repo/contracts"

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
import { RevisedBadge } from "@/features/notarized-revisions/components/revised-badge"
import { useMyNotarialRecordRequestsQuery } from "@/features/notarial-record-requests/api/notarial-record-requests.hooks"
import {
	hasOpenNotarialRequest,
	NotarialRequestStatusBadges,
} from "@/features/notarial-record-requests/components/notarial-request-status-badges"
import { RequestInspectionDialog } from "@/features/notarial-record-requests/components/request-inspection-dialog"
import { RequestReproductionDialog } from "@/features/notarial-record-requests/components/request-reproduction-dialog"

import {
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
import {
	NOTARIZED_INVITEE_EMPTY_COPY,
	NOTARIZED_LIST_TABS,
	NOTARIZED_OWNER_EMPTY_COPY,
	defaultNotarizedListTab,
	partitionSignedDocuments,
	type NotarizedListTab,
} from "../lib/notarized-tabs"
import { NotarizedHighlight } from "./notarized-highlight"
import { RequestCtcDialog } from "./request-ctc-dialog"
import { RequestVoidDialog } from "./request-void-dialog"
import {
	CtcReviewStatusBadge,
	CtcStatusBadge,
	SignedDocumentActions,
	VoidRequestStatusBadge,
} from "./signed-document-actions"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
const signedApi = orpc as any

const NOTARIZED_TAB_ICONS: Record<NotarizedListTab, typeof File01Icon> = {
	owner: File01Icon,
	invited_signer: PencilEdit02Icon,
}

const notarizedTabSelectedClass =
	"bg-[#0047ff] text-white hover:bg-[#003bd6] hover:text-white dark:bg-[#2563eb] dark:hover:bg-[#1d4ed8] border border-transparent shadow-sm"

function InvitedToSignBadge() {
	return (
		<Badge variant="outline" className="h-5 px-1.5 text-[0.625rem] font-medium">
			Invited to sign
		</Badge>
	)
}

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
	const requestVoid = useRequestVoidDocumentMutation()
	const [page, setPage] = React.useState(1)
	const [ctcTarget, setCtcTarget] = React.useState<SignedDocument | null>(null)
	const [voidTarget, setVoidTarget] = React.useState<SignedDocument | null>(null)
	// RON-144: Inspection / Reproduction requests by registry act, for status and gating.
	const notarialQ = useMyNotarialRecordRequestsQuery(Boolean(isPrincipal && !profileQ.isPending))
	const [inspectionTarget, setInspectionTarget] = React.useState<SignedDocument | null>(null)
	const [reproductionTarget, setReproductionTarget] = React.useState<SignedDocument | null>(null)
	const notarialByAct = React.useMemo(() => {
		const map = new Map<string, NotarialRecordRequestSummary[]>()
		for (const request of notarialQ.data ?? []) {
			const list = map.get(request.registryActId) ?? []
			list.push(request)
			map.set(request.registryActId, list)
		}
		return map
	}, [notarialQ.data])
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
	const { owner: ownerDocuments, invitedSigner: invitedSignerDocuments } = React.useMemo(
		() => partitionSignedDocuments(signedDocuments),
		[signedDocuments]
	)
	const highlight = React.useMemo(
		() => resolveNotarizedHighlight(parseNotarizedHighlightSearch(searchParams), signedDocuments),
		[searchParams, signedDocuments]
	)
	const highlightedRelation = React.useMemo(() => {
		if (highlight.kind !== "session" && highlight.kind !== "document") return null
		const match = signedDocuments.find(doc => {
			if (doc.appointmentId !== highlight.appointmentId) return false
			if (highlight.kind === "document") return doc.documentFileId === highlight.documentFileId
			return true
		})
		return match?.viewerRelation ?? null
	}, [highlight, signedDocuments])
	const suggestedTab = defaultNotarizedListTab({
		ownerCount: ownerDocuments.length,
		invitedSignerCount: invitedSignerDocuments.length,
		highlightedRelation,
	})
	const [userTab, setUserTab] = React.useState<NotarizedListTab | null>(null)
	const activeTab = userTab ?? suggestedTab
	const visibleDocuments =
		activeTab === "invited_signer" ? invitedSignerDocuments : ownerDocuments
	const grouped = React.useMemo(() => groupByAppointment(visibleDocuments), [visibleDocuments])
	React.useEffect(() => {
		setPage(1)
	}, [activeTab])

	const pageSize = 8
	const currentPage = Math.min(page, Math.max(1, Math.ceil(grouped.length / pageSize)))
	const pageGroups = grouped.slice((currentPage - 1) * pageSize, currentPage * pageSize)
	React.useEffect(() => {
		if (highlight.kind !== "session" && highlight.kind !== "document") return
		const index = grouped.findIndex(group => group.appointmentId === highlight.appointmentId)
		if (index >= 0) setPage(Math.floor(index / pageSize) + 1)
	}, [highlight, grouped])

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

	const tabCounts: Record<NotarizedListTab, number> = {
		owner: ownerDocuments.length,
		invited_signer: invitedSignerDocuments.length,
	}

	return (
		<div className="space-y-4">
			<div
				role="tablist"
				aria-label="Notarized documents"
				className="grid w-full min-w-0 grid-cols-2 gap-1.5 sm:w-auto sm:inline-grid"
			>
				{NOTARIZED_LIST_TABS.map(tab => {
					const selected = activeTab === tab.key
					const count = tabCounts[tab.key]
					return (
						<button
							key={tab.key}
							type="button"
							role="tab"
							aria-selected={selected}
							onClick={() => setUserTab(tab.key)}
							className={cn(
								"inline-flex h-11 min-w-0 items-center justify-center gap-1.5 rounded-lg px-3 text-xs font-medium transition-colors",
								selected
									? notarizedTabSelectedClass
									: cn(
											"border-border bg-card text-foreground border",
											"hover:bg-[color-mix(in_srgb,var(--brand-navy,#0b2a68)_6%,transparent)] dark:hover:bg-[color-mix(in_srgb,var(--brand-royal-soft,#6b93ff)_12%,transparent)]"
										)
							)}
						>
							<HugeiconsIcon
								icon={NOTARIZED_TAB_ICONS[tab.key]}
								className="size-3.5 shrink-0"
								aria-hidden
							/>
							{tab.label}
							<span
								className={cn(
									"tabular-nums rounded-full px-1.5 py-px text-[10px] font-semibold",
									selected ? "bg-white/20 text-white" : "bg-muted text-muted-foreground"
								)}
							>
								{count}
							</span>
						</button>
					)
				})}
			</div>
			{activeTab === "owner" ? (
				<div className="bg-muted/30 flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3">
					<p className="text-muted-foreground max-w-2xl text-sm leading-relaxed">
						Certified true copy requests are paid online on this page.
					</p>
					<VerifyDocumentLink variant="secondary">Verify a document</VerifyDocumentLink>
				</div>
			) : (
				<div className="flex justify-end">
					<VerifyDocumentLink variant="secondary">Verify a document</VerifyDocumentLink>
				</div>
			)}
			{grouped.length === 0 ? (
				<Card>
					<CardContent className="text-muted-foreground py-10 text-sm">
						{activeTab === "invited_signer"
							? NOTARIZED_INVITEE_EMPTY_COPY
							: NOTARIZED_OWNER_EMPTY_COPY}
					</CardContent>
				</Card>
			) : (
				<>

			<div className="grid items-start gap-4 md:grid-cols-2 lg:hidden">
				{pageGroups.map(group => (
					<SignedSessionCard
						key={group.appointmentId}
						group={group}
						highlight={highlight}
						onRequestCtc={setCtcTarget}
						onRequestVoid={setVoidTarget}
						onRequestInspection={setInspectionTarget}
						onRequestReproduction={setReproductionTarget}
						notarialByAct={notarialByAct}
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
								onRequestInspection={setInspectionTarget}
								onRequestReproduction={setReproductionTarget}
								notarialByAct={notarialByAct}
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
				</>
			)}

			<RequestCtcDialog
				document={ctcTarget}
				onOpenChange={open => !open && setCtcTarget(null)}
				kycVerified={kycVerified}
			/>

			<RequestInspectionDialog
				document={inspectionTarget}
				onOpenChange={open => !open && setInspectionTarget(null)}
				kycVerified={kycVerified}
				onRequestCertifiedTrueCopy={setCtcTarget}
			/>

			<RequestReproductionDialog
				document={reproductionTarget}
				onOpenChange={open => !open && setReproductionTarget(null)}
				kycVerified={kycVerified}
				onRequestCertifiedTrueCopy={setCtcTarget}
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
	onRequestInspection,
	onRequestReproduction,
	notarialByAct,
}: {
	group: GroupedSigned
	initiallyOpen?: boolean
	highlight: NotarizedHighlightTarget
	onRequestCtc: (doc: SignedDocument) => void
	onRequestVoid: (doc: SignedDocument) => void
	onRequestInspection?: (doc: SignedDocument) => void
	onRequestReproduction?: (doc: SignedDocument) => void
	notarialByAct?: ReadonlyMap<string, NotarialRecordRequestSummary[]>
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
							{group.documents[0]?.viewerRelation === "invited_signer" ? (
								<InvitedToSignBadge />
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
													{doc.qsignRevisionNumber ? (
														<RevisedBadge code={doc.qsignVerificationCode} />
													) : null}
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
												{(doc.ctcRequest ||
													doc.ctcReview ||
													doc.voidRequest ||
													Boolean(doc.registryActId && notarialByAct?.get(doc.registryActId)?.length)) && (
													<div className="flex flex-wrap gap-1.5">
														{doc.ctcReview ? (
															<CtcReviewStatusBadge review={doc.ctcReview} />
														) : doc.ctcRequest ? (
															<CtcStatusBadge ctc={doc.ctcRequest} />
														) : null}
														{doc.voidRequest ? (
															<VoidRequestStatusBadge voidRequest={doc.voidRequest} />
														) : null}
														<NotarialRequestStatusBadges
															requests={
																doc.registryActId ? notarialByAct?.get(doc.registryActId) : undefined
															}
														/>
													</div>
												)}

												<SignedDocumentActions
													appointmentId={doc.appointmentId}
													documentFileId={doc.documentFileId}
													documentTitle={doc.documentTitle}
													documentPassword={doc.documentPassword}
													viewerRelation={doc.viewerRelation}
													qsignVerificationCode={doc.qsignVerificationCode ?? null}
													ctcRequest={doc.ctcRequest}
													ctcReview={doc.ctcReview ?? null}
													canRequestCtc={Boolean(doc.registryActId)}
													voidRequest={doc.voidRequest}
													canRequestVoid={
														doc.viewerRelation === "owner" && Boolean(doc.registryActId)
													}
													onRequestCertifiedTrueCopy={() => onRequestCtc(doc)}
													onRequestVoid={() => onRequestVoid(doc)}
													canRequestInspection={
														doc.viewerRelation === "owner" &&
														Boolean(doc.registryActId) &&
														Boolean(onRequestInspection) &&
														!hasOpenNotarialRequest(
															doc.registryActId ? notarialByAct?.get(doc.registryActId) : undefined,
															"inspection"
														)
													}
													onRequestInspection={() => onRequestInspection?.(doc)}
													canRequestReproduction={
														doc.viewerRelation === "owner" &&
														Boolean(doc.registryActId) &&
														Boolean(onRequestReproduction) &&
														!hasOpenNotarialRequest(
															doc.registryActId ? notarialByAct?.get(doc.registryActId) : undefined,
															"reproduction"
														)
													}
													onRequestReproduction={() => onRequestReproduction?.(doc)}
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
							{group.documents[0]?.viewerRelation === "invited_signer" ? (
								<div className="mt-1">
									<InvitedToSignBadge />
								</div>
							) : null}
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
