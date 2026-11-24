"use client"

import * as React from "react"

import { FieldHelp } from "@/core/components/field-help"
import { Checkbox } from "@/core/components/ui/checkbox"
import { Label } from "@/core/components/ui/label"
import { cn } from "@/core/lib/utils"

export {
	renRecordingAvailable,
	shouldNudgeRenRecordingPreference,
} from "@/features/appointments/lib/ren-recording-availability"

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
	inline = false,
}: {
	inline?: boolean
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
				inline && "gap-2 rounded-none border-0 bg-transparent p-0",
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
				className="mt-0.5 size-4 shrink-0"
			/>
			<div className="min-w-0 flex-1 space-y-1">
				<div className="flex items-start justify-between gap-2">
					<Label
						htmlFor={id}
						className={cn(
							"text-sm",
							inline ? "leading-normal font-normal" : "leading-none font-medium"
						)}
					>
						{label}
					</Label>
					{inline && <FieldHelp label="About session recording">{description}</FieldHelp>}
				</div>
				{!inline && <p className="text-muted-foreground text-xs leading-relaxed">{description}</p>}
			</div>
		</div>
	)
}
