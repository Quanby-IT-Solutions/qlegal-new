"use client"

import * as React from "react"

import { Checkbox } from "@/core/components/ui/checkbox"
import { Label } from "@/core/components/ui/label"
import { cn } from "@/core/lib/utils"

/**
 * Whether this meeting may be recorded at all.
 *
 * **Never a consultation.** A notarial act is recorded as part of the record; a legal
 * consultation is privileged, and recording it is not offered. The API has always refused
 * — `startServerRecording` answers "Server recording is not used for consultation
 * sessions" — while three screens went on showing the checkbox, so a client could ask for
 * a recording they would never get, and a lawyer could believe one was being made.
 */
export function renRecordingAvailable(input: {
	sessionMode: "remote" | "in_person" | "hybrid" | string | null | undefined
	appointmentPurpose?: "notarization" | "consultation" | null
}): boolean {
	if (input.appointmentPurpose === "consultation") return false
	return input.sessionMode === "remote" || input.sessionMode === "hybrid"
}

/** True when a video REN meeting can be recorded and the user has not checked the box yet. */
export function shouldNudgeRenRecordingPreference(input: {
	sessionMode: "remote" | "in_person" | "hybrid" | string | null | undefined
	recordingRequested: boolean
	appointmentPurpose?: "notarization" | "consultation" | null
}): boolean {
	if (input.recordingRequested) return false
	return renRecordingAvailable(input)
}

export function RenRecordingPreferenceCheckbox({
	id,
	checked,
	onCheckedChange,
	disabled,
	highlighted = false,
	label = "Record this REN session",
	description = "If checked, you must share a browser tab or screen during the video meeting so that share can be recorded.",
	className,
	containerRef,
}: {
	id: string
	checked: boolean
	onCheckedChange: (checked: boolean) => void
	disabled?: boolean
	highlighted?: boolean
	label?: string
	description?: string
	className?: string
	containerRef?: React.Ref<HTMLDivElement>
}) {
	return (
		<div
			ref={containerRef}
			className={cn(
				"border-border/80 bg-muted/20 flex items-start gap-3 rounded-xl border px-3.5 py-3 transition-[box-shadow,border-color,background-color]",
				highlighted &&
					"border-amber-500 bg-amber-500/10 ring-2 ring-amber-500/50 dark:border-amber-400 dark:bg-amber-400/10 dark:ring-amber-400/40",
				className
			)}
		>
			<Checkbox
				id={id}
				checked={checked}
				disabled={disabled}
				onCheckedChange={value => onCheckedChange(value === true)}
				className="mt-0.5"
			/>
			<div className="min-w-0 space-y-1">
				<Label htmlFor={id} className="text-sm leading-none font-medium">
					{label}
				</Label>
				<p className="text-muted-foreground text-xs leading-relaxed">{description}</p>
			</div>
		</div>
	)
}
