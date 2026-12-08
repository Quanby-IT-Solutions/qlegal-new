"use client"

import * as React from "react"
import { useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import type { DocumentReviewQuicksignQueue, QuicksignProject } from "@repo/contracts"

import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/core/components/ui/card"
import { Spinner } from "@/core/components/ui/spinner"
import { useIsMobile } from "@/core/hooks/use-mobile"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { orpc } from "@/services/orpc/client"
import { usePublishIenToNotarialBookMutation } from "@/features/appointments/api/appointments.hooks"
import { PlotConfirmDialog } from "@/features/appointments/components/meeting/dialogs/plot-confirm-dialog"
import {
	useDocumentReviewRequestQuery,
	usePrepareReviewQuicksignSigningMutation,
} from "@/features/document-review/api/document-review.hooks"
import { useEdstDocumentsQuery } from "@/features/edst/api/edst.hooks"
import { EdstDetailsCard } from "@/features/edst/components/edst-details-card"
import { sessionStartBlockedByIncompleteEdst } from "@/features/edst/lib/edst-session-start-gate"
import { QsignFieldPlacement } from "@/features/qsign-signing/components/qsign-field-placement"
import {
	isQsignSigningProvider,
	placementSignersFromQuicksign,
} from "@/features/qsign-signing/lib/signing-ui-data-source"

import {
	useInitiateQuicksignSigningMutation,
	useQuicksignProjectQuery,
	useQuicksignProjectsQuery,
} from "../api/quicksign.hooks"
import { useQuicksignPlotting } from "../api/use-quicksign-plotting"
import type { MeetingPayload, NotarizationType, SignerPayload } from "../lib/fixtures"
import {
	ienSessionHeadlineTitle,
	type IenSessionHeadlinePhase,
} from "../lib/ien-document-party-signing-status"
import { isIenSinglePlotSession } from "../lib/ien-enp-ceremony-target"
import { resolveIenFinishSessionFooter } from "../lib/ien-session-mobile-footer"
import { isQuicksignPlotReady } from "../lib/quicksign-plot-ready"
import { IenReviewDocumentsPanel } from "./ien-review-documents-panel"
import { ienMobileFooterSpacerClass, IenSessionMobileFooter } from "./mobile/ien-session-mobile"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
const api = orpc as any

interface StepPlotFieldsProps {
	projectId: string
	projectRef: string
	documentTitle: string
	signerEmail: string
	ienFromReview?: boolean
	reviewQueue?: DocumentReviewQuicksignQueue | null
	plotCompletedAt: string | null
	isLoading: boolean
	error: string | null
	notarizationType?: NotarizationType
	meeting?: MeetingPayload
	principal?: SignerPayload
	signingMode?: QuicksignProject["signingMode"]
	onContinue: () => void
	onStartAnother: () => void
	onBack?: () => void
	onIenProgressChange?: (phase: IenSessionHeadlinePhase, allLinksSent: boolean) => void
	onIenPlotterOpenChange?: (open: boolean) => void
}

function reviewInitiatedStorageKey(reviewRequestId: string) {
	return `qs-review-all-initiated:${reviewRequestId}`
}

function MultiDocBadge({ totalDocuments }: { totalDocuments: number }) {
	return (
		<Badge variant="outline" className="mt-2 text-xs font-normal">
			{totalDocuments} document{totalDocuments === 1 ? "" : "s"}
		</Badge>
	)
}

function ReviewQueueBadge({ reviewQueue }: { reviewQueue: DocumentReviewQuicksignQueue }) {
	if (reviewQueue.totalDocuments <= 1) return null
	return (
		<Badge variant="outline" className="mt-2 text-xs font-normal">
			Document {reviewQueue.currentIndex} of {reviewQueue.totalDocuments}
		</Badge>
	)
}

export function StepPlotFields({
	projectId,
	projectRef,
	documentTitle,
	signerEmail,
	ienFromReview = false,
	reviewQueue = null,
	plotCompletedAt,
	isLoading,
	error,
	notarizationType = "acknowledgment",
	meeting = { date: "", time: "", notes: "" },
	principal = { email: "", firstName: "", lastName: "" },
	signingMode = "live",
	onContinue,
	onStartAnother,
	onBack,
	onIenProgressChange,
	onIenPlotterOpenChange,
}: StepPlotFieldsProps) {
	const queryClient = useQueryClient()
	const [allReviewInitiated, setAllReviewInitiated] = React.useState(() => {
		if (!reviewQueue?.reviewRequestId || typeof sessionStorage === "undefined") return false
		return sessionStorage.getItem(reviewInitiatedStorageKey(reviewQueue.reviewRequestId)) === "1"
	})
	const isMobile = useIsMobile()
	const [allLinksSent, setAllLinksSent] = React.useState(false)
	const [headlinePhase, setHeadlinePhase] = React.useState<IenSessionHeadlinePhase>("plotting")
	const [reviewAppointmentIds, setReviewAppointmentIds] = React.useState<string[]>([])
	const [notarialBookPublished, setNotarialBookPublished] = React.useState(false)
	const [notarizationComplete, setNotarizationComplete] = React.useState(false)
	/** Mobile, one document: the panel docks Finish session inside the notarized sheet. */
	const [finishFooterInSheet, setFinishFooterInSheet] = React.useState(false)
	const autoInitiateAttemptedRef = React.useRef(false)
	const [autoInitiateFailed, setAutoInitiateFailed] = React.useState(false)
	const publishToNotarialBook = usePublishIenToNotarialBookMutation()
	const reviewRequestId = reviewQueue?.reviewRequestId ?? ""
	const showSessionEdst = Boolean(ienFromReview && reviewRequestId)
	const sessionEdstQ = useEdstDocumentsQuery("documentReviewRequest", reviewRequestId, {
		enabled: showSessionEdst,
	})
	const sessionEdstIncomplete = sessionStartBlockedByIncompleteEdst(sessionEdstQ.data?.documents)
	const sessionEdstHasDocuments = (sessionEdstQ.data?.documents?.length ?? 0) > 0

	React.useEffect(() => {
		if (ienFromReview) onIenProgressChange?.(headlinePhase, allLinksSent)
	}, [allLinksSent, headlinePhase, ienFromReview, onIenProgressChange])

	const plotting = useQuicksignPlotting(projectId)
	const initiateSigning = useInitiateQuicksignSigningMutation()
	const prepareSigning = usePrepareReviewQuicksignSigningMutation()
	const projectQ = useQuicksignProjectQuery(projectId)
	const reviewDetailQ = useDocumentReviewRequestQuery(reviewQueue?.reviewRequestId)
	const projectsQ = useQuicksignProjectsQuery({
		enabled: Boolean(reviewQueue && reviewQueue.totalDocuments > 1),
	})

	const isReviewQueueFlow = ienFromReview || Boolean(reviewQueue)
	const multiDocReview = Boolean(reviewQueue && reviewQueue.totalDocuments > 1)
	const isPreSignedReview = signingMode === "pre_signed"
	const project = projectQ.data as QuicksignProject | undefined
	const projectStatus = project?.status
	const projectUuid = project?.doconchainProjectUuid
	const projectLoaded = projectQ.isSuccess
	const isQsignPlacement = isQsignSigningProvider(project?.signingProvider)
	const ienReviewPlotsOnCard =
		isReviewQueueFlow &&
		Boolean(reviewQueue) &&
		isIenSinglePlotSession(
			isQsignPlacement && !isPreSignedReview && project?.signingMode !== "pre_signed",
			reviewDetailQ.data?.sessionMode
		)

	const allReviewDocumentsPlotReady = React.useMemo(() => {
		const files = reviewDetailQ.data?.files
		if (!multiDocReview || !files?.length) return false
		const projectById = new Map(
			((projectsQ.data ?? []) as QuicksignProject[]).map(project => [project.id, project])
		)
		const sorted = [...files].sort((a, b) => a.sortOrder - b.sortOrder)
		return sorted.every(file => {
			const qsId = file.quicksignProjectId?.trim()
			if (!qsId) return false
			const project = projectById.get(qsId)
			if (!project) return false
			if (project.plotCompletedAt || project.appointmentId) return true
			return isQuicksignPlotReady(project)
		})
	}, [multiDocReview, projectsQ.data, reviewDetailQ.data])

	React.useEffect(() => {
		if (!reviewQueue?.reviewRequestId || typeof sessionStorage === "undefined") return
		if (!multiDocReview) return
		if (!reviewDetailQ.isSuccess || !projectsQ.isSuccess) return
		const key = reviewInitiatedStorageKey(reviewQueue.reviewRequestId)
		if (allReviewDocumentsPlotReady) {
			sessionStorage.setItem(key, "1")
			setAllReviewInitiated(true)
			return
		}
		sessionStorage.removeItem(key)
		setAllReviewInitiated(false)
	}, [
		allReviewDocumentsPlotReady,
		multiDocReview,
		projectsQ.isSuccess,
		reviewDetailQ.isSuccess,
		reviewQueue?.reviewRequestId,
	])

	const needsInitiate =
		!isQsignPlacement &&
		isReviewQueueFlow &&
		!plotCompletedAt &&
		!allReviewInitiated &&
		projectLoaded &&
		(!projectUuid?.trim() || projectStatus === "pending_signatures")

	const signingProjectReady =
		isQsignPlacement ||
		!isReviewQueueFlow ||
		Boolean(plotCompletedAt) ||
		(multiDocReview ? allReviewDocumentsPlotReady : allReviewInitiated) ||
		(projectLoaded && projectStatus === "draft" && Boolean(projectUuid?.trim()))

	const showReviewDocumentsPanel =
		Boolean(reviewQueue) &&
		signingProjectReady &&
		!needsInitiate &&
		(signingMode === "live" || isPreSignedReview)

	const initiateLoading = initiateSigning.isPending || prepareSigning.isPending
	const plotLoading = plotting.isPlottingPending

	const plotDone = Boolean(plotCompletedAt)
	const autoPrepareReviewDocs = ienFromReview && Boolean(reviewQueue?.reviewRequestId)
	const sessionPhase: IenSessionHeadlinePhase = showReviewDocumentsPanel
		? headlinePhase
		: "plotting"
	const sessionComplete = sessionPhase === "complete"

	const handlePlacementSaved = React.useCallback(
		(result: { plotCompletedAt: string | null }) => {
			if (result.plotCompletedAt) {
				queryClient.setQueryData(
					api.quicksign.get.queryKey({ input: { id: projectId } }),
					(prev: { plotCompletedAt?: string | null } | undefined) =>
						prev
							? { ...prev, plotCompletedAt: prev.plotCompletedAt ?? result.plotCompletedAt }
							: prev
				)
			}
			void queryClient.invalidateQueries({
				queryKey: api.quicksign.get.key({ input: { id: projectId } }),
			})
		},
		[projectId, queryClient]
	)

	const invalidateProject = React.useCallback(async () => {
		await queryClient.invalidateQueries({
			queryKey: api.quicksign.get.key({ input: { id: projectId } }),
		})
		await queryClient.invalidateQueries({ queryKey: api.quicksign.key() })
		await queryClient.invalidateQueries({ queryKey: api.documentReviewRequest.key() })
	}, [projectId, queryClient])

	const toastInitiateSigningFailure = React.useCallback((message: string) => {
		// Profile commission/roll gaps are setup guidance, not hard failures.
		if (/roll number and NPN commission number/i.test(message)) {
			toast.info(message)
			return
		}
		toast.error(message)
	}, [])

	const handleInitiateSigning = React.useCallback(async () => {
		if (reviewQueue?.reviewRequestId) {
			try {
				const result = await prepareSigning.mutateAsync({
					reviewRequestId: reviewQueue.reviewRequestId,
					scope: "all",
				})
				await invalidateProject()

				if (result.allReady) {
					sessionStorage.setItem(reviewInitiatedStorageKey(reviewQueue.reviewRequestId), "1")
					setAllReviewInitiated(true)
				} else if (multiDocReview) {
					sessionStorage.removeItem(reviewInitiatedStorageKey(reviewQueue.reviewRequestId))
					setAllReviewInitiated(false)
				}
				if (multiDocReview) {
					if (result.initiatedCount > 0 || result.bootstrappedCount > 0 || result.allReady) {
						toast.success(
							`All ${result.totalDocuments} documents are ready. Review signers per document (from your quote), then plot and send links below.`
						)
					}
				} else if (isPreSignedReview && (result.initiatedCount > 0 || result.allReady)) {
					toast.success("Document is ready. Plot notary fields and sign as ENP below.")
				} else if (result.initiatedCount > 0) {
					toast.success("Signing project ready. You can now open the signature plotter.")
				} else {
					toast.info("This document is already ready for plotting.")
				}
				return true
			} catch (e) {
				toastInitiateSigningFailure(
					getOrpcMutationErrorMessage(e, "Could not initiate signing projects for this review.")
				)
				return false
			}
		}

		try {
			await initiateSigning.mutateAsync(projectId)
			await invalidateProject()
			toast.success("Signing project ready. You can now open the signature plotter.")
			return true
		} catch (e) {
			toastInitiateSigningFailure(
				getOrpcMutationErrorMessage(e, "Could not initiate the signing project.")
			)
			return false
		}
	}, [
		initiateSigning,
		invalidateProject,
		isPreSignedReview,
		multiDocReview,
		prepareSigning,
		projectId,
		reviewQueue,
		setAllReviewInitiated,
		toastInitiateSigningFailure,
	])

	React.useEffect(() => {
		if (
			!autoPrepareReviewDocs ||
			!needsInitiate ||
			!projectLoaded ||
			sessionEdstIncomplete ||
			autoInitiateAttemptedRef.current
		) {
			return
		}
		autoInitiateAttemptedRef.current = true
		void handleInitiateSigning().then(ok => {
			if (!ok) setAutoInitiateFailed(true)
		})
	}, [
		autoPrepareReviewDocs,
		handleInitiateSigning,
		needsInitiate,
		projectLoaded,
		sessionEdstIncomplete,
	])

	async function handleDone() {
		if (reviewAppointmentIds.length === 0) {
			toast.success("All signing links are ready.")
			return
		}
		try {
			const results = await Promise.all(
				reviewAppointmentIds.map(id => publishToNotarialBook.mutateAsync({ id }))
			)
			const pending = results.filter(r => !r.ended)
			if (pending.length === 0) {
				setNotarialBookPublished(true)
				toast.success("Notarization complete — the entries are now in your notarial book.")
				return
			}
			if (pending.every(result => result.reason?.includes("not in session."))) {
				toast.info(
					"This appointment is not ready to publish yet. Finish sealing and ENB sync first.",
					{ duration: 10000 }
				)
				return
			}
			const reasons = [...new Set(pending.map(r => r.reason).filter(Boolean))]
			toast.info(
				`Not in the notarial book yet. ${reasons.join(" ") || "Signing is still in progress."}`,
				{ duration: 10000 }
			)
		} catch (e) {
			toast.error(getOrpcMutationErrorMessage(e, "Could not publish to the notarial book."))
		}
	}

	const finishSessionFooter =
		isMobile && showReviewDocumentsPanel
			? resolveIenFinishSessionFooter({
					notarizationComplete,
					notarialBookPublished,
					publishing: publishToNotarialBook.isPending,
					disabled: isLoading || initiateLoading,
				})
			: null

	async function handleContinueToSendLinks() {
		if (needsInitiate) {
			const initiated = await handleInitiateSigning()
			if (!initiated || !plotDone) return
		}
		if (!plotDone) return
		onContinue()
	}

	return (
		<>
			{showSessionEdst && sessionEdstHasDocuments && !showReviewDocumentsPanel ? (
				<EdstDetailsCard source="documentReviewRequest" id={reviewRequestId} collapseWhenSaved />
			) : null}
			<Card
				className={
					ienFromReview
						? "text-foreground w-full gap-4 rounded-none bg-transparent py-0 ring-0"
						: showReviewDocumentsPanel
							? "w-full"
							: isQsignPlacement
								? "mx-auto w-full max-w-6xl"
								: "mx-auto max-w-lg"
				}
			>
				{showReviewDocumentsPanel ? null : (
					<CardHeader className={ienFromReview ? "px-0" : undefined}>
						<CardTitle>{ienSessionHeadlineTitle(sessionPhase)}</CardTitle>
						{reviewQueue ? (
							showReviewDocumentsPanel || isPreSignedReview ? (
								<MultiDocBadge totalDocuments={reviewQueue.totalDocuments} />
							) : (
								<ReviewQueueBadge reviewQueue={reviewQueue} />
							)
						) : null}
						<CardDescription>
							{sessionComplete ? (
								<>
									Your document is notarized. An email copy is sent to{" "}
									<strong>{signerEmail || "the principal"}</strong>.
								</>
							) : (
								<>
									{isPreSignedReview ? (
										<>
											Principal pre-signed the document{" "}
											<strong>{documentTitle || projectRef}</strong>.
											{multiDocReview
												? " Initiate all documents, then plot notary fields and sign as ENP for each document."
												: " Principal is required to attest."}
										</>
									) : (
										<>
											Place signature and date fields on{" "}
											<strong>{documentTitle || projectRef}</strong> for{" "}
											<strong>{signerEmail || "each signer"}</strong>
											{multiDocReview
												? ", then initiate every document."
												: ", then continue to send signing links."}
										</>
									)}
								</>
							)}
						</CardDescription>
					</CardHeader>
				)}
				<CardContent className={ienFromReview ? "space-y-4 px-0" : "space-y-4"}>
					{multiDocReview && !showReviewDocumentsPanel ? (
						<p className="text-muted-foreground rounded-md border border-dashed px-3 py-2 text-xs leading-relaxed">
							{`This review has ${reviewQueue!.totalDocuments} documents. Signing projects are prepared automatically. After that, plot and send links for each file.`}
						</p>
					) : null}

					{needsInitiate && !(autoPrepareReviewDocs && sessionEdstIncomplete) ? (
						<div className="flex flex-col gap-3 rounded-md border border-dashed p-3">
							{!autoPrepareReviewDocs ? (
								<p className="text-xs leading-relaxed">
									{multiDocReview
										? "Continue will create and initiate every document in this review before you plot and send links for each file."
										: "Continue will create the signing project before you plot signature fields."}
								</p>
							) : autoInitiateFailed ? (
								<>
									<p className="text-destructive text-xs leading-relaxed">
										{multiDocReview
											? "Could not prepare the signing projects. Try again to create every document, then plot and send links for each file."
											: "Could not prepare the signing project. Try again to continue to signature plotting."}
									</p>
									<Button
										type="button"
										size="sm"
										disabled={initiateLoading || isLoading}
										onClick={() => {
											setAutoInitiateFailed(false)
											void handleInitiateSigning().then(ok => {
												if (!ok) setAutoInitiateFailed(true)
											})
										}}
									>
										{initiateLoading && <Spinner className="mr-2" />}
										Retry preparation
									</Button>
								</>
							) : (
								<div
									className="text-muted-foreground flex items-center gap-2 text-xs"
									role="status"
								>
									<Spinner className="size-4" />
									{multiDocReview
										? `Preparing all ${reviewQueue?.totalDocuments ?? ""} signing projects…`
										: `Preparing the signing project…`}
								</div>
							)}
						</div>
					) : signingProjectReady && isReviewQueueFlow && !showReviewDocumentsPanel ? (
						<div className="space-y-2">
							<p className="rounded-md border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs leading-relaxed text-emerald-800 dark:text-emerald-200">
								Signing projects are ready. Open the plotter below to place signature fields, or
								re-initiate if something failed.
							</p>
							{!plotCompletedAt ? (
								<Button
									type="button"
									size="sm"
									variant="outline"
									className="w-full sm:w-auto"
									disabled={initiateLoading || isLoading || plotLoading}
									onClick={() => void handleInitiateSigning()}
								>
									{initiateLoading && <Spinner className="mr-2" />}
									Re-initiate all signing projects
								</Button>
							) : null}
						</div>
					) : isReviewQueueFlow && !projectLoaded && !plotCompletedAt && !allReviewInitiated ? (
						<div className="text-muted-foreground flex items-center gap-2 text-xs">
							<Spinner className="size-4" />
							Checking signing project status…
						</div>
					) : null}

					{showReviewDocumentsPanel && reviewQueue ? (
						<IenReviewDocumentsPanel
							reviewRequestId={reviewQueue.reviewRequestId}
							principal={principal.email.trim() ? principal : { ...principal, email: signerEmail }}
							defaultNotarizationType={notarizationType}
							meeting={meeting}
							isPreSignedReview={isPreSignedReview}
							onAllLinksSentChange={setAllLinksSent}
							onAppointmentIdsChange={setReviewAppointmentIds}
							onHeadlinePhaseChange={setHeadlinePhase}
							onNotarialBookPublishedChange={setNotarialBookPublished}
							onNotarizationCompleteChange={setNotarizationComplete}
							onPlotterOpenChange={onIenPlotterOpenChange}
							mobileFinishFooter={
								finishSessionFooter ? (
									<IenSessionMobileFooter
										footer={finishSessionFooter}
										placement="inline"
										onAction={key => {
											if (key === "finish-session") void handleDone()
										}}
									/>
								) : undefined
							}
							onMobileFinishFooterClaimedChange={setFinishFooterInSheet}
						/>
					) : needsInitiate ? null : (
						<>
							<p className="text-muted-foreground text-xs leading-relaxed">
								{ienFromReview && signingMode === "live"
									? "Signers were set in your quote — ENP and client are locked. Complete any witness slots below, then plot and send signing links. "
									: ienFromReview
										? "Witnesses for this document were saved on the previous step. "
										: null}
								The document and signers were set up when the client accepted the quote.
								{needsInitiate
									? multiDocReview
										? " After initiating, plot and send links for each document below."
										: " After initiating the signing project, open the field editor and plot fields for every signer who still signs (parties who already signed the upload need none)."
									: " Open the field editor, plot fields for the principal"}
								{!needsInitiate && signerEmail ? ` (${signerEmail})` : ""}
								{!needsInitiate ? " and any witnesses, then confirm below." : ""}
							</p>

							{/* T-012 (Q6, IEN only): an IEN review session plots only on its document card. */}
							{ienReviewPlotsOnCard ? null : isQsignPlacement &&
							  !(isReviewQueueFlow && reviewQueue) ? (
								<QsignFieldPlacement
									scope={{ kind: "quicksign", quicksignProjectId: projectId }}
									signers={placementSignersFromQuicksign(project?.signatories, {
										preSigned: project?.signingMode === "pre_signed",
									})}
									documentName={documentTitle || projectRef}
									onSaved={handlePlacementSaved}
								/>
							) : (
								<Button
									type="button"
									className="w-full"
									disabled={
										(!signingProjectReady && isReviewQueueFlow) ||
										plotLoading ||
										isLoading ||
										initiateLoading
									}
									onClick={() => void plotting.handlePlotClick()}
								>
									{plotLoading && <Spinner className="mr-2" />}
									{plotLoading ? "Preparing plotter…" : "Open signature plotter"}
								</Button>
							)}
						</>
					)}

					{error ? (
						<p className="text-destructive text-sm" role="alert">
							{error}
						</p>
					) : null}

					<div
						className={`flex items-center gap-2 ${onBack || !ienFromReview ? "justify-between" : "justify-end"}`}
					>
						{onBack ? (
							<Button
								type="button"
								variant="outline"
								onClick={onBack}
								disabled={isLoading || plotLoading || initiateLoading}
							>
								Back
							</Button>
						) : !ienFromReview ? (
							<Button
								type="button"
								variant="outline"
								onClick={onStartAnother}
								disabled={isLoading || plotLoading || initiateLoading}
							>
								Exit
							</Button>
						) : null}
						{showReviewDocumentsPanel ? (
							// Mobile: Done lives in the fixed footer as Finish session, never in the page body.
							// Mobile shows completion in the status card at the top instead of this pill.
							isMobile ? null : notarialBookPublished ? (
								<div
									className="flex items-center gap-2 rounded-full bg-emerald-500/10 px-3 py-1.5"
									role="status"
								>
									<span className="size-1.5 shrink-0 rounded-full bg-emerald-600 dark:bg-emerald-500" />
									<span className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
										Completed · synced to notarial book
									</span>
								</div>
							) : (
								<Button
									type="button"
									disabled={
										!allLinksSent ||
										isLoading ||
										initiateLoading ||
										publishToNotarialBook.isPending
									}
									onClick={() => void handleDone()}
								>
									{publishToNotarialBook.isPending && <Spinner className="mr-2" />}
									Done
								</Button>
							)
						) : autoPrepareReviewDocs && needsInitiate && !sessionEdstIncomplete ? null : (
							<Button
								type="button"
								disabled={
									(!signingProjectReady && isReviewQueueFlow && !needsInitiate) ||
									(!plotDone && !needsInitiate) ||
									isLoading ||
									plotLoading ||
									initiateLoading ||
									plotting.isConfirmingPlot
								}
								onClick={() => void handleContinueToSendLinks()}
							>
								{(isLoading || initiateLoading || plotting.isConfirmingPlot) && (
									<Spinner className="mr-2" />
								)}
								Continue to send links
							</Button>
						)}
					</div>
					{finishSessionFooter && !finishFooterInSheet ? (
						<>
							<div aria-hidden className={ienMobileFooterSpacerClass(finishSessionFooter)} />
							<IenSessionMobileFooter
								footer={finishSessionFooter}
								onAction={key => {
									if (key === "finish-session") void handleDone()
								}}
							/>
						</>
					) : null}
				</CardContent>
			</Card>

			{!showReviewDocumentsPanel && !isQsignPlacement ? (
				<PlotConfirmDialog
					open={Boolean(plotting.plotConfirmOpen)}
					onOpenChange={open => {
						if (!open) plotting.setPlotConfirmOpen(false)
					}}
					documentName={documentTitle || projectRef}
					isConfirming={plotting.isConfirmingPlot}
					onConfirm={() => void plotting.handleConfirmPlotDone()}
				/>
			) : null}
		</>
	)
}
