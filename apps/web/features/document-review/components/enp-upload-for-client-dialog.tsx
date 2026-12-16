"use client"

import * as React from "react"
import type { Route } from "next"
import { useRouter } from "next/navigation"
import { File01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { toast } from "sonner"

import {
	DOCUMENT_UPLOAD_LIMIT_BASE_MB,
	quotedSessionSignerCountForDocumentSigning,
	quotedSessionSignerRolesFromDocumentSigning,
	sessionUsesVideoMeeting,
	type DocumentReviewRequest,
	type DocumentSigningDetails,
	type EnpClient,
	type SessionSignerRole,
} from "@repo/contracts"

import { Button } from "@/core/components/ui/button"
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/core/components/ui/dialog"
import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/core/components/ui/select"
import { Textarea } from "@/core/components/ui/textarea"
import { isGuidedUploadEnabled } from "@/core/lib/guided-upload-flag"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { cn } from "@/core/lib/utils"
import { useAppointmentQuery } from "@/features/appointments/api/appointments.hooks"
import { fetchFileBlob } from "@/features/appointments/components/meeting/document-preview-with-kyc-dialog"
import { uploadDocumentReviewFileForClient } from "@/features/appointments/lib/upload-appointment-file"
import { useAuthProfileMeQuery } from "@/features/dashboard/api/dashboard.hooks"
import { CreatePageGuide } from "@/features/document-review/components/create-page-guide"
import {
	consumePendingRenotarizationHandoff,
	setPendingRenotarizationFeeRemarksByFile,
	type RenotarizationHandoffPayload,
} from "@/features/registry/lib/renotarization-handoff"

import {
	useCreateEnpDocumentReviewWithQuoteMutation,
	useEnpClientsQuery,
} from "../api/document-review.hooks"
import { appointmentPathAfterQuoteSent } from "../lib/appointment-path-after-quote-sent"
import {
	HYBRID_CLIENT_APPEARANCE_OPTIONS,
	SESSION_MODE_OPTIONS,
	type WizardClientAppearanceMode,
	type WizardSessionMode,
} from "../lib/constants"
import { deriveGuidedSteps } from "../lib/guided-upload-steps"
import { reuploadRenotarizationSiblingFiles } from "../lib/seed-renotarization-upload"
import { splitUploaderDisplayName, type UploaderIdentity } from "../lib/upload-document-draft"
import { useUploadGuide } from "../lib/use-upload-guide"
import { DocumentsUploadStep, type UploadedDocument } from "./documents-upload-step"
import { EnpUploadClientInvitePanel } from "./enp-upload-client-invite-panel"
import {
	OnBehalfUploadDocumentDetailsStep,
	type OnBehalfUploadDocumentDetailsStepHandle,
	type OnBehalfUploadDocumentPayload,
} from "./on-behalf-upload-document-details-step"
import { SendReviewQuoteDialog, type DraftQuotePayload } from "./send-review-quote-dialog"
import { SharedSessionAdmissionNotice } from "./shared-session-admission-notice"
import { TransactionDocumentPreview } from "./transaction-document-preview"
import { UploadGuideBar, UploadGuideOverlay } from "./upload-guide-ui"

const DEFAULT_SESSION_SIGNER_ROLES: SessionSignerRole[] = ["enp", "principal"]
const DEFAULT_SESSION_SIGNER_COUNT = 2

/** Derive quote/session seats from document parties (same helpers as backend create). */
export function sessionSeatsFromSigningDetails(signingDetails: DocumentSigningDetails | null): {
	expectedSessionSignerCount: number
	sessionSignerRoles: SessionSignerRole[]
} {
	if (!signingDetails) {
		return {
			expectedSessionSignerCount: DEFAULT_SESSION_SIGNER_COUNT,
			sessionSignerRoles: DEFAULT_SESSION_SIGNER_ROLES,
		}
	}
	return {
		expectedSessionSignerCount: quotedSessionSignerCountForDocumentSigning(signingDetails),
		sessionSignerRoles: quotedSessionSignerRolesFromDocumentSigning(signingDetails),
	}
}

export function buildDraftRequest(args: {
	enpUserId: string
	enpName: string
	client: EnpClient
	title: string
	note: string
	sessionMode: WizardSessionMode
	clientAppearanceMode?: WizardClientAppearanceMode | null
	documents: UploadedDocument[]
	documentPayloads: OnBehalfUploadDocumentPayload[]
}): DocumentReviewRequest {
	const now = new Date().toISOString()
	const payloadById = new Map(args.documentPayloads.map(doc => [doc.fileObjectId, doc]))
	const firstNotarizationType = args.documentPayloads[0]?.notarizationType ?? null
	const files = args.documents.map((doc, index) => {
		const payload = payloadById.get(doc.fileObjectId)
		const signingDetails = payload?.signingDetails ?? null
		const seats = sessionSeatsFromSigningDetails(signingDetails)
		return {
			documentKey: null,
			version: 1,
			versions: [],
			signingLocked: false,
			fileObjectId: doc.fileObjectId,
			displayName: doc.displayName,
			documentType: payload?.documentType ?? null,
			mimeType: doc.mimeType,
			sizeBytes: doc.sizeBytes,
			sortOrder: index,
			notarizationType: payload?.notarizationType ?? null,
			feePhp: null,
			feeRemarks: null,
			edstCount: 0,
			edstStamps: [],
			signingMode: signingDetails?.mode ?? "live",
			expectedSessionSignerCount: seats.expectedSessionSignerCount,
			sessionSignerRoles: seats.sessionSignerRoles,
			sessionSignerSlots: [],
			enpDocumentTypeId: null,
			clientDocumentType: payload?.documentType ?? null,
			purposeOfNotarization: payload?.purposeOfNotarization ?? null,
			clientSigningMode: signingDetails?.mode ?? null,
			clientSigningDetails: signingDetails,
			documentTypeConfirmedAt: null,
			signingStatusConfirmedAt: null,
			quicksignProjectId: null,
			ctcRequestLetter: null,
			createdAt: now,
		}
	})
	const requestSeats = files[0]
		? {
				expectedSessionSignerCount: files[0].expectedSessionSignerCount,
				sessionSignerRoles: files[0].sessionSignerRoles,
			}
		: {
				expectedSessionSignerCount: DEFAULT_SESSION_SIGNER_COUNT,
				sessionSignerRoles: DEFAULT_SESSION_SIGNER_ROLES,
			}
	return {
		id: "draft",
		clientId: args.client.id,
		clientName: args.client.name,
		enpId: args.enpUserId,
		enpName: args.enpName,
		title: args.title,
		note: args.note || null,
		companyRetainerName: null,
		requiresCtcDecision: false,
		ctcDecision: null,
		ctc: null,
		notarizationType: firstNotarizationType,
		sessionMode: args.sessionMode,
		signingMode: "live",
		appointmentPurpose: "notarization",
		legalSpecializations: [],
		clientDisclaimerAcceptedAt: null,
		lawyerAcknowledgmentAcceptedAt: null,
		clientAppearanceMode:
			args.sessionMode === "hybrid" ? (args.clientAppearanceMode ?? "in_person") : null,
		hybridParticipants: [],
		hybridSetupConfirmedAt: null,
		hybridSetupLockedAt: null,
		detailsReviewedAt: null,
		clientRecordingRequested: false,
		enpRecordingRequested: false,
		status: "pending",
		proposedSlots: [],
		clientTimeDecision: "no_client_time",
		reviewerProposedSlot: null,
		rejectionReason: null,
		declineReason: null,
		quoteSentAt: null,
		quoteExpiresAt: null,
		quoteVatApplied: false,
		quoteNotes: null,
		quoteSecretaryName: null,
		quoteSecretaryPhone: null,
		quoteProposedSlots: [],
		requiresQuoteAvailabilitySlots: false,
		quoteScheduledAt: null,
		quoteMeetingAddress: null,
		quoteDurationMinutes: null,
		quoteFeePhp: null,
		quoteFeeRemarks: null,
		quoteTotalPhp: null,
		approvedAppointmentId: null,
		childAppointmentIds: [],
		approvedPath: null,
		activeQuicksignProjectId: null,
		quicksignQueue: null,
		activeIenSigning: null,
		pendingEnbSignAppointmentId: null,
		notarizationComplete: false,
		participantsTimeline: [],
		expectedSessionSignerCount: requestSeats.expectedSessionSignerCount,
		sessionSignerRoles: requestSeats.sessionSignerRoles,
		sessionSignerSlots: [],
		uploadLimitMb: DOCUMENT_UPLOAD_LIMIT_BASE_MB,
		offersOpenUntil: null,
		offers: [],
		clientAcceptedEnpAt: null,
		alreadyApprovedByViewer: false,
		declinedByViewer: false,
		viewerDeclineReason: null,
		reclaimAvailableAt: null,
		viewerBusyWithExclusiveUpload: false,
		claimToken: null,
		signerAdmissionMode: "shared_room",
		initiatedBy: "enp",
		respondedAt: null,
		files,
		createdAt: now,
		updatedAt: now,
	} as DocumentReviewRequest
}

/** Opens the dialog from a caller's own trigger (the ENP mobile upload sheet). */
export type EnpUploadForClientDialogHandle = { open: () => void }

export function EnpUploadForClientDialog({
	pageLayout = false,
	showTrigger = true,
	openRef,
}: {
	pageLayout?: boolean
	/** Hide the "Upload for client" button when the caller provides its own trigger. */
	showTrigger?: boolean
	openRef?: React.Ref<EnpUploadForClientDialogHandle>
}) {
	const router = useRouter()
	const [previewIndex, setPreviewIndex] = React.useState(0)
	const pageTopRef = React.useRef<HTMLDivElement>(null)
	const [open, setOpen] = React.useState(pageLayout)
	React.useImperativeHandle(openRef, () => ({ open: () => setOpen(true) }), [])
	const [step, setStep] = React.useState<"details" | "documentDetails" | "quote">("details")
	const [selectedClient, setSelectedClient] = React.useState<EnpClient | null>(null)
	const [clientSearch, setClientSearch] = React.useState("")
	const [debouncedClientSearch, setDebouncedClientSearch] = React.useState("")
	const [title, setTitle] = React.useState("")
	const [note, setNote] = React.useState("")
	const [sessionMode, setSessionMode] = React.useState<WizardSessionMode>("remote")
	const [clientAppearanceMode, setClientAppearanceMode] =
		React.useState<WizardClientAppearanceMode>("in_person")
	const [uploadedDocs, setUploadedDocs] = React.useState<UploadedDocument[]>([])
	const [docsUploading, setDocsUploading] = React.useState(false)
	const [documentPayloads, setDocumentPayloads] = React.useState<OnBehalfUploadDocumentPayload[]>(
		[]
	)
	const [renotarizationHandoff, setRenotarizationHandoff] =
		React.useState<RenotarizationHandoffPayload | null>(null)
	const renotarizationSeedStartedRef = React.useRef(false)
	const documentDetailsRef = React.useRef<OnBehalfUploadDocumentDetailsStepHandle>(null)
	const requestScrollRef = React.useRef<HTMLDivElement>(null)
	const requestRootRef = React.useRef<HTMLDivElement>(null)

	React.useEffect(() => {
		const timer = window.setTimeout(() => setDebouncedClientSearch(clientSearch.trim()), 200)
		return () => window.clearTimeout(timer)
	}, [clientSearch])

	React.useEffect(() => {
		if (!pageLayout || !open) return
		const handoff = consumePendingRenotarizationHandoff()
		if (!handoff) return
		setRenotarizationHandoff(handoff)
		renotarizationSeedStartedRef.current = false
	}, [pageLayout, open])

	const profileQ = useAuthProfileMeQuery()
	const clientsQ = useEnpClientsQuery(
		debouncedClientSearch,
		open && (!selectedClient || Boolean(renotarizationHandoff))
	)
	const appointmentQ = useAppointmentQuery(renotarizationHandoff?.appointmentId ?? undefined)
	const createMutation = useCreateEnpDocumentReviewWithQuoteMutation()

	const clients = clientsQ.data ?? []
	const enpUserId = profileQ.data?.id ?? ""
	const isFirmEnp = profileQ.data?.activeContext === "firm"
	const canContinueToDetails =
		Boolean(enpUserId) && Boolean(selectedClient) && uploadedDocs.length > 0 && !docsUploading

	React.useEffect(() => {
		if (!renotarizationHandoff || selectedClient) return
		const appointment = appointmentQ.data
		if (!appointment?.clientId) return
		const matched = clients.find(client => client.id === appointment.clientId)
		if (matched) {
			setSelectedClient(matched)
			return
		}
		setSelectedClient({
			id: appointment.clientId,
			name: appointment.clientName || "Client",
			email: "",
		})
	}, [renotarizationHandoff, selectedClient, appointmentQ.data, clients])

	React.useEffect(() => {
		if (!renotarizationHandoff || !selectedClient || renotarizationSeedStartedRef.current) return
		renotarizationSeedStartedRef.current = true
		const handoff = renotarizationHandoff
		const client = selectedClient
		let cancelled = false

		async function seed() {
			setDocsUploading(true)
			try {
				const { docs, remarksByFileObjectId, failedCount } =
					await reuploadRenotarizationSiblingFiles({
						siblings: handoff.siblings,
						fetchBlob: fetchFileBlob,
						uploadFile: file =>
							uploadDocumentReviewFileForClient({
								file,
								clientUserId: client.id,
								clientEmail: client.email,
							}),
					})
				if (cancelled) return
				if (docs.length === 0) {
					toast.error(
						"Could not restore cancelled documents for renotarization. Attach files manually."
					)
					return
				}
				setPendingRenotarizationFeeRemarksByFile(remarksByFileObjectId)
				setUploadedDocs(docs)
				if (failedCount > 0) {
					toast.warning(
						`Restored ${docs.length} of ${handoff.siblings.length} documents. Attach any missing files manually.`
					)
				} else {
					toast.success(
						docs.length === 1
							? "Restored cancelled document for renotarization."
							: `Restored ${docs.length} cancelled documents for renotarization.`
					)
				}
				setStep("documentDetails")
			} catch (error) {
				if (cancelled) return
				renotarizationSeedStartedRef.current = false
				toast.error(
					error instanceof Error
						? error.message
						: "Could not restore cancelled documents for renotarization."
				)
			} finally {
				if (!cancelled) setDocsUploading(false)
			}
		}

		void seed()
		return () => {
			cancelled = true
		}
	}, [renotarizationHandoff, selectedClient])

	const clientUploader = React.useMemo<UploaderIdentity | null>(() => {
		if (!selectedClient) return null
		const fromProfile = Boolean(selectedClient.firstName || selectedClient.lastName)
		const split = splitUploaderDisplayName(selectedClient.name)
		return {
			name: selectedClient.name,
			email: selectedClient.email,
			firstName: fromProfile ? (selectedClient.firstName ?? "") : split.firstName,
			middleName: selectedClient.middleName ?? "",
			lastName: fromProfile ? (selectedClient.lastName ?? "") : split.lastName,
			suffix: selectedClient.suffix ?? "",
		}
	}, [selectedClient])

	// Guided upload layer only — same form fields and validation as before.
	const guideEnabled = !pageLayout && isGuidedUploadEnabled()
	const requestGuideEnabled = guideEnabled && open && step === "details"
	const requestGuideSteps = requestGuideEnabled
		? deriveGuidedSteps({
				needsPhone: false,
				needsNotary: false,
				notaryPicked: false,
				needsClient: true,
				clientPicked: Boolean(selectedClient),
				fileCount: uploadedDocs.length,
				uploading: docsUploading,
				needsOfflineSlot: false,
				offlineSlotPicked: false,
				docs: [],
				lockedMode: sessionMode,
				uploaderEmail: selectedClient?.email,
				autofillAllDocuments: false,
				scheduledAt: "",
				includeLimit: false,
				includeAppointment: false,
				includeSessionMode: true,
			})
		: []
	const requestGuide = useUploadGuide({
		enabled: requestGuideEnabled,
		wizard: "request",
		steps: requestGuideSteps,
		scrollRef: requestScrollRef,
		rootRef: requestRootRef,
		documentPage: 0,
		showDocumentPage: () => {},
	})

	const resolvedTitle =
		title.trim() ||
		(uploadedDocs.length === 1
			? (uploadedDocs[0]?.displayName ?? "Document")
			: `Document upload (${uploadedDocs.length} files)`)

	const draftRequest = React.useMemo(
		() =>
			step === "quote" && selectedClient && enpUserId
				? buildDraftRequest({
						enpUserId,
						enpName: profileQ.data?.name ?? "",
						client: selectedClient,
						title: resolvedTitle,
						note: note.trim(),
						sessionMode,
						clientAppearanceMode: sessionMode === "hybrid" ? clientAppearanceMode : null,
						documents: uploadedDocs,
						documentPayloads,
					})
				: null,
		// Rebuild only when entering the quote step so the quote form keeps its edits.
		// eslint-disable-next-line react-hooks/exhaustive-deps
		[step]
	)

	function resetForm() {
		setStep("details")
		setSelectedClient(null)
		setClientSearch("")
		setDebouncedClientSearch("")
		setTitle("")
		setNote("")
		setSessionMode("remote")
		setClientAppearanceMode("in_person")
		setUploadedDocs([])
		setDocsUploading(false)
		setDocumentPayloads([])
		setRenotarizationHandoff(null)
		renotarizationSeedStartedRef.current = false
		createMutation.reset()
	}

	function changeSessionMode(next: WizardSessionMode) {
		setSessionMode(next)
		if (next !== "hybrid") setClientAppearanceMode("in_person")
	}

	function close() {
		if (pageLayout) {
			router.push("/appointments?tab=reviews")
			return
		}
		setOpen(false)
		resetForm()
	}

	function continueToDocumentDetails() {
		if (!canContinueToDetails) {
			if (pageLayout) {
				toast.error(
					!selectedClient
						? "Select a client to continue."
						: "Attach at least one document to continue."
				)
				const target = pageTopRef.current?.querySelector<HTMLElement>(
					!selectedClient ? "#enp-upload-client-search" : "[data-upload-required]"
				)
				target?.scrollIntoView({
					block: "center",
					behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
						? "auto"
						: "smooth",
				})
				const control = target?.matches("input, button")
					? target
					: target?.querySelector<HTMLElement>("button, input")
				control?.focus({ preventScroll: true })
			}
			return
		}
		requestGuide.noteNextPressed()
		setStep("documentDetails")
	}

	function continueToQuote() {
		const handle = documentDetailsRef.current
		if (!handle?.validate()) {
			const first = handle?.collectErrors()[0]
			if (first) toast.error(first)
			return
		}
		setDocumentPayloads(handle.buildDocuments())
		setStep("quote")
	}

	async function submitWithQuote(quote: DraftQuotePayload) {
		if (!selectedClient) return
		const documents =
			documentPayloads.length > 0
				? documentPayloads
				: uploadedDocs.map(doc => ({
						fileObjectId: doc.fileObjectId,
						displayName: doc.displayName,
					}))
		try {
			const created = await createMutation.mutateAsync({
				...quote,
				clientUserId: selectedClient.id,
				clientEmail: selectedClient.email,
				title: resolvedTitle,
				...(note.trim() ? { note: note.trim() } : {}),
				sessionMode,
				...(sessionMode === "hybrid" ? { clientAppearanceMode } : {}),
				documents,
			})
			toast.success(`Sent to ${selectedClient.name}. They can pay the quote right away.`)
			return { quoteAppointmentId: created.quoteAppointmentId }
		} catch (error) {
			throw new Error(getOrpcMutationErrorMessage(error, "Could not send the document"))
		}
	}

	const clientFields = (
		<>
			<div
				className={cn(
					"space-y-2",
					pageLayout &&
						!selectedClient &&
						"lg:flex lg:min-h-0 lg:flex-1 lg:flex-col lg:gap-2 lg:space-y-0 [&>input]:shrink-0 [&>label]:shrink-0"
				)}
				data-guide-field="client"
			>
				<Label htmlFor="enp-upload-client-search">Client</Label>
				{selectedClient ? (
					<div className="border-border/70 bg-muted/30 flex items-center justify-between gap-3 rounded-xl border px-3 py-2.5">
						<div className="min-w-0">
							<p className="truncate text-sm font-medium">{selectedClient.name}</p>
							<p className="text-muted-foreground truncate text-xs">{selectedClient.email}</p>
						</div>
						<Button
							type="button"
							variant="ghost"
							size="sm"
							onClick={() => {
								setSelectedClient(null)
								setUploadedDocs([])
								setDocumentPayloads([])
							}}
						>
							Change
						</Button>
					</div>
				) : (
					<>
						<Input
							id="enp-upload-client-search"
							value={clientSearch}
							onChange={event => setClientSearch(event.target.value)}
							placeholder="Search clients by name or email"
							autoComplete="off"
						/>
						<div
							className={cn(
								"border-border/70 max-h-48 overflow-y-auto overscroll-contain rounded-xl border [scrollbar-gutter:stable]",
								pageLayout && "lg:max-h-none lg:min-h-0 lg:flex-1"
							)}
						>
							{clientsQ.isPending ? (
								<p className="text-muted-foreground px-3 py-4 text-sm">Loading clients…</p>
							) : clients.length === 0 ? (
								<p className="text-muted-foreground px-3 py-4 text-sm">
									{debouncedClientSearch
										? "No clients match that search."
										: "Type a client name or email to search registered clients."}
								</p>
							) : (
								<ul className="space-y-2 p-2" role="listbox" aria-label="Choose a client">
									{clients.map(client => (
										<li key={client.id}>
											<button
												type="button"
												role="option"
												aria-selected={false}
												className="group border-border hover:border-primary/50 hover:bg-primary/5 focus-visible:border-primary focus-visible:ring-primary/30 bg-card flex w-full cursor-pointer items-center gap-3 rounded-xl border px-3 py-3 text-left transition-colors outline-none focus-visible:ring-2"
												onClick={() => {
													setSelectedClient(client)
													setUploadedDocs([])
													setDocumentPayloads([])
												}}
											>
												<div className="min-w-0 flex-1">
													<p className="truncate text-sm font-medium">{client.name}</p>
													<p className="text-muted-foreground truncate text-xs">{client.email}</p>
												</div>
											</button>
										</li>
									))}
								</ul>
							)}
						</div>
						<EnpUploadClientInvitePanel isFirmEnp={isFirmEnp} enabled={open} />
					</>
				)}
			</div>
		</>
	)
	const requestFields = (
		<>
			<div className="space-y-2" data-guide-field="session-mode">
				<Label htmlFor="enp-upload-session-mode">Session mode</Label>
				<Select
					value={sessionMode}
					onValueChange={value => changeSessionMode((value ?? "remote") as WizardSessionMode)}
				>
					<SelectTrigger id="enp-upload-session-mode" className="w-full">
						<SelectValue />
					</SelectTrigger>
					<SelectContent>
						{SESSION_MODE_OPTIONS.map(option => (
							<SelectItem key={option.value} value={option.value}>
								{option.label}
							</SelectItem>
						))}
					</SelectContent>
				</Select>
				{sessionMode === "hybrid" ? (
					<div className="space-y-1.5 pt-1">
						<Label htmlFor="enp-upload-client-appearance">Client appearance</Label>
						<Select
							value={clientAppearanceMode}
							onValueChange={value =>
								setClientAppearanceMode((value ?? "in_person") as WizardClientAppearanceMode)
							}
						>
							<SelectTrigger id="enp-upload-client-appearance" className="w-full">
								<SelectValue />
							</SelectTrigger>
							<SelectContent>
								{HYBRID_CLIENT_APPEARANCE_OPTIONS.map(option => (
									<SelectItem key={option.value} value={option.value}>
										{option.label}
									</SelectItem>
								))}
							</SelectContent>
						</Select>
						<p className="text-muted-foreground text-xs leading-relaxed">
							{
								HYBRID_CLIENT_APPEARANCE_OPTIONS.find(
									option => option.value === clientAppearanceMode
								)?.description
							}
						</p>
					</div>
				) : null}
				{sessionUsesVideoMeeting(sessionMode) ? <SharedSessionAdmissionNotice /> : null}
			</div>

			<div className="space-y-2">
				<Label htmlFor="enp-upload-title">Title (optional)</Label>
				<Input
					id="enp-upload-title"
					value={title}
					onChange={event => setTitle(event.target.value)}
					placeholder="Defaults from file name"
					maxLength={255}
				/>
			</div>

			<div className="space-y-2">
				<Label htmlFor="enp-upload-note">Note (optional)</Label>
				<Textarea
					id="enp-upload-note"
					value={note}
					onChange={event => setNote(event.target.value)}
					placeholder="Context for the client"
					rows={3}
					maxLength={2000}
				/>
			</div>
		</>
	)
	const uploadFields = (
		<>
			{selectedClient && enpUserId ? (
				<DocumentsUploadStep
					notaryId={enpUserId}
					uploaded={uploadedDocs}
					onChange={setUploadedDocs}
					onUploadingChange={setDocsUploading}
					uploadFile={file =>
						uploadDocumentReviewFileForClient({
							file,
							clientUserId: selectedClient.id,
							clientEmail: selectedClient.email,
						})
					}
				/>
			) : (
				<p className="text-muted-foreground text-xs">Select a client before attaching documents.</p>
			)}
		</>
	)
	const quoteDialog = (
		<SendReviewQuoteDialog
			request={draftRequest}
			open={open && step === "quote"}
			onOpenChange={next => {
				if (next || createMutation.isPending) return
				if (pageLayout) setStep("documentDetails")
				else close()
			}}
			onSent={sent => {
				const appointmentPath = appointmentPathAfterQuoteSent(sent.quoteAppointmentId)
				if (appointmentPath) {
					router.push(appointmentPath as Route)
					return
				}
				if (pageLayout) resetForm()
			}}
			draft={{
				pending: createMutation.isPending,
				error: createMutation.error,
				submit: submitWithQuote,
				title: "Set quote and send",
				description: selectedClient
					? `${selectedClient.name} receives the document with this quote and can pay right away.`
					: "",
				submitLabel: "Send document & quote",
				onBack: pageLayout ? undefined : () => setStep("documentDetails"),
			}}
		/>
	)
	React.useEffect(() => {
		if (pageLayout) pageTopRef.current?.scrollIntoView({ block: "start", behavior: "smooth" })
	}, [pageLayout, step])
	React.useEffect(() => {
		if (!pageLayout || uploadedDocs.length === 0) return
		const warn = (event: BeforeUnloadEvent) => {
			event.preventDefault()
			event.returnValue = ""
		}
		window.addEventListener("beforeunload", warn)
		return () => window.removeEventListener("beforeunload", warn)
	}, [pageLayout, uploadedDocs.length])
	if (pageLayout) {
		if (profileQ.isPending) return <p role="status">Loading upload form…</p>
		if (profileQ.data?.role !== "enp") return <p>This form is available to notaries.</p>
		return (
			<div ref={pageTopRef} className="flex min-h-0 flex-1 flex-col">
				<div className="grid min-h-0 flex-1 gap-6 overflow-y-auto p-1 lg:grid-cols-[minmax(0,1fr)_minmax(380px,520px)] lg:grid-rows-[minmax(0,1fr)] lg:overflow-hidden">
					<div className="min-h-0 min-w-0 lg:h-full lg:overflow-y-auto">
						{step === "details" ? (
							<section
								data-create-guide="files"
								className="bg-card flex flex-col gap-6 rounded-2xl border p-4 sm:p-6 lg:h-full lg:min-h-0"
							>
								<h2 className="font-semibold">Client and documents</h2>
								{clientFields}
								<div className="shrink-0" data-upload-required>
									{uploadFields}
								</div>
							</section>
						) : (
							<TransactionDocumentPreview
								documents={uploadedDocs}
								selectedIndex={previewIndex}
								onSelect={setPreviewIndex}
							/>
						)}
					</div>
					<section
						data-create-guide="details"
						className="bg-card flex min-h-0 min-w-0 flex-col self-start rounded-2xl border shadow-sm lg:max-h-full"
					>
						<div className="shrink-0 border-b p-4 sm:p-6">
							<p className="text-muted-foreground mb-2 text-xs">
								{step === "details" ? "1" : step === "documentDetails" ? "2" : "3"} of 3
							</p>
							<h2 className="font-semibold">
								{step === "details"
									? "Upload documents"
									: step === "documentDetails"
										? "Document details"
										: "Review quote"}
							</h2>
						</div>
						<div
							className={cn(
								"min-h-0 flex-1 space-y-5 p-4 sm:p-6 lg:overflow-y-auto",
								step !== "details" && "hidden"
							)}
						>
							{requestFields}
						</div>
						{clientUploader && (
							<div
								className={cn(
									"min-h-0 flex-1 p-4 sm:p-6 lg:overflow-y-auto",
									step !== "documentDetails" && "hidden"
								)}
							>
								<OnBehalfUploadDocumentDetailsStep
									key={selectedClient?.id}
									pageLayout
									ref={documentDetailsRef}
									documents={uploadedDocs}
									uploader={clientUploader}
									lockedMode={sessionMode}
									enpName={profileQ.data?.name}
									disabled={createMutation.isPending}
								/>
							</div>
						)}
						<footer
							data-create-guide="actions"
							className="bg-card sticky bottom-0 z-10 flex shrink-0 flex-wrap items-center justify-end gap-2 border-t p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:static sm:p-6"
						>
							{pageLayout && <CreatePageGuide kind="appointment" />}
							<Button
								className="h-10 w-auto flex-none px-3 text-sm sm:h-8"
								type="button"
								variant="outline"
								onClick={() => {
									if (
										!uploadedDocs.length ||
										window.confirm("Discard this upload and return to appointments?")
									)
										close()
								}}
							>
								Cancel
							</Button>
							{step === "details" ? (
								<Button
									className="h-10 w-auto flex-none px-3 text-sm sm:h-8"
									type="button"
									disabled={docsUploading || createMutation.isPending}
									onClick={continueToDocumentDetails}
								>
									<span className="sm:hidden">Next</span>
									<span className="hidden sm:inline">Next</span>
								</Button>
							) : (
								<>
									<Button
										className="h-10 w-auto flex-none px-3 text-sm sm:h-8"
										type="button"
										variant="outline"
										onClick={() => setStep("details")}
									>
										<span className="sm:hidden">Back</span>
										<span className="hidden sm:inline">Back to documents</span>
									</Button>
									<Button
										className="h-10 w-auto flex-none px-3 text-sm sm:h-8"
										type="button"
										onClick={continueToQuote}
									>
										<span className="sm:hidden">Next</span>
										<span className="hidden sm:inline">Next</span>
									</Button>
								</>
							)}
						</footer>
					</section>
				</div>
				{quoteDialog}
			</div>
		)
	}

	return (
		<>
			{showTrigger ? (
				<Button
					type="button"
					variant="default"
					size="lg"
					className="h-10 shrink-0 rounded-xl"
					onClick={() => setOpen(true)}
				>
					<HugeiconsIcon icon={File01Icon} className="mr-1.5 size-4" />
					Upload for client
				</Button>
			) : null}

			<Dialog
				open={open && step === "details"}
				onOpenChange={next => {
					if (!next) close()
				}}
				disablePointerDismissal
			>
				<DialogContent className="flex max-h-[90vh] flex-col gap-0 overflow-hidden sm:max-w-xl">
					<div
						ref={requestRootRef}
						className="flex min-h-0 flex-1 flex-col"
						{...(requestGuide.enabled ? requestGuide.handlers : {})}
					>
						<DialogHeader className="shrink-0">
							<DialogTitle>Upload for client</DialogTitle>
							<DialogDescription>
								Already have the correct document? Upload it for your client, fill in the same
								document details the client would, then send the quote. The client receives it ready
								to pay.
							</DialogDescription>
						</DialogHeader>

						<div
							ref={requestScrollRef}
							className={cn(
								"min-h-0 flex-1 space-y-4 overflow-y-auto py-1",
								// Room for the current-field glow (top + left/right) inside overflow-hidden.
								requestGuide.enabled && "relative px-3 pt-9"
							)}
						>
							<UploadGuideOverlay guide={requestGuide} />
							{clientFields}
							{requestFields}
							{uploadFields}
						</div>

						<UploadGuideBar guide={requestGuide} wizard="request" />
						<DialogFooter>
							<Button type="button" variant="outline" onClick={close}>
								Cancel
							</Button>
							<Button
								type="button"
								disabled={!canContinueToDetails}
								onClick={continueToDocumentDetails}
								data-guide-field={requestGuide.enabled ? "next" : undefined}
							>
								Next
							</Button>
						</DialogFooter>
					</div>
				</DialogContent>
			</Dialog>

			<Dialog
				open={open && step === "documentDetails"}
				onOpenChange={next => {
					if (!next) close()
				}}
				disablePointerDismissal
			>
				<DialogContent className="flex max-h-[90vh] flex-col gap-0 overflow-hidden p-0 sm:max-w-2xl">
					<DialogHeader className="shrink-0 px-4 pt-4 sm:px-6 sm:pt-6">
						<DialogTitle>Document details</DialogTitle>
						<DialogDescription>
							Fill in the same document type, notarial act, purpose, and signing parties the client
							would enter when uploading.
						</DialogDescription>
					</DialogHeader>

					{clientUploader ? (
						guideEnabled ? (
							<OnBehalfUploadDocumentDetailsStep
								ref={documentDetailsRef}
								documents={uploadedDocs}
								uploader={clientUploader}
								lockedMode={sessionMode}
								enpName={profileQ.data?.name}
								disabled={createMutation.isPending}
								guided
								className="min-h-0 flex-1"
							/>
						) : (
							<div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-1 sm:px-6">
								<OnBehalfUploadDocumentDetailsStep
									ref={documentDetailsRef}
									documents={uploadedDocs}
									uploader={clientUploader}
									lockedMode={sessionMode}
									enpName={profileQ.data?.name}
									disabled={createMutation.isPending}
								/>
							</div>
						)
					) : null}

					<DialogFooter className="mx-0 mb-0 w-full max-w-none shrink-0 rounded-b-xl px-4 pb-4 sm:px-6 sm:pb-6">
						<Button type="button" variant="outline" onClick={close}>
							Cancel
						</Button>
						<Button type="button" variant="outline" onClick={() => setStep("details")}>
							Back to upload
						</Button>
						<Button type="button" onClick={continueToQuote}>
							Next
						</Button>
					</DialogFooter>
				</DialogContent>
			</Dialog>

			{quoteDialog}
		</>
	)
}
