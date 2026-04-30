"use client"

import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/core/components/ui/card"
import { Label } from "@/core/components/ui/label"
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/core/components/ui/select"
import { Separator } from "@/core/components/ui/separator"

import type {
	ExamStatus,
	IdentityVerificationStatus,
	OnboardingState,
	UserRole,
} from "../lib/fixtures"
import { resetOnboardingState } from "../lib/fixtures"

interface FixtureControlsProps {
	state: OnboardingState
	onUpdate: (patch: Partial<OnboardingState>) => void
}

export function FixtureControls({ state, onUpdate }: FixtureControlsProps) {
	return (
		<Card className="border-dashed border-amber-500/40 bg-amber-50/30 dark:bg-amber-950/10">
			<CardHeader className="pb-2">
				<CardTitle className="flex items-center gap-2 text-sm">
					<Badge variant="outline" className="border-amber-500/40 text-amber-700 dark:text-amber-400">
						Fixture
					</Badge>
					State Controls
				</CardTitle>
			</CardHeader>
			<CardContent>
				<div className="flex flex-wrap items-end gap-4">
					<div className="space-y-1.5">
						<Label className="text-xs">Role</Label>
						<Select
							value={state.role}
							onValueChange={(v) => onUpdate({ role: v as UserRole, currentStep: 0 })}
						>
							<SelectTrigger className="w-28">
								<SelectValue />
							</SelectTrigger>
							<SelectContent>
								<SelectItem value="enp">ENP</SelectItem>
								<SelectItem value="client">Client</SelectItem>
							</SelectContent>
						</Select>
					</div>

					{state.role === "enp" && (
						<>
							<Separator orientation="vertical" className="h-8" />
							<div className="space-y-1.5">
								<Label className="text-xs">Identity</Label>
								<Select
									value={state.identityStatus}
									onValueChange={(v) =>
										onUpdate({ identityStatus: v as IdentityVerificationStatus })
									}
								>
									<SelectTrigger className="w-32">
										<SelectValue />
									</SelectTrigger>
									<SelectContent>
										<SelectItem value="pending">Pending</SelectItem>
										<SelectItem value="verified">Verified</SelectItem>
										<SelectItem value="failed">Failed</SelectItem>
										<SelectItem value="needs_review">Needs Review</SelectItem>
									</SelectContent>
								</Select>
							</div>

							<div className="space-y-1.5">
								<Label className="text-xs">Exam</Label>
								<Select
									value={state.examStatus}
									onValueChange={(v) =>
										onUpdate({ examStatus: v as ExamStatus })
									}
								>
									<SelectTrigger className="w-36">
										<SelectValue />
									</SelectTrigger>
									<SelectContent>
										<SelectItem value="not_started">Not Started</SelectItem>
										<SelectItem value="in_progress">In Progress</SelectItem>
										<SelectItem value="passed">Passed</SelectItem>
										<SelectItem value="failed">Failed</SelectItem>
										<SelectItem value="retake_blocked">Retake Blocked</SelectItem>
									</SelectContent>
								</Select>
							</div>
						</>
					)}

					<Separator orientation="vertical" className="h-8" />

					<Button
						variant="outline"
						size="sm"
						onClick={() => {
							resetOnboardingState()
							onUpdate({
								role: "enp",
								currentStep: 0,
								identityStatus: "pending",
								examStatus: "not_started",
								profileComplete: false,
							})
						}}
					>
						Reset
					</Button>
				</div>
			</CardContent>
		</Card>
	)
}
