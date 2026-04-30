"use client"

import * as React from "react"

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

import {
	createInitialQuickSignState,
	FIXTURE_FAILURE_OPTIONS,
	generateJoinLink,
	generateProjectRef,
	WIZARD_STEPS,
	type FixtureFailure,
	type QuickSignState,
	type WizardStep,
} from "../lib/fixtures"
import { StepCreateMeeting } from "./step-create-meeting"
import { StepPlotFields } from "./step-plot-fields"
import { StepAddSigner } from "./step-add-signer"
import { StepUpload } from "./step-upload"

export function QuickSignContent() {
	const [state, setState] = React.useState<QuickSignState>(createInitialQuickSignState)

	function patch(updates: Partial<QuickSignState>) {
		setState((prev) => ({ ...prev, ...updates }))
	}

	function handleUploadSubmit() {
		const { upload, fixtureFailure } = state
		if (!upload.fileName.trim()) return

		patch({ isLoading: true, error: null })

		setTimeout(() => {
			if (fixtureFailure === "project_creation") {
				patch({
					isLoading: false,
					error: "Project creation failed. You can retry without re-uploading.",
				})
				return
			}
			if (fixtureFailure === "project_expired") {
				patch({
					isLoading: false,
					error: "This project has expired. Please recreate.",
				})
				return
			}
			const ref = generateProjectRef()
			patch({
				isLoading: false,
				projectRef: ref,
				step: "add_signer",
			})
		}, 800)
	}

	function handleRetryProject() {
		patch({ isLoading: true, error: null })
		setTimeout(() => {
			const ref = generateProjectRef()
			patch({
				isLoading: false,
				error: null,
				projectRef: ref,
				step: "add_signer",
			})
		}, 800)
	}

	function handleRecreateProject() {
		patch({
			...createInitialQuickSignState(),
			fixtureFailure: state.fixtureFailure,
		})
	}

	function handleAddSigner() {
		const { signer, fixtureFailure } = state
		if (!signer.email.trim() || !signer.firstName.trim() || !signer.lastName.trim()) return

		patch({ isLoading: true, error: null })

		setTimeout(() => {
			if (fixtureFailure === "add_signer") {
				patch({
					isLoading: false,
					error: "Failed to add signer. Please review and try again.",
				})
				return
			}
			patch({ isLoading: false, signerAdded: true, step: "plot_fields" })
		}, 600)
	}

	function handlePlotConfirm() {
		if (!state.plotFields.confirmed) return
		patch({ step: "create_meeting" })
	}

	function handleCreateMeeting() {
		patch({ isLoading: true, error: null })

		setTimeout(() => {
			const link = generateJoinLink(state.projectRef ?? "QS-0000")
			patch({
				isLoading: false,
				meetingCreated: true,
				clientJoinLink: link,
			})
		}, 600)
	}

	function handleStartAnother() {
		setState({
			...createInitialQuickSignState(),
			fixtureFailure: state.fixtureFailure,
		})
	}

	const stepIndex = WIZARD_STEPS.findIndex((s) => s.key === state.step)

	return (
		<div className="space-y-4">
			{/* Fixture controls */}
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

			{/* Step indicator */}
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

			{/* Step content */}
			{state.step === "upload" && (
				<StepUpload
					upload={state.upload}
					isLoading={state.isLoading}
					error={state.error}
					onUpdate={(u) =>
						patch({ upload: { ...state.upload, ...u } })
					}
					onSubmit={handleUploadSubmit}
					onRetry={handleRetryProject}
					onRecreate={handleRecreateProject}
					fixtureFailure={state.fixtureFailure}
				/>
			)}

			{state.step === "add_signer" && (
				<StepAddSigner
					signer={state.signer}
					projectRef={state.projectRef ?? ""}
					isLoading={state.isLoading}
					error={state.error}
					onUpdate={(s) =>
						patch({ signer: { ...state.signer, ...s } })
					}
					onSubmit={handleAddSigner}
					onBack={() => patch({ step: "upload" as WizardStep })}
				/>
			)}

			{state.step === "plot_fields" && (
				<StepPlotFields
					plotFields={state.plotFields}
					isLoading={state.isLoading}
					fixtureFailure={state.fixtureFailure}
					onUpdate={(p) =>
						patch({ plotFields: { ...state.plotFields, ...p } })
					}
					onSubmit={handlePlotConfirm}
					onBack={() => patch({ step: "add_signer" as WizardStep })}
				/>
			)}

			{state.step === "create_meeting" && (
				<StepCreateMeeting
					meeting={state.meeting}
					isLoading={state.isLoading}
					meetingCreated={state.meetingCreated}
					clientJoinLink={state.clientJoinLink}
					projectRef={state.projectRef ?? ""}
					onUpdate={(m) =>
						patch({ meeting: { ...state.meeting, ...m } })
					}
					onSubmit={handleCreateMeeting}
					onStartAnother={handleStartAnother}
					onBack={() => patch({ step: "plot_fields" as WizardStep })}
				/>
			)}
		</div>
	)
}
