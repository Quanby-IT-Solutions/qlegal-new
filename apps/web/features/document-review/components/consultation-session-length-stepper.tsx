"use client"

import { CONSULTATION_DEFAULT_DURATION_MINUTES } from "@repo/contracts"

import { Button } from "@/core/components/ui/button"
import { Label } from "@/core/components/ui/label"

import {
	CONSULTATION_DURATION_MAX_MINUTES,
	formatConsultationDurationLabel,
	stepConsultationDurationMinutes,
} from "../lib/consultation-duration"

type ConsultationSessionLengthStepperProps = {
	minutes: number
	onMinutesChange: (minutes: number) => void
	disabled?: boolean
	/** The client chose this length when booking; show it without the add/remove buttons. */
	readOnly?: boolean
}

/**
 * Consultation quote session-length stepper.
 * The duration label stays on its own line on narrow screens and never wraps under the buttons.
 */
export function ConsultationSessionLengthStepper({
	minutes,
	onMinutesChange,
	disabled = false,
	readOnly = false,
}: ConsultationSessionLengthStepperProps) {
	if (readOnly) {
		return (
			<div className="space-y-2">
				<Label>Session length</Label>
				<p className="text-sm font-medium tabular-nums">
					{formatConsultationDurationLabel(minutes)}
				</p>
				<p className="text-muted-foreground text-xs">
					Set by the client when booking. It cannot be changed.
				</p>
			</div>
		)
	}
	return (
		<div className="space-y-2">
			<Label>Session length</Label>
			<div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
				<p className="shrink-0 text-sm font-medium whitespace-nowrap tabular-nums">
					{formatConsultationDurationLabel(minutes)}
				</p>
				<div className="flex shrink-0 flex-wrap gap-2">
					<Button
						type="button"
						variant="outline"
						size="sm"
						disabled={disabled || minutes <= CONSULTATION_DEFAULT_DURATION_MINUTES}
						onClick={() => onMinutesChange(stepConsultationDurationMinutes(minutes, -1))}
					>
						Remove 30 min
					</Button>
					<Button
						type="button"
						variant="outline"
						size="sm"
						disabled={disabled || minutes >= CONSULTATION_DURATION_MAX_MINUTES}
						onClick={() => onMinutesChange(stepConsultationDurationMinutes(minutes, 1))}
					>
						Add 30 min
					</Button>
				</div>
			</div>
			<p className="text-muted-foreground text-xs">
				1 Qredit per 30 minutes. You can extend up to 3 hours.
			</p>
		</div>
	)
}
