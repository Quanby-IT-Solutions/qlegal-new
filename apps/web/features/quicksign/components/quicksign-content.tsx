"use client"

import * as React from "react"
import { toast } from "sonner"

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
import type { UserProfile } from "@repo/contracts"

import { useAuthProfileMeQuery } from "@/features/dashboard/api/dashboard.hooks"
import { openDoconchainTab } from "@/features/appointments/lib/open-doconchain-plot-window"
import { env } from "@/env"

import {
	useAddQuicksignSignerMutation,
	useCompleteQuicksignPlottingMutation,
	useCreateQuicksignProjectMutation,
	useQuicksignPlotLinkMutation,
	useRetryQuicksignDcProjectMutation,
} from "../api/quicksign.hooks"
import {
	createInitialQuickSignState,
	FIXTURE_FAILURE_OPTIONS,
	WIZARD_STEPS,
	type FixtureFailure,
	type QuickSignState,
	type WizardStep,
} from "../lib/fixtures"
import {
	formatQuicksignProjectLabel,
	getQuicksignErrorDetails,
} from "../lib/quicksign-error"
import { uploadQuicksignOriginalFile } from "../lib/upload-quicksign-file"
import { StepCreateMeeting } from "./step-create-meeting"
import { StepPlotFields } from "./step-plot-fields"
import { StepAddSigner } from "./step-add-signer"
import { StepUpload } from "./step-upload"

