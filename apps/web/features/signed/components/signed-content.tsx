"use client"

import * as React from "react"
import { useSearchParams } from "next/navigation"
import { ArrowDown01Icon, File01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import type { CtcComplianceForm, SignedDocument, UserProfile } from "@repo/contracts"

import { Badge } from "@/core/components/ui/badge"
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

			{grouped.map(group => (
				<SignedSessionCard
					key={group.appointmentId}
					group={group}
					highlight={highlight}
					onRequestCtc={doc => setCtcTarget(doc)}
					onRequestVoid={doc => setVoidTarget(doc)}
				/>
			))}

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
	group,
	highlight,
	onRequestCtc,
	onRequestVoid,
}: {
	group: GroupedSigned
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
	const [open, setOpen] = React.useState(true)
	const typeLabel = NOTARIZATION_TYPE_LABELS[group.notarizationType] ?? group.notarizationType

	React.useEffect(() => {
		if (sessionHighlighted || highlightedDocumentFileId) setOpen(true)
	}, [sessionHighlighted, highlightedDocumentFileId])

	const card = (
		<Collapsible open={open} onOpenChange={setOpen}>
			<Card className="overflow-hidden shadow-none">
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
									<div className="space-y-3 px-3.5 py-3.5 sm:px-4">
										<div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between lg:gap-6">
											<div className="min-w-0 flex-1 space-y-2">
												{(doc.ctcRequest || doc.voidRequest) && (
													<div className="flex flex-wrap gap-1.5">
														{doc.ctcRequest ? <CtcStatusBadge ctc={doc.ctcRequest} /> : null}
														{doc.voidRequest ? (
															<VoidRequestStatusBadge voidRequest={doc.voidRequest} />
														) : null}
													</div>
												)}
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
											<div className="shrink-0 lg:pt-0.5">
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
