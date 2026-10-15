"use client"

import * as React from "react"
import type { Route } from "next"
import { useRouter } from "next/navigation"
import { useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import { witnessAttestationApplies, type QuicksignProject, type UserProfile } from "@repo/contracts"

import { PageHeader } from "@/core/components/page-header"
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
import { orpc } from "@/services/orpc/client"
import { useAuthProfileMeQuery } from "@/features/dashboard/api/dashboard.hooks"
import {
	useAdvanceDocumentReviewQuicksignMutation,
	useDocumentReviewRequestsQuery,
} from "@/features/document-review/api/document-review.hooks"
import { findReviewQuicksignQueueForProject } from "@/features/document-review/lib/find-review-quicksign-queue"
import {
	clearReviewQuicksignBootstrap,
	loadReviewQuicksignBootstrap,
	notarizationFromReviewBootstrap,
	saveReviewQuicksignBootstrap,
	signerFromReviewBootstrap,
} from "@/features/document-review/lib/review-quicksign-bootstrap"

import {
	useCreateQuicksignProjectMutation,
	useFinalizeQuicksignMutation,
	useQuicksignProjectQuery,
	useQuicksignProjectsQuery,
	useRetryQuicksignDcProjectMutation,
	useSetQuicksignSigningModeMutation,
	useSetQuicksignWitnessesMutation,
} from "../api/quicksign.hooks"
import { buildScheduledAtIso } from "../lib/build-meeting-schedule"
import { switchSigningMode, validateSigningDetails } from "../lib/document-signing-details"
import {
	createInitialQuickSignState,
	FIXTURE_FAILURE_OPTIONS,
	supportsPreSignedNotarization,
	wizardStepsForFlow,
	type FixtureFailure,
	type NotarizationType,
	type QuickSignState,
	type WitnessPayload,
	type WizardStep,
} from "../lib/fixtures"
import { exitIenSession } from "../lib/ien-session-exit"
import { validateNotarizationRequestDetails } from "../lib/notarization-request-details"
import { formatQuicksignProjectLabel, getQuicksignErrorDetails } from "../lib/quicksign-error"
import { resolveQuickSignPageMode, type QuickSignPageMode } from "../lib/quicksign-page-mode"
import {
	buildQuickSignStateFromProject,
	clearPersistedQuicksignSession,
	coerceIenReviewUiStep,
	isIenQuicksignSessionPending,
	loadPersistedQuicksignSession,
	mergeQuickSignStateFromProject,
	persistedSessionIsIenFromReview,
	pickResumableProject,
	resolveIenReviewWizardStep,
	savePersistedQuicksignSession,
} from "../lib/quicksign-session"
import { uploadQuicksignOriginalFile } from "../lib/upload-quicksign-file"
import { DocumentSigningDetailsStep } from "./document-signing-details-step"
import { NotarizationRequestDetailsStep } from "./notarization-request-details-step"
import { StepAssignSigner } from "./step-assign-signer"
import { StepCreateMeeting } from "./step-create-meeting"
import { StepPlotFields } from "./step-plot-fields"
import { StepSelectTypes } from "./step-select-types"
import { StepUpload } from "./step-upload"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
const api = orpc as any

export function QuickSignContent({ mode = "standalone" }: { mode?: QuickSignPageMode }) {
	const router = useRouter()
	const queryClient = useQueryClient()
	const ienSessionMode = mode === "ien-session"
	const [state, setState] = React.useState<QuickSignState>(createInitialQuickSignState)
	const [sessionReady, setSessionReady] = React.useState(false)
	/** Avoid QuickSign chrome flash while restoring an IEN session from appointments / review. */
	const [pendingIenChrome, setPendingIenChrome] = React.useState(false)
	const profileQ = useAuthProfileMeQuery()
	const profile = profileQ.data as UserProfile | undefined
	const subOrgId = profile?.subOrgId ?? null
	const projectsQ = useQuicksignProjectsQuery()
	const reviewListQ = useDocumentReviewRequestsQuery()
	const activeProjectQ = useQuicksignProjectQuery(state.projectId, {
		enabled: sessionReady && Boolean(state.projectId),
	})

	React.useEffect(() => {
		setPendingIenChrome(
			ienSessionMode || Boolean(loadReviewQuicksignBootstrap()) || isIenQuicksignSessionPending()
		)
	}, [ienSessionMode])

	const createProject = useCreateQuicksignProjectMutation()
	const retryDc = useRetryQuicksignDcProjectMutation()
	const finalizeMeeting = useFinalizeQuicksignMutation()
	const setWitnesses = useSetQuicksignWitnessesMutation()
	const setSigningMode = useSetQuicksignSigningModeMutation(state.projectId)
	const advanceReviewQuicksign = useAdvanceDocumentReviewQuicksignMutation()

	React.useEffect(() => {
		// Do not block restore on the review list — IEN branding / bootstrap can proceed from
		// sessionStorage, and review queue metadata merges when the list arrives.
		if (sessionReady || projectsQ.isPending) return

		const reviewBootstrap = loadReviewQuicksignBootstrap()
		const persisted = loadPersistedQuicksignSession()
		const projects = (projectsQ.data as QuicksignProject[] | undefined) ?? []
		const resumable = pickResumableProject(projects, persisted)
		const reviews = reviewListQ.data ?? []

		if (resumable && (!reviewBootstrap || resumable.id === reviewBootstrap.quicksignProjectId)) {
			const queueFromReviews = findReviewQuicksignQueueForProject(reviews, resumable.id)
			const reviewQueue =
				(persisted?.projectId === resumable.id ? persisted.reviewQueue : null) ??
				queueFromReviews ??
				reviewBootstrap?.queue ??
				null
			const ienFromReview = Boolean(
				reviewBootstrap ||
				queueFromReviews ||
				(persisted?.projectId === resumable.id && persistedSessionIsIenFromReview(persisted))
			)

			setState(prev => {
				const fromProject = buildQuickSignStateFromProject(
					resumable,
					persisted,
					persisted?.fixtureFailure ?? prev.fixtureFailure,
					{ ienFromReview, reviewQueue }
				)
				if (!reviewBootstrap) return fromProject
				const bootstrapSigningMode = reviewBootstrap.signingMode ?? fromProject.signingMode
				return {
					...fromProject,
					step: resolveIenReviewWizardStep(resumable, bootstrapSigningMode, {
						liveIenFromReview: ienFromReview && bootstrapSigningMode === "live",
						multiDocReview: Boolean(reviewQueue && reviewQueue.totalDocuments > 1),
						persisted,
					}),
					reviewQueue: reviewQueue ?? reviewBootstrap.queue,
					ienFromReview: true,
					signingMode: bootstrapSigningMode,
					signer: persisted?.signer?.email
						? fromProject.signer
						: signerFromReviewBootstrap(reviewBootstrap),
				}
			})
		} else if (reviewBootstrap) {
			const bootstrapSigningMode = reviewBootstrap.signingMode ?? "live"
			setState(prev => ({
				...createInitialQuickSignState(),
				fixtureFailure: prev.fixtureFailure,
				step: "plot_fields",
				projectId: reviewBootstrap.quicksignProjectId,
				projectRef: formatQuicksignProjectLabel(reviewBootstrap.quicksignProjectId),
				documentFileId: reviewBootstrap.documentFileId,
				signingMode: bootstrapSigningMode,
				sessionMode: "in_person",
				upload: {
					file: null,
					fileName: reviewBootstrap.documentTitle,
					notarizationType: notarizationFromReviewBootstrap(reviewBootstrap),
				},
				signer: signerFromReviewBootstrap(reviewBootstrap),
				signerAdded: true,
				reviewQueue: reviewBootstrap.queue,
				ienFromReview: true,
			}))
		} else if (persisted) {
			setState(prev => {
				const initial = createInitialQuickSignState()
				const ienFromReview = persistedSessionIsIenFromReview(persisted)
				const signingMode = persisted.signingMode ?? initial.signingMode
				const restoredStep = (persisted.step as WizardStep | undefined) ?? initial.step
				return {
					...initial,
					fixtureFailure: persisted.fixtureFailure ?? prev.fixtureFailure,
					step: ienFromReview ? coerceIenReviewUiStep(restoredStep, signingMode) : restoredStep,
					projectId: persisted.projectId ?? null,
					documentFileId: persisted.documentFileId ?? null,
					signingMode,
					sessionMode: persisted.sessionMode ?? initial.sessionMode,
					signer: persisted.signer ?? initial.signer,
					documentTypeIds: persisted.documentTypeIds ?? initial.documentTypeIds,
					upload: {
						...initial.upload,
						fileName: persisted.upload?.fileName ?? initial.upload.fileName,
						notarizationType: persisted.upload?.notarizationType ?? initial.upload.notarizationType,
					},
					meeting: persisted.meeting ?? initial.meeting,
					documentSigningDetails:
						persisted.documentSigningDetails ?? initial.documentSigningDetails,
					notarizationRequest: persisted.notarizationRequest ?? initial.notarizationRequest,
					reviewQueue: persisted.reviewQueue ?? null,
					ienFromReview,
					witnesses: persisted.witnesses ?? initial.witnesses,
				}
			})
		}
		setSessionReady(true)
	}, [projectsQ.isPending, projectsQ.data, reviewListQ.data, sessionReady])

	React.useEffect(() => {
		if (
			!resolveQuickSignPageMode({
				mode,
				sessionReady,
				ienFromReview: state.ienFromReview,
				pendingIenChrome,
			}).shouldRedirectToAppointments
		) {
			return
		}
		clearReviewQuicksignBootstrap()
		clearPersistedQuicksignSession()
		router.push("/appointments" as Route)
	}, [mode, pendingIenChrome, router, sessionReady, state.ienFromReview])

	React.useEffect(() => {
		if (!sessionReady || !state.projectId) return
		savePersistedQuicksignSession(state)
	}, [sessionReady, state])

	React.useEffect(() => {
		if (!sessionReady || !state.projectId) return
		const reviews = reviewListQ.data
		if (!reviews?.length) return

		const queue = findReviewQuicksignQueueForProject(reviews, state.projectId)
		if (!queue) return

		setState(prev => {
			if (
				prev.reviewQueue?.reviewRequestId === queue.reviewRequestId &&
				prev.reviewQueue.currentIndex === queue.currentIndex &&
				prev.reviewQueue.hasMore === queue.hasMore &&
				prev.reviewQueue.completedCount === queue.completedCount
			) {
				return prev
			}
			return {
				...prev,
				reviewQueue: queue,
				ienFromReview: true,
			}
		})
	}, [sessionReady, state.projectId, reviewListQ.data])

	React.useEffect(() => {
		if (!sessionReady || !state.ienFromReview) return
		if (
			state.step === "upload" ||
			state.step === "select_types" ||
			state.step === "assign_signer"
		) {
			patch({ step: coerceIenReviewUiStep(state.step, state.signingMode) })
			return
		}
		if (!state.projectId || !state.documentFileId || !state.signerAdded) return
		if (state.signingMode === "pre_signed") return

		const project = activeProjectQ.data as QuicksignProject | undefined
		// Live IEN: keep the plot panel even after plotCompletedAt (send/sign stays on that step).
		if (project?.plotCompletedAt) {
			// Wait until review queue metadata loads so live IEN is not mis-routed to create_meeting.
			if (state.projectId && !state.reviewQueue && reviewListQ.isPending) {
				return
			}
			if (state.step === "create_meeting") {
				patch({ step: "plot_fields" })
			}
		}
	}, [
		activeProjectQ.data,
		sessionReady,
		state.documentFileId,
		state.ienFromReview,
		state.projectId,
		state.signerAdded,
		state.signingMode,
		state.step,
		state.reviewQueue,
		reviewListQ.isPending,
	])

	React.useEffect(() => {
		const project = activeProjectQ.data as QuicksignProject | undefined
		if (!sessionReady || !project || project.id !== state.projectId) return
		const persisted = loadPersistedQuicksignSession()
		setState(prev => mergeQuickSignStateFromProject(prev, project, persisted))
	}, [activeProjectQ.data, sessionReady, state.projectId])

	React.useEffect(() => {
		if (
			state.signingMode !== "pre_signed" ||
			supportsPreSignedNotarization(state.upload.notarizationType)
		) {
			return
		}
		patch({
			signingMode: "live",
			documentSigningDetails: switchSigningMode(state.documentSigningDetails, "live"),
		})
		if (state.projectId) {
			void setSigningMode.mutateAsync("live")
		}
	}, [state.signingMode, state.upload.notarizationType, state.projectId, setSigningMode])

	function patch(updates: Partial<QuickSignState>) {
		setState(prev => ({ ...prev, ...updates }))
	}

	function isWitnessComplete(witness: WitnessPayload): boolean {
		return (
			witness.firstName.trim().length > 0 &&
			witness.lastName.trim().length > 0 &&
			/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(witness.email.trim())
		)
	}

	function normalizedWitnesses(witnesses: WitnessPayload[]) {
		return witnesses.filter(isWitnessComplete)
	}

	function witnessesValid(witnesses: WitnessPayload[]) {
		return witnesses.every(witness => {
			const anyFilled = witness.email.trim() || witness.firstName.trim() || witness.lastName.trim()
			return !anyFilled || isWitnessComplete(witness)
		})
	}

	function applyProjectSuccess(projectId: string) {
		const projectRef = formatQuicksignProjectLabel(projectId)
		const nextStep: WizardStep = state.ienFromReview ? "plot_fields" : "select_types"
		patch({
			isLoading: false,
			error: null,
			errorCode: null,
			projectId,
			projectRef,
			signerAdded: true,
			step: nextStep,
		})
		toast.success(`Signing project ${projectRef} created. Continue to the next step.`)
	}

	async function handleUploadSubmit() {
		const { upload } = state
		if (!upload.file) return
		if (!subOrgId) {
			patch({
				error: "Your profile is missing an organization context. Complete ENP setup and try again.",
			})
			return
		}

		patch({ isLoading: true, error: null, errorCode: null })

		try {
			const title =
				upload.fileName.trim() || upload.file.name.replace(/\.pdf$/i, "").trim() || upload.file.name
			const { fileObjectId } = await uploadQuicksignOriginalFile({
				file: upload.file,
				subOrgId,
			})
			patch({
				documentFileId: fileObjectId,
				upload: {
					...state.upload,
					fileName: title,
				},
			})
			const project = await createProject.mutateAsync({
				title,
				description: `QuickSign · ${upload.notarizationType}`,
				documentFileId: fileObjectId,
				signingMode: state.signingMode,
				signer: {
					email: state.signer.email.trim(),
					firstName: state.signer.firstName.trim(),
					lastName: state.signer.lastName.trim(),
				},
				witnesses: normalizedWitnesses(state.witnesses),
				enpDocumentTypeIds: state.documentTypeIds,
				documentSigningDetails: state.documentSigningDetails,
				purposeOfNotarization: state.notarizationRequest.purposeOfNotarization.trim() || undefined,
				documentType: state.notarizationRequest.documentType.trim() || undefined,
			})

			if (!project.doconchainProjectUuid) {
				throw new Error("Signing project was not created. Try again.")
			}

			patch({
				documentFileId: fileObjectId,
				upload: {
					...state.upload,
					file: null,
					fileName: title,
				},
			})
			applyProjectSuccess(project.id)
		} catch (e) {
			const { message, code, projectId } = getQuicksignErrorDetails(
				e,
				"Could not create the signing project."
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
		if (!state.documentFileId && !state.projectId) {
			patch({ error: "No project to retry. Upload the document again." })
			return
		}

		patch({ isLoading: true, error: null, errorCode: null })

		try {
			const project = state.documentFileId
				? await createProject.mutateAsync({
						title: state.upload.fileName.trim(),
						description: `QuickSign · ${state.upload.notarizationType}`,
						documentFileId: state.documentFileId,
						signingMode: state.signingMode,
						signer: {
							email: state.signer.email.trim(),
							firstName: state.signer.firstName.trim(),
							lastName: state.signer.lastName.trim(),
						},
						witnesses: normalizedWitnesses(state.witnesses),
						enpDocumentTypeIds: state.documentTypeIds,
						documentSigningDetails: state.documentSigningDetails,
						purposeOfNotarization:
							state.notarizationRequest.purposeOfNotarization.trim() || undefined,
						documentType: state.notarizationRequest.documentType.trim() || undefined,
					})
				: await retryDc.mutateAsync(state.projectId!)
			if (!project.doconchainProjectUuid) {
				throw new Error("Signing project was not created. Try again.")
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
				sessionMode: state.ienFromReview ? "in_person" : state.sessionMode,
				notes: state.meeting.notes.trim() || undefined,
			})

			patch({
				isLoading: false,
				meetingCreated: true,
				appointmentId: result.appointmentId,
				documentFileId: result.documentFileId,
				sessionMode: state.ienFromReview ? "in_person" : state.sessionMode,
				clientJoinLink: result.clientJoinUrl,
				enpJoinLink: result.enpJoinUrl,
				signDocumentUrl: result.signDocumentUrl,
				enpSignDocumentUrl: result.enpSignDocumentUrl,
				principalSignerStatus: result.principalSignerStatus,
				signingComplete: state.signingMode === "pre_signed" ? false : result.signingComplete,
				registrySynced: result.registrySynced,
				error: null,
				errorCode: null,
			})
			void queryClient.invalidateQueries({ queryKey: api.session.key() })
			void queryClient.invalidateQueries({ queryKey: api.quicksign.key() })
			toast.success(
				state.signingMode === "pre_signed"
					? "Session created. Sign as notary to seal the document."
					: state.ienFromReview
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
			const bootstrapSigningMode = bootstrap.signingMode ?? "live"
			const isPreSignedReview = bootstrapSigningMode === "pre_signed"
			setState({
				...createInitialQuickSignState(),
				fixtureFailure: state.fixtureFailure,
				step: "plot_fields",
				projectId: bootstrap.quicksignProjectId,
				projectRef: formatQuicksignProjectLabel(bootstrap.quicksignProjectId),
				documentFileId: bootstrap.documentFileId,
				signingMode: bootstrapSigningMode,
				upload: {
					file: null,
					fileName: bootstrap.documentTitle,
					notarizationType: bootstrap.notarizationType,
				},
				signer: signerFromReviewBootstrap({ ...bootstrap, fromReview: true }),
				witnesses: [],
				signerAdded: true,
				reviewQueue: bootstrap.queue,
				ienFromReview: true,
			})
			toast.success(
				isPreSignedReview
					? `Document ${bootstrap.queue.currentIndex} of ${bootstrap.queue.totalDocuments} — plot notary fields, then sign and seal.`
					: `Document ${bootstrap.queue.currentIndex} of ${bootstrap.queue.totalDocuments} — add witnesses if required, then plot signatures.`
			)
			void queryClient.invalidateQueries({ queryKey: api.session.key() })
			void queryClient.invalidateQueries({ queryKey: api.quicksign.key() })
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

	function handleExitIenSession() {
		exitIenSession({
			reviewRequestId: state.reviewQueue?.reviewRequestId,
			navigate: href => router.push(href as Route),
		})
	}

	function handleStartNewQuicksign() {
		handleStartAnother()
		toast.info("QuickSign reset. Upload a new document to begin.")
	}

	function handleNotarizationTypeChange(notarizationType: NotarizationType) {
		const nextSigningMode = supportsPreSignedNotarization(notarizationType)
			? state.signingMode
			: "live"
		patch({
			upload: { ...state.upload, notarizationType },
			signingMode: nextSigningMode,
			witnesses: witnessAttestationApplies(notarizationType) ? state.witnesses : [],
		})
		if (state.projectId && nextSigningMode !== state.signingMode) {
			void setSigningMode.mutateAsync(nextSigningMode)
		}
	}

	function handleSessionModeChange(sessionMode: QuickSignState["sessionMode"]) {
		patch({ sessionMode })
	}

	function handleSigningDetailsChange(
		documentSigningDetails: QuickSignState["documentSigningDetails"]
	) {
		patch({
			documentSigningDetails,
			signingMode: documentSigningDetails.mode,
		})
	}

	function handleNotarizationRequestChange(
		notarizationRequest: QuickSignState["notarizationRequest"]
	) {
		const scheduled = notarizationRequest.scheduledNotarizationAt
		patch({ notarizationRequest })
		if (scheduled.length >= 16) {
			patch({
				meeting: {
					...state.meeting,
					date: scheduled.slice(0, 10),
					time: scheduled.slice(11, 16),
				},
			})
		}
	}

	const hasQuicksignProgress =
		state.projectId !== null ||
		(state.step !== "assign_signer" && state.step !== "plot_fields") ||
		state.upload.file !== null ||
		state.documentTypeIds.length > 0 ||
		state.meetingCreated

	const liveIenPlotPanel = Boolean(state.ienFromReview && state.signingMode === "live")
	const wizardSteps = wizardStepsForFlow(state.ienFromReview, state.signingMode)
	const stepIndex = wizardSteps.findIndex(s => s.key === state.step)
	const principalReady = state.ienFromReview
		? /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(state.signer.email.trim())
		: state.signer.firstName.trim().length > 0 &&
			state.signer.lastName.trim().length > 0 &&
			/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(state.signer.email.trim())
	const signerComplete =
		principalReady && (liveIenPlotPanel ? true : witnessesValid(state.witnesses))
	const signingDetailsValid = validateSigningDetails(state.documentSigningDetails).valid
	const notarizationRequestValid = validateNotarizationRequestDetails(
		state.notarizationRequest
	).valid
	const canGoNext =
		state.step === "assign_signer"
			? signerComplete
			: state.step === "select_types"
				? state.documentTypeIds.length > 0
				: state.step === "upload"
					? Boolean(state.projectId && state.documentFileId)
					: state.step === "signing_details"
						? Boolean(state.projectId && state.documentFileId && signingDetailsValid)
						: state.step === "notarization_details"
							? notarizationRequestValid
							: false
	const canCreateProjectFromUpload =
		state.step === "upload" &&
		!state.projectId &&
		!state.documentFileId &&
		state.upload.file !== null &&
		!state.isLoading
	const uploadPrimaryLabel =
		state.projectId && state.documentFileId
			? "Continue"
			: state.isLoading
				? "Creating…"
				: "Create Project"

	function goBack() {
		if (state.ienFromReview) {
			if (state.step === "create_meeting") {
				patch({
					step: "plot_fields",
				})
			}
			return
		}
		if (state.step === "select_types") patch({ step: "assign_signer" })
		if (state.step === "upload") patch({ step: "select_types" })
		if (state.step === "signing_details") patch({ step: "upload" })
		if (state.step === "notarization_details") patch({ step: "signing_details" })
		if (state.step === "create_meeting") {
			patch({
				step: state.projectId && state.documentFileId ? "notarization_details" : "select_types",
			})
		}
	}

	function assignSignerBlockedReason(): string {
		if (!principalReady) {
			return state.ienFromReview
				? "Principal email from document review is missing. Reload the page or return to document review."
				: "Enter the principal signer's full name and email."
		}
		if (!liveIenPlotPanel && !witnessesValid(state.witnesses)) {
			return "Complete every witness field (name and email) or remove the witness row."
		}
		return "Complete the required fields before continuing."
	}

	async function goNext() {
		if (!canGoNext) {
			if (state.step === "assign_signer") {
				toast.error(assignSignerBlockedReason())
			}
			return
		}
		if (state.step === "assign_signer") {
			const nextStep: WizardStep = state.ienFromReview ? "plot_fields" : "select_types"
			if (state.projectId && !liveIenPlotPanel) {
				patch({ isLoading: true, error: null, errorCode: null })
				try {
					await setWitnesses.mutateAsync({
						id: state.projectId,
						witnesses: normalizedWitnesses(state.witnesses),
					})
					patch({
						step: nextStep,
						isLoading: false,
						error: null,
						errorCode: null,
					})
				} catch (e) {
					const { message, code } = getQuicksignErrorDetails(e, "Could not save witnesses.")
					patch({ isLoading: false, error: message, errorCode: code })
					toast.error(message)
				}
				return
			}
			patch({ step: nextStep, error: null, errorCode: null })
			return
		}
		if (state.step === "select_types") patch({ step: "upload", error: null, errorCode: null })
		if (state.step === "upload") patch({ step: "signing_details", error: null, errorCode: null })
		if (state.step === "signing_details") {
			if (state.projectId && state.documentSigningDetails.mode !== state.signingMode) {
				patch({ isLoading: true })
				try {
					await setSigningMode.mutateAsync(state.documentSigningDetails.mode)
				} catch (e) {
					patch({
						isLoading: false,
						error: e instanceof Error ? e.message : "Could not save signing mode.",
					})
					return
				}
				patch({ isLoading: false })
			}
			patch({ step: "notarization_details", error: null, errorCode: null })
		}
		if (state.step === "notarization_details")
			patch({ step: "create_meeting", error: null, errorCode: null })
	}

	function handleFooterPrimary() {
		if (state.step === "upload") {
			if (state.projectId && state.documentFileId) {
				patch({ step: "create_meeting", error: null, errorCode: null })
				return
			}
			void handleUploadSubmit()
			return
		}
		void goNext()
	}

	const plotCompletedAt =
		(activeProjectQ.data as QuicksignProject | undefined)?.plotCompletedAt ?? null

	const pageMode = resolveQuickSignPageMode({
		mode,
		sessionReady,
		ienFromReview: state.ienFromReview,
		pendingIenChrome,
	})
	const { showAsIenSession, showStandaloneWizard } = pageMode

	return (
		<div className="space-y-4">
			<PageHeader title={pageMode.title} description={pageMode.description} />

			{showStandaloneWizard && (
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
			)}

			{!sessionReady ? (
				<Card className={showAsIenSession ? "w-full" : "mx-auto max-w-lg"}>
					<CardContent className="text-muted-foreground py-8 text-center text-sm">
						{pageMode.restoringLabel}
					</CardContent>
				</Card>
			) : null}

			<div
				className={
					showAsIenSession
						? "flex w-full flex-col items-stretch justify-start gap-6"
						: "flex w-full flex-col items-center justify-start gap-6"
				}
			>
				{sessionReady && state.reviewQueue && state.reviewQueue.totalDocuments > 1 && (
					<p
						className={
							showAsIenSession
								? "text-muted-foreground text-sm"
								: "text-muted-foreground mx-auto max-w-2xl text-center text-sm"
						}
					>
						{state.ienFromReview ? "From document review — " : ""}
						{state.reviewQueue.totalDocuments} documents
					</p>
				)}

				{sessionReady && !state.meetingCreated && (
					<nav
						aria-label="Wizard progress"
						className={
							showAsIenSession
								? "flex w-full items-center justify-start gap-2"
								: "mx-auto flex w-full max-w-3xl items-center justify-center gap-2"
						}
					>
						{wizardSteps.map((ws, i) => {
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

				{sessionReady && state.step === "plot_fields" && state.projectId && (
					<StepPlotFields
						projectId={state.projectId}
						projectRef={state.projectRef ?? ""}
						documentTitle={state.upload.fileName.trim()}
						signerEmail={state.signer.email.trim()}
						ienFromReview={state.ienFromReview}
						reviewQueue={state.reviewQueue}
						plotCompletedAt={plotCompletedAt}
						notarizationType={state.upload.notarizationType}
						meeting={state.meeting}
						principal={state.signer}
						signingMode={state.signingMode}
						isLoading={state.isLoading}
						error={state.error}
						onContinue={() => patch({ step: "create_meeting", error: null, errorCode: null })}
						onStartAnother={showAsIenSession ? handleExitIenSession : handleStartAnother}
					/>
				)}

				{sessionReady && showStandaloneWizard && state.step === "assign_signer" && (
					<StepAssignSigner
						signer={state.signer}
						witnesses={state.witnesses}
						notarizationType={state.upload.notarizationType}
						principalLocked={state.ienFromReview}
						reviewDocumentTitle={state.ienFromReview ? state.upload.fileName : undefined}
						reviewDocumentIndex={state.reviewQueue?.currentIndex}
						reviewDocumentTotal={state.reviewQueue?.totalDocuments}
						witnessesOnPlotStep={liveIenPlotPanel}
						signingMode={state.signingMode}
						error={state.error}
						onSignerChange={signer => patch({ signer, error: null, errorCode: null })}
						onWitnessesChange={witnesses => patch({ witnesses, error: null, errorCode: null })}
					/>
				)}

				{sessionReady && showStandaloneWizard && state.step === "select_types" && (
					<StepSelectTypes
						selectedIds={state.documentTypeIds}
						onChange={documentTypeIds => patch({ documentTypeIds, error: null, errorCode: null })}
					/>
				)}

				{sessionReady && showStandaloneWizard && state.step === "upload" && (
					<StepUpload
						upload={state.upload}
						savedDocumentName={
							state.documentFileId ? state.upload.fileName.trim() || "Uploaded document" : null
						}
						hasCreatedProject={Boolean(state.projectId && state.documentFileId)}
						isLoading={state.isLoading}
						error={state.error}
						errorCode={state.errorCode}
						onUpdate={u => patch({ upload: { ...state.upload, ...u } })}
						onRetry={handleRetryProject}
						onRecreate={handleRecreateProject}
						canRetryWithoutReupload={Boolean(state.documentFileId)}
					/>
				)}

				{sessionReady && showStandaloneWizard && state.step === "signing_details" && (
					<DocumentSigningDetailsStep
						value={state.documentSigningDetails}
						onChange={handleSigningDetailsChange}
						disabled={state.isLoading}
						onValidityChange={() => undefined}
					/>
				)}

				{sessionReady && showStandaloneWizard && state.step === "notarization_details" && (
					<NotarizationRequestDetailsStep
						value={state.notarizationRequest}
						notarizationType={state.upload.notarizationType}
						onChange={handleNotarizationRequestChange}
						disabled={state.isLoading}
						onValidityChange={() => undefined}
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
						onUpdate={m => {
							const meeting = { ...state.meeting, ...m }
							patch({ meeting })
							if (meeting.date && meeting.time) {
								patch({
									notarizationRequest: {
										...state.notarizationRequest,
										scheduledNotarizationAt: `${meeting.date}T${meeting.time}`,
									},
								})
							}
						}}
						onSubmit={() => void handleCreateMeeting()}
						onStartAnother={showAsIenSession ? handleExitIenSession : handleStartAnother}
						onBack={() =>
							patch({
								step: state.ienFromReview
									? "plot_fields"
									: state.projectId && state.documentFileId
										? "upload"
										: "select_types",
							})
						}
						ienFromReview={state.ienFromReview}
						reviewQueue={state.reviewQueue}
						onContinueReviewQueue={() => void handleContinueReviewQueue()}
						isAdvancingReview={advanceReviewQuicksign.isPending}
						notarizationType={state.upload.notarizationType}
						onNotarizationTypeChange={handleNotarizationTypeChange}
						signingMode={state.signingMode}
						sessionMode={state.sessionMode}
						onSessionModeChange={handleSessionModeChange}
					/>
				)}

				{sessionReady &&
					!state.ienFromReview &&
					showStandaloneWizard &&
					!state.meetingCreated &&
					(state.step === "assign_signer" ||
						state.step === "select_types" ||
						state.step === "upload" ||
						state.step === "signing_details" ||
						state.step === "notarization_details") && (
						<div className="flex w-full max-w-lg items-center justify-between gap-2">
							<Button
								type="button"
								variant="outline"
								onClick={goBack}
								disabled={state.step === "assign_signer" || state.isLoading}
							>
								Back
							</Button>
							{state.step === "upload" ? (
								<Button
									type="button"
									onClick={handleFooterPrimary}
									disabled={
										state.isLoading ||
										(!canCreateProjectFromUpload &&
											!Boolean(state.projectId && state.documentFileId))
									}
								>
									{uploadPrimaryLabel}
								</Button>
							) : (
								<Button
									type="button"
									onClick={handleFooterPrimary}
									disabled={!canGoNext || state.isLoading}
								>
									{state.isLoading ? "Saving…" : "Continue"}
								</Button>
							)}
						</div>
					)}
			</div>
		</div>
	)
}