export function QuickSignContent() {
	const [state, setState] = React.useState<QuickSignState>(createInitialQuickSignState)
	const profileQ = useAuthProfileMeQuery()
	const profile = profileQ.data as UserProfile | undefined
	const subOrgId = profile?.subOrgId ?? null

	const createProject = useCreateQuicksignProjectMutation()
	const retryDc = useRetryQuicksignDcProjectMutation()
	const addSigner = useAddQuicksignSignerMutation()
	const plotLink = useQuicksignPlotLinkMutation()
	const completePlotting = useCompleteQuicksignPlottingMutation()

	function patch(updates: Partial<QuickSignState>) {
		setState((prev) => ({ ...prev, ...updates }))
	}

	function applyProjectSuccess(projectId: string) {
		patch({
			isLoading: false,
			error: null,
			errorCode: null,
			projectId,
			projectRef: formatQuicksignProjectLabel(projectId),
			step: "add_signer",
		})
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
		} catch (e) {
			const { message, code } = getQuicksignErrorDetails(e, "Failed to add signer.")
			patch({ isLoading: false, error: message, errorCode: code })
		}
	}

	async function handleOpenPlotter() {
		const projectId = state.projectId
		if (!projectId) return

		try {
			const { plotLink: link } = await plotLink.mutateAsync(projectId)
			const tab = openDoconchainTab(link)
			if (!tab) {
				patch({
					error:
						"Could not open the plotter. Allow pop-ups for this site, then try Open Plotter again.",
					errorCode: "DC_POPUP_BLOCKED",
				})
				return
			}
			patch({
				plotFields: { ...state.plotFields, plotterOpened: true },
				error: null,
				errorCode: null,
			})
		} catch (e) {
			const { message, code } = getQuicksignErrorDetails(e, "Could not open the DocOnChain plotter.")
			patch({ error: message, errorCode: code })
			toast.error(message)
		}
	}

	async function handlePlotConfirm() {
		const { plotFields, projectId } = state
		if (!plotFields.confirmed || !plotFields.plotterOpened || !projectId) return

		patch({ isLoading: true, error: null })

		try {
			await completePlotting.mutateAsync(projectId)
			patch({ isLoading: false, step: "create_meeting" })
		} catch (e) {
			const { message, code } = getQuicksignErrorDetails(e, "Could not confirm plotting.")
			patch({ isLoading: false, error: message, errorCode: code })
		}
	}

	function handleCreateMeeting() {
		patch({
			error:
				"Scheduling the QuickSign session requires linking a registered client — coming next. Your DocOnChain project and signers are saved.",
		})
	}

	function handleStartAnother() {
		setState({
			...createInitialQuickSignState(),
			fixtureFailure: state.fixtureFailure,
		})
	}

	const stepIndex = WIZARD_STEPS.findIndex((s) => s.key === state.step)
	const apiBase = env.NEXT_PUBLIC_API_BASE_URL.replace(/\/$/, "")

	return (
		<div className="space-y-4">
			{/* Dev fixture controls — hidden in production builds if desired later */}
			<Card className="border-dashed border-amber-500/40 bg-amber-50/30 dark:bg-amber-950/10">
				<CardContent className="py-3">
					<div className="flex flex-wrap items-end gap-4">
						<div className="flex items-center gap-2">
							<Badge variant="outline" className="border-amber-500/40 text-amber-700 dark:text-amber-400">
								Fixture
							</Badge>
							<span className="text-xs font-medium">Failure Scenario</span>
						</div>
						<Select
							value={state.fixtureFailure}
							onValueChange={(v) => patch({ fixtureFailure: v as FixtureFailure })}
						>
							<SelectTrigger className="w-56">
								<SelectValue />
							</SelectTrigger>
							<SelectContent>
								{FIXTURE_FAILURE_OPTIONS.map((o) => (
									<SelectItem key={o.value} value={o.value}>
										{o.label}
									</SelectItem>
								))}
							</SelectContent>
						</Select>
						<Button variant="outline" size="sm" onClick={handleStartAnother}>
							Reset
						</Button>
					</div>
				</CardContent>
			</Card>

			{!state.meetingCreated && (
				<nav aria-label="Wizard progress" className="flex items-center gap-2">
					{WIZARD_STEPS.map((ws, i) => {
						const isCurrent = ws.key === state.step
						const isCompleted = i < stepIndex
						return (
							<React.Fragment key={ws.key}>
								{i > 0 && (
									<div
										className={`h-px flex-1 ${isCompleted ? "bg-primary" : "bg-border"}`}
									/>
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

			{state.step === "upload" && (
				<StepUpload
					upload={state.upload}
					isLoading={state.isLoading}
					error={state.error}
					errorCode={state.errorCode}
					onUpdate={(u) => patch({ upload: { ...state.upload, ...u } })}
					onSubmit={handleUploadSubmit}
					onRetry={handleRetryProject}
					onRecreate={handleRecreateProject}
					canRetryWithoutReupload={Boolean(state.projectId && state.documentFileId)}
				/>
			)}

			{state.step === "add_signer" && (
				<StepAddSigner
					signer={state.signer}
					projectRef={state.projectRef ?? ""}
					isLoading={state.isLoading}
					error={state.error}
					onUpdate={(s) => patch({ signer: { ...state.signer, ...s } })}
					onSubmit={handleAddSigner}
					onBack={() => patch({ step: "upload" as WizardStep })}
				/>
			)}

			{state.step === "plot_fields" && (
				<StepPlotFields
					plotFields={state.plotFields}
					isLoading={state.isLoading || plotLink.isPending}
					error={state.error}
					onUpdate={(p) => patch({ plotFields: { ...state.plotFields, ...p } })}
					onOpenPlotter={handleOpenPlotter}
					onSubmit={handlePlotConfirm}
					onBack={() => patch({ step: "add_signer" as WizardStep })}
				/>
			)}

			{state.step === "create_meeting" && (
				<StepCreateMeeting
					meeting={state.meeting}
					isLoading={state.isLoading}
					meetingCreated={state.meetingCreated}
					clientJoinLink={
						state.appointmentId
							? `${apiBase}/appointments/${state.appointmentId}`
							: state.clientJoinLink
					}
					projectRef={state.projectRef ?? ""}
					onUpdate={(m) => patch({ meeting: { ...state.meeting, ...m } })}
					onSubmit={handleCreateMeeting}
					onStartAnother={handleStartAnother}
					onBack={() => patch({ step: "plot_fields" as WizardStep })}
				/>
			)}
		</div>
	)
}
