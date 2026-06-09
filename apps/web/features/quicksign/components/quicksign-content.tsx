"use client"

import * as React from "react"
import { toast } from "sonner"

import type { QuicksignProject, UserProfile } from "@repo/contracts"

import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import { Card, CardContent } from "@/core/components/ui/card"
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/core/components/ui/select"
import { PlotConfirmDialog } from "@/features/appointments/components/meeting/dialogs/plot-confirm-dialog"
import { useAdvanceDocumentReviewQuicksignMutation } from "@/features/document-review/api/document-review.hooks"
import {
	clearReviewQuicksignBootstrap,
	loadReviewQuicksignBootstrap,
	notarizationFromReviewBootstrap,
	saveReviewQuicksignBootstrap,
	signerFromReviewBootstrap,
} from "@/features/document-review/lib/review-quicksign-bootstrap"
import { useAuthProfileMeQuery } from "@/features/dashboard/api/dashboard.hooks"
import { env } from "@/env"

import {
	useAddQuicksignSignerMutation,
	useCompleteQuicksignPlottingMutation,
	useCreateQuicksignProjectMutation,
	useFinalizeQuicksignMutation,
	useQuicksignProjectQuery,
	useQuicksignProjectsQuery,
	useRetryQuicksignDcProjectMutation,
} from "../api/quicksign.hooks"
import { useQuicksignPlotting } from "../api/use-quicksign-plotting"
import { buildScheduledAtIso } from "../lib/build-meeting-schedule"
import {
	createInitialQuickSignState,
	FIXTURE_FAILURE_OPTIONS,
	WIZARD_STEPS,
	type FixtureFailure,
	type QuickSignState,
	type WizardStep,
} from "../lib/fixtures"
import { formatQuicksignProjectLabel, getQuicksignErrorDetails } from "../lib/quicksign-error"
import {
	buildQuickSignStateFromProject,
	clearPersistedQuicksignSession,
	loadPersistedQuicksignSession,
	mergeQuickSignStateFromProject,
	pickResumableProject,
	savePersistedQuicksignSession,
} from "../lib/quicksign-session"
import { uploadQuicksignOriginalFile } from "../lib/upload-quicksign-file"
import { StepAddSigner } from "./step-add-signer"
import { StepCreateMeeting } from "./step-create-meeting"
import { StepPlotFields } from "./step-plot-fields"
import { StepUpload } from "./step-upload"

