"use client"

import * as React from "react"
import { CheckmarkCircle02Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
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
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { orpc } from "@/services/orpc/client"
import { PlotConfirmDialog } from "@/features/appointments/components/meeting/dialogs/plot-confirm-dialog"
import { usePrepareReviewQuicksignSigningMutation } from "@/features/document-review/api/document-review.hooks"

import {
	useInitiateQuicksignSigningMutation,
	useQuicksignProjectQuery,
} from "../api/quicksign.hooks"
import { useQuicksignPlotting } from "../api/use-quicksign-plotting"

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
	onContinue: () => void
	onStartAnother: () => void
	onBack?: () => void
}

function reviewInitiatedStorageKey(reviewRequestId: string) {
	return `qs-review-all-initiated:${reviewRequestId}`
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
	onContinue,
	onStartAnother,
	onBack,
}: StepPlotFieldsProps) {
	const queryClient = useQueryClient()
	const [plottedConfirmed, setPlottedConfirmed] = React.useState(Boolean(plotCompletedAt))
	const [allReviewInitiated, setAllReviewInitiated] = React.useState(() => {
		if (!reviewQueue?.reviewRequestId || typeof sessionStorage === "undefined") return false
		return sessionStorage.getItem(reviewInitiatedStorageKey(reviewQueue.reviewRequestId)) === "1"
	})

	const plotting = useQuicksignPlotting(projectId)
	const initiateSigning = useInitiateQuicksignSigningMutation()
	const prepareSigning = usePrepareReviewQuicksignSigningMutation()
	const projectQ = useQuicksignProjectQuery(projectId)

	const isReviewQueueFlow = ienFromReview || Boolean(reviewQueue)
	const multiDocReview = Boolean(reviewQueue && reviewQueue.totalDocuments > 1)
	const projectStatus = (projectQ.data as QuicksignProject | undefined)?.status
	const projectUuid = (projectQ.data as QuicksignProject | undefined)?.doconchainProjectUuid
	const projectLoaded = projectQ.isSuccess

	const needsInitiate =
		isReviewQueueFlow &&
		!plotCompletedAt &&
		projectLoaded &&
		(!projectUuid?.trim() || projectStatus === "pending_signatures")

	const signingProjectReady =
		!isReviewQueueFlow ||
		Boolean(plotCompletedAt) ||
		(projectLoaded && projectStatus === "draft" && Boolean(projectUuid?.trim()))

	const plotterDisabled =
		isReviewQueueFlow && !plotCompletedAt && (!projectLoaded || !signingProjectReady)

	const initiateLoading = initiateSigning.isPending || prepareSigning.isPending
	const plotLoading = plotting.isPlottingPending

	React.useEffect(() => {
		if (plotCompletedAt) setPlottedConfirmed(true)
	}, [plotCompletedAt])

	React.useEffect(() => {
		setPlottedConfirmed(Boolean(plotCompletedAt))
	}, [projectId, plotCompletedAt])

	const plotDone = plottedConfirmed || Boolean(plotCompletedAt)

	async function invalidateProject() {
		await queryClient.invalidateQueries({
			queryKey: api.quicksign.get.key({ input: { id: projectId } }),
		})
		await queryClient.invalidateQueries({ queryKey: api.quicksign.key() })
	}

	async function handleInitiateSigning() {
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
				}
				if (multiDocReview) {
					if (result.initiatedCount > 0 || result.bootstrappedCount > 0) {
						toast.success(
							`Prepared ${result.totalDocuments} document${result.totalDocuments === 1 ? "" : "s"} for plotting. Complete document 1 first, then continue the queue in order.`
						)
					} else if (result.allReady) {
						toast.info(
							`All ${result.totalDocuments} documents are ready. Plot and sign document ${reviewQueue.currentIndex} before moving to the next.`
						)
					}
				} else if (result.initiatedCount > 0) {
					toast.success("Signing project ready. You can now open the DocOnChain plotter.")
				} else {
					toast.info("This document is already ready for plotting.")
				}
			} catch (e) {
				toast.error(
					getOrpcMutationErrorMessage(e, "Could not initiate signing projects for this review.")
				)
			}
			return
		}

		try {
			await initiateSigning.mutateAsync(projectId)
			await invalidateProject()
			toast.success("Signing project ready. You can now open the DocOnChain plotter.")
		} catch (e) {
			toast.error(
				getOrpcMutationErrorMessage(e, "Could not initiate the DocOnChain signing project.")
			)
		}
	}

	const initiateButtonLabel = multiDocReview
		? prepareSigning.isPending
			? `Initiating all ${reviewQueue!.totalDocuments} documents…`
			: "Initiate Signing Process"
		: initiateLoading
			? "Initiating…"
			: "Initiate Signing Process"

	return (
		<>
			<Card className="mx-auto max-w-lg">
				<CardHeader>
					<CardTitle>Plot signatures</CardTitle>
					{reviewQueue ? <ReviewQueueBadge reviewQueue={reviewQueue} /> : null}
					<CardDescription>
						Place signature and date fields on <strong>{documentTitle || projectRef}</strong> for{" "}
						<strong>{signerEmail || "each signer"}</strong> in DocOnChain, then continue to send
						signing links.
					</CardDescription>
				</CardHeader>
				<CardContent className="space-y-4">
					{multiDocReview ? (
						<p className="text-muted-foreground rounded-md border border-dashed px-3 py-2 text-xs leading-relaxed">
							{allReviewInitiated || signingProjectReady
								? `Document ${reviewQueue!.currentIndex} of ${reviewQueue!.totalDocuments} — plot, send links, and finish signing before continuing to the next document.`
								: `This review has ${reviewQueue!.totalDocuments} documents. Use Initiate Signing Process once to prepare every document (one by one), then work through them in order starting with document 1.`}
						</p>
					) : null}

					{needsInitiate ? (
						<div className="flex flex-col gap-2 rounded-md border border-dashed p-3">
							<p className="text-xs leading-relaxed">
								{multiDocReview
									? "Creates and initiates every document in this review sequentially (document 1, then 2, and so on). You still plot and sign each document in order afterward."
									: "Create the DocOnChain signing project for this document before plotting. This avoids opening the wrong signing screen (black sidebar)."}
							</p>
							<Button
								type="button"
								size="sm"
								className="w-full sm:w-auto"
								disabled={initiateLoading || isLoading || plotLoading}
								onClick={() => void handleInitiateSigning()}
							>
								{initiateLoading && <Spinner className="mr-2" />}
								{initiateButtonLabel}
							</Button>
						</div>
					) : signingProjectReady && isReviewQueueFlow ? (
						<div className="space-y-2">
							<p className="rounded-md border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs leading-relaxed text-emerald-800 dark:text-emerald-200">
								Signing project is ready for document {reviewQueue?.currentIndex ?? 1}. Open the
								plotter below to place signature fields.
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
					) : isReviewQueueFlow && !projectLoaded && !plotCompletedAt ? (
						<div className="text-muted-foreground flex items-center gap-2 text-xs">
							<Spinner className="size-4" />
							Checking signing project status…
						</div>
					) : null}

					<p className="text-muted-foreground text-xs leading-relaxed">
						{ienFromReview ? "Witnesses for this document were saved on the previous step. " : null}
						The document and signers were set up when the client accepted the quote.
						{needsInitiate
							? multiDocReview
								? " After initiating, open the DocOnChain field editor for this document and plot fields for every signer."
								: " After initiating the signing project, open the DocOnChain field editor and plot fields for every signer."
							: " Open the DocOnChain field editor, plot fields for the principal"}
						{!needsInitiate && signerEmail ? ` (${signerEmail})` : ""}
						{!needsInitiate ? " and any witnesses, then confirm below." : ""}
					</p>

					<Button
						type="button"
						className="w-full"
						disabled={plotterDisabled || plotLoading || isLoading || initiateLoading}
						onClick={() => void plotting.handlePlotClick()}
					>
						{plotLoading && <Spinner className="mr-2" />}
						{plotLoading ? "Opening plotter…" : "Open DocOnChain plotter"}
					</Button>

					<button
						type="button"
						className={`flex w-full items-start gap-3 rounded-lg border p-3 text-left transition-colors ${
							plotDone ? "border-primary/40 bg-primary/5" : "hover:bg-muted/50"
						}`}
						disabled={plotterDisabled || plotLoading || isLoading || initiateLoading}
						onClick={() => setPlottedConfirmed(prev => !prev)}
					>
						<span
							className={`mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border ${
								plotDone
									? "border-primary bg-primary text-primary-foreground"
									: "border-muted-foreground/40"
							}`}
							aria-hidden
						>
							{plotDone ? (
								<HugeiconsIcon icon={CheckmarkCircle02Icon} strokeWidth={2} className="size-4" />
							) : null}
						</span>
						<span className="space-y-1">
							<span className="block text-sm font-medium">
								I finished plotting signature fields
							</span>
							<span className="text-muted-foreground block text-xs leading-relaxed">
								Check this after placing fields for every signer in DocOnChain.
							</span>
						</span>
					</button>

					{error ? (
						<p className="text-destructive text-sm" role="alert">
							{error}
						</p>
					) : null}

					<div className="flex items-center justify-between gap-2">
						{onBack ? (
							<Button
								type="button"
								variant="outline"
								onClick={onBack}
								disabled={isLoading || plotLoading || initiateLoading}
							>
								Back
							</Button>
						) : (
							<Button
								type="button"
								variant="outline"
								onClick={onStartAnother}
								disabled={isLoading || plotLoading || initiateLoading}
							>
								Exit
							</Button>
						)}
						<Button
							type="button"
							disabled={
								plotterDisabled ||
								!plotDone ||
								isLoading ||
								plotLoading ||
								initiateLoading ||
								plotting.isConfirmingPlot
							}
							onClick={async () => {
								if (!plotCompletedAt) {
									const ok = await plotting.handleConfirmPlotDone()
									if (!ok) return
								}
								onContinue()
							}}
						>
							{(isLoading || plotting.isConfirmingPlot) && <Spinner className="mr-2" />}
							Continue to send links
						</Button>
					</div>
				</CardContent>
			</Card>

			<PlotConfirmDialog
				open={Boolean(plotting.plotConfirmOpen)}
				onOpenChange={open => {
					if (!open) plotting.setPlotConfirmOpen(false)
				}}
				documentName={documentTitle || projectRef}
				isConfirming={plotting.isConfirmingPlot}
				onConfirm={() => void plotting.handleConfirmPlotDone()}
			/>
		</>
	)
}