export function QuickSignContent() {
	const [state, setState] = React.useState<QuickSignState>(createInitialQuickSignState)
	const [sessionReady, setSessionReady] = React.useState(false)
	const profileQ = useAuthProfileMeQuery()
	const profile = profileQ.data as UserProfile | undefined
	const subOrgId = profile?.subOrgId ?? null
	const projectsQ = useQuicksignProjectsQuery()
	const activeProjectQ = useQuicksignProjectQuery(state.projectId, {
		enabled: sessionReady && Boolean(state.projectId),
	})

	const createProject = useCreateQuicksignProjectMutation()
	const completePlotting = useCompleteQuicksignPlottingMutation()
	const retryDc = useRetryQuicksignDcProjectMutation()
	const addSigner = useAddQuicksignSignerMutation()
	const finalizeMeeting = useFinalizeQuicksignMutation()
	const advanceReviewQuicksign = useAdvanceDocumentReviewQuicksignMutation()

	const plotting = useQuicksignPlotting({
		projectId: state.projectId,
		documentName: state.upload.fileName.trim() || null,
		onPlotterOpened: () => {
			setState(prev => ({
				...prev,
				plotFields: {
					...prev.plotFields,
					plotterOpened: true,
					confirmed: false,
					enpAlreadyPlotted: false,
				},
				error: null,
				errorCode: null,
			}))
		},
		onPlottingComplete: () =>
			patch({
				step: "create_meeting",
				error: null,
				errorCode: null,
				plotFields: {
					plotterOpened: true,
					confirmed: true,
					enpAlreadyPlotted: true,
				},
			}),
	})

	React.useEffect(() => {
		if (sessionReady || projectsQ.isPending) return

		const reviewBootstrap = loadReviewQuicksignBootstrap()
		const persisted = loadPersistedQuicksignSession()
		const projects = (projectsQ.data as QuicksignProject[] | undefined) ?? []
		const resumable = pickResumableProject(projects, persisted)

		if (
			resumable &&
			(!reviewBootstrap || resumable.id === reviewBootstrap.quicksignProjectId)
		) {
			setState(prev => {
				const fromProject = buildQuickSignStateFromProject(
					resumable,
					persisted,
					persisted?.fixtureFailure ?? prev.fixtureFailure
				)
				if (!reviewBootstrap) return fromProject
				return {
					...fromProject,
					reviewQueue: persisted?.reviewQueue ?? reviewBootstrap.queue,
					ienFromReview: persisted?.ienFromReview ?? true,
					signer: persisted?.signer?.email
						? fromProject.signer
						: signerFromReviewBootstrap(reviewBootstrap),
				}
			})
		} else if (reviewBootstrap) {
			setState(prev => ({
				...createInitialQuickSignState(),
				fixtureFailure: prev.fixtureFailure,
				step: "add_signer",
				projectId: reviewBootstrap.quicksignProjectId,
				projectRef: formatQuicksignProjectLabel(reviewBootstrap.quicksignProjectId),
				documentFileId: reviewBootstrap.documentFileId,
				upload: {
					file: null,
					fileName: reviewBootstrap.documentTitle,
					notarizationType: notarizationFromReviewBootstrap(reviewBootstrap),
				},
				signer: signerFromReviewBootstrap(reviewBootstrap),
				reviewQueue: reviewBootstrap.queue,
				ienFromReview: true,
			}))
		}
		setSessionReady(true)
	}, [projectsQ.isPending, projectsQ.data, sessionReady])

	React.useEffect(() => {
		if (!sessionReady || !state.projectId) return
		savePersistedQuicksignSession(state)
	}, [sessionReady, state])

	React.useEffect(() => {
		const project = activeProjectQ.data as QuicksignProject | undefined
		if (!sessionReady || !project || project.id !== state.projectId) return
		const persisted = loadPersistedQuicksignSession()
		setState(prev => mergeQuickSignStateFromProject(prev, project, persisted))
	}, [activeProjectQ.data, sessionReady, state.projectId])

	const plotRepairAttemptedRef = React.useRef<string | null>(null)
	React.useEffect(() => {
		if (!sessionReady || !state.projectId) return
		const atOrPastPlot =
			state.step === "create_meeting" ||
			state.plotFields.confirmed ||
			state.plotFields.enpAlreadyPlotted
		if (!atOrPastPlot) return

		const project = activeProjectQ.data as QuicksignProject | undefined
		if (project?.plotCompletedAt) return
		if (plotRepairAttemptedRef.current === state.projectId) return
		plotRepairAttemptedRef.current = state.projectId

		void completePlotting.mutateAsync(state.projectId).catch(() => {
			plotRepairAttemptedRef.current = null
		})
	}, [
		sessionReady,
		state.projectId,
		state.step,
		state.plotFields.confirmed,
		state.plotFields.enpAlreadyPlotted,
		activeProjectQ.data,
		completePlotting,
	])

	function patch(updates: Partial<QuickSignState>) {
		setState(prev => ({ ...prev, ...updates }))
	}

	function applyProjectSuccess(projectId: string) {
		const projectRef = formatQuicksignProjectLabel(projectId)
		patch({
			isLoading: false,
			error: null,
			errorCode: null,
			projectId,
			projectRef,
			step: "add_signer",
		})
		toast.success(`DocOnChain project ${projectRef} created. Add a signer to continue.`)
	}

	async function handleUploadSubmit() {
		const { upload } = state
		if (!upload.file || !upload.fileName.trim()) return
		if (!subOrgId) {
			patch({
				error: "Your profile is missing an organization context. Complete ENP setup and try again.",
			})
			return
		}

		patch({ isLoading: true, error: null, errorCode: null })

		try {
			const { fileObjectId } = await uploadQuicksignOriginalFile({
				file: upload.file,
				subOrgId,
			})
			patch({ documentFileId: fileObjectId })

			const project = await createProject.mutateAsync({
				title: upload.fileName.trim(),
				description: `QuickSign · ${upload.notarizationType}`,
				documentFileId: fileObjectId,
			})

			if (!project.doconchainProjectUuid) {
				throw new Error("DocOnChain project was not created. Use Retry to try again.")
			}

			applyProjectSuccess(project.id)
		} catch (e) {
			const { message, code, projectId } = getQuicksignErrorDetails(
				e,
				"Could not create the DocOnChain project."
			)
			patch({
				isLoading: false,
				error: message,
				errorCode: code,
				...(projectId
					? {
							projectId,
							projectRef: formatQuicksignProjectLabel(projectId),
						}
					: {}),
			})
		}
	}

	async function handleRetryProject() {
		const projectId = state.projectId
		if (!projectId) {
			patch({ error: "No project to retry. Upload the document again." })
			return
		}

		patch({ isLoading: true, error: null, errorCode: null })

		try {
			const project = await retryDc.mutateAsync(projectId)
			if (!project.doconchainProjectUuid) {
				throw new Error("DocOnChain project was not created. Try again.")
			}
			applyProjectSuccess(project.id)
		} catch (e) {
			const { message, code } = getQuicksignErrorDetails(e, "Retry failed.")
			patch({ isLoading: false, error: message, errorCode: code })
		}
	}

	function handleRecreateProject() {
		setState({
			...createInitialQuickSignState(),
			fixtureFailure: state.fixtureFailure,
		})
	}

	async function handleAddSigner() {
		const { signer, projectId } = state
		if (!projectId) return
		if (!signer.email.trim() || !signer.firstName.trim() || !signer.lastName.trim()) return

		patch({ isLoading: true, error: null, errorCode: null })

		try {
			await addSigner.mutateAsync({
				id: projectId,
				email: signer.email.trim(),
				firstName: signer.firstName.trim(),
				lastName: signer.lastName.trim(),
			})
			patch({ isLoading: false, signerAdded: true, step: "plot_fields", error: null })
			toast.success("Signer added to the DocOnChain project. Continue to plot signature fields.")
		} catch (e) {
			const { message, code } = getQuicksignErrorDetails(e, "Failed to add signer.")
			patch({ isLoading: false, error: message, errorCode: code })
		}
	}

	async function handleCreateMeeting() {
		const projectId = state.projectId
		if (!projectId) return

		patch({ isLoading: true, error: null, errorCode: null })

		try {
			const result = await finalizeMeeting.mutateAsync({
				id: projectId,
				scheduledAt: buildScheduledAtIso(state.meeting.date, state.meeting.time),
				title: state.upload.fileName.trim() || undefined,
				notarizationType: state.upload.notarizationType,
				sessionMode: state.ienFromReview ? "in_person" : "hybrid",
				notes: state.meeting.notes.trim() || undefined,
			})

			patch({
				isLoading: false,
				meetingCreated: true,
				appointmentId: result.appointmentId,
				clientJoinLink: result.clientJoinUrl,
				enpJoinLink: result.enpJoinUrl,
				signDocumentUrl: result.signDocumentUrl,
				enpSignDocumentUrl: result.enpSignDocumentUrl,
				principalSignerStatus: result.principalSignerStatus,
				signingComplete: result.signingComplete,
				registrySynced: result.registrySynced,
				error: null,
				errorCode: null,
			})
			toast.success(
				state.ienFromReview
					? "Signing links sent. Complete in-person signatures with the principal."
					: "Session created. An invite was sent to the signer."
			)
		} catch (e) {
			const { message, code } = getQuicksignErrorDetails(e, "Could not create the meeting.")
			const displayMessage =
				code === "SIGNER_NOT_REGISTERED"
					? "The signer email must match a registered client account. Ask them to sign up with the same Gmail you added, then try again."
					: message
			patch({ isLoading: false, error: displayMessage, errorCode: code })
		}
	}

	async function handleContinueReviewQueue() {
		if (!state.reviewQueue) return
		patch({ isLoading: true, error: null, errorCode: null })
		try {
			const result = await advanceReviewQuicksign.mutateAsync(state.reviewQueue.reviewRequestId)
			if (!result.quicksign) {
				clearReviewQuicksignBootstrap()
				clearPersistedQuicksignSession()
				toast.success("All documents from this review are fully signed.")
				setState({
					...createInitialQuickSignState(),
					fixtureFailure: state.fixtureFailure,
				})
				return
			}
			saveReviewQuicksignBootstrap({ ...result.quicksign, fromReview: true })
			clearPersistedQuicksignSession()
			const bootstrap = result.quicksign
			setState({
				...createInitialQuickSignState(),
				fixtureFailure: state.fixtureFailure,
				step: "add_signer",
				projectId: bootstrap.quicksignProjectId,
				projectRef: formatQuicksignProjectLabel(bootstrap.quicksignProjectId),
				documentFileId: bootstrap.documentFileId,
				upload: {
					file: null,
					fileName: bootstrap.documentTitle,
					notarizationType: bootstrap.notarizationType,
				},
				signer: signerFromReviewBootstrap({ ...bootstrap, fromReview: true }),
				reviewQueue: bootstrap.queue,
				ienFromReview: true,
			})
			toast.success(
				`Document ${bootstrap.queue.currentIndex} of ${bootstrap.queue.totalDocuments} — add signer and plot fields.`
			)
		} catch (e) {
			patch({
				isLoading: false,
				error: e instanceof Error ? e.message : "Could not load the next document.",
			})
		}
	}

	function handleStartAnother() {
		clearPersistedQuicksignSession()
		clearReviewQuicksignBootstrap()
		setState({
			...createInitialQuickSignState(),
			fixtureFailure: state.fixtureFailure,
		})
	}

	function handleStartNewQuicksign() {
		handleStartAnother()
		toast.info("QuickSign reset. Upload a new document to begin.")
	}

	const hasQuicksignProgress =
		state.projectId !== null ||
		state.step !== "upload" ||
		state.upload.file !== null ||
		state.meetingCreated

	const stepIndex = WIZARD_STEPS.findIndex(s => s.key === state.step)
	const apiBase = env.NEXT_PUBLIC_API_BASE_URL.replace(/\/$/, "")

	return (
		<div className="space-y-4">
			{/* Dev fixture controls — hidden in production builds if desired later */}
			<Card className="border-dashed border-amber-500/40 bg-amber-50/30 dark:bg-amber-950/10">
				<CardContent className="py-3">
					<div className="flex flex-wrap items-end gap-4">
						<div className="flex items-center gap-2">
							<Badge
								variant="outline"
								className="border-amber-500/40 text-amber-700 dark:text-amber-400"
							>
								Fixture
							</Badge>
							<span className="text-xs font-medium">Failure Scenario</span>
						</div>
						<Select
							value={state.fixtureFailure}
							onValueChange={v => patch({ fixtureFailure: v as FixtureFailure })}
						>
							<SelectTrigger className="w-56">
								<SelectValue />
							</SelectTrigger>
							<SelectContent>
								{FIXTURE_FAILURE_OPTIONS.map(o => (
									<SelectItem key={o.value} value={o.value}>
										{o.label}
									</SelectItem>
								))}
							</SelectContent>
						</Select>
						<Button variant="outline" size="sm" onClick={handleStartAnother}>
							Reset
						</Button>
						<Button
							variant="outline"
							size="sm"
							className="ml-auto"
							onClick={handleStartNewQuicksign}
							disabled={state.isLoading || !hasQuicksignProgress}
						>
							Start New Quick Sign
						</Button>
					</div>
				</CardContent>
			</Card>

			{!sessionReady ? (
				<Card className="mx-auto max-w-lg">
					<CardContent className="text-muted-foreground py-8 text-center text-sm">
						Restoring your QuickSign session…
					</CardContent>
				</Card>
			) : null}

			<div className="flex min-h-[60vh] w-full flex-col items-center justify-center gap-6">
				{sessionReady && state.reviewQueue && state.ienFromReview && (
					<p className="text-muted-foreground max-w-lg text-center text-sm">
						From document review — document {state.reviewQueue.currentIndex} of{" "}
						{state.reviewQueue.totalDocuments}
					</p>
				)}

				{sessionReady && !state.meetingCreated && (
					<nav aria-label="Wizard progress" className="flex w-full max-w-3xl items-center gap-2">
						{WIZARD_STEPS.map((ws, i) => {
							const isCurrent = ws.key === state.step
							const isCompleted = i < stepIndex
							return (
								<React.Fragment key={ws.key}>
									{i > 0 && (
										<div className={`h-px flex-1 ${isCompleted ? "bg-primary" : "bg-border"}`} />
									)}
									<div className="flex items-center gap-1.5">
										<span
											className={`flex size-6 items-center justify-center rounded-full text-xs font-medium ${
												isCompleted
													? "bg-primary text-primary-foreground"
													: isCurrent
														? "bg-primary/10 text-primary ring-primary ring-1"
														: "bg-muted text-muted-foreground"
											}`}
										>
											{isCompleted ? "✓" : ws.number}
										</span>
										<span
											className={`hidden text-xs sm:inline ${isCurrent ? "font-medium" : "text-muted-foreground"}`}
										>
											{ws.label}
										</span>
									</div>
								</React.Fragment>
							)
						})}
					</nav>
				)}

				{sessionReady && state.step === "upload" && (
					<StepUpload
						upload={state.upload}
						isLoading={state.isLoading}
						error={state.error}
						errorCode={state.errorCode}
						onUpdate={u => patch({ upload: { ...state.upload, ...u } })}
						onSubmit={handleUploadSubmit}
						onRetry={handleRetryProject}
						onRecreate={handleRecreateProject}
						canRetryWithoutReupload={Boolean(state.projectId && state.documentFileId)}
					/>
				)}

				{sessionReady && state.step === "add_signer" && (
					<StepAddSigner
						signer={state.signer}
						projectRef={state.projectRef ?? ""}
						isLoading={state.isLoading}
						error={state.error}
						onUpdate={s => patch({ signer: { ...state.signer, ...s } })}
						onSubmit={handleAddSigner}
						onBack={
							state.ienFromReview
								? undefined
								: () => patch({ step: "upload" as WizardStep })
						}
					/>
				)}

				{sessionReady && state.step === "plot_fields" && (
					<StepPlotFields
						projectRef={state.projectRef ?? ""}
						plotterOpened={plotting.plotterOpened || state.plotFields.plotterOpened}
						isOpeningPlotter={plotting.isOpeningPlotter}
						isConfirmingPlot={plotting.isConfirmingPlot}
						error={state.error}
						onOpenPlotter={() => void plotting.openPlotter()}
						onBack={() => patch({ step: "add_signer" as WizardStep })}
					/>
				)}

				{sessionReady && state.step === "create_meeting" && (
					<StepCreateMeeting
						meeting={state.meeting}
						isLoading={state.isLoading || finalizeMeeting.isPending}
						error={state.error}
						meetingCreated={state.meetingCreated}
						clientJoinLink={state.clientJoinLink}
						enpJoinLink={state.enpJoinLink}
						signDocumentUrl={state.signDocumentUrl}
						enpSignDocumentUrl={state.enpSignDocumentUrl}
						principalSignerStatus={state.principalSignerStatus}
						quicksignProjectId={state.projectId}
						appointmentId={state.appointmentId}
						documentFileId={state.documentFileId}
						documentTitle={state.upload.fileName.trim()}
						signingComplete={state.signingComplete}
						registrySynced={state.registrySynced}
						signerEmail={state.signer.email.trim()}
						projectRef={state.projectRef ?? ""}
						onUpdate={m => patch({ meeting: { ...state.meeting, ...m } })}
						onSubmit={() => void handleCreateMeeting()}
						onStartAnother={handleStartAnother}
						onBack={() => patch({ step: "plot_fields" as WizardStep })}
						ienFromReview={state.ienFromReview}
						reviewQueue={state.reviewQueue}
						onContinueReviewQueue={() => void handleContinueReviewQueue()}
						isAdvancingReview={advanceReviewQuicksign.isPending}
						notarizationType={state.upload.notarizationType}
					/>
				)}
			</div>

			<PlotConfirmDialog
				open={plotting.plotConfirmOpen}
				onOpenChange={plotting.setPlotConfirmOpen}
				documentName={plotting.plotConfirmDocumentName ?? state.upload.fileName}
				isConfirming={plotting.isConfirmingPlot}
				onConfirm={() => void plotting.confirmPlotDone()}
			/>
		</div>
	)
}
