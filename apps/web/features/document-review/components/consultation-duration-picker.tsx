import { Clock01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import {
	CONSULTATION_DURATION_OPTIONS_MINUTES,
	DEFAULT_CONSULTATION_DURATION_MINUTES,
	formatConsultationDurationLabel,
	type ConsultationDurationMinutes,
} from "@repo/contracts"

import { Label } from "@/core/components/ui/label"
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/core/components/ui/select"

interface ConsultationDurationPickerProps {
	value: ConsultationDurationMinutes
	onChange: (value: ConsultationDurationMinutes) => void
	id?: string
	/** Compact layout without the section icon header. */
	compact?: boolean
}

export function ConsultationDurationPicker({
	value,
	onChange,
	id = "consultation-duration",
	compact = false,
}: ConsultationDurationPickerProps) {
	const field = (
		<div className="space-y-1.5">
			<Label htmlFor={id}>Consultation length</Label>
			<Select
				value={String(value)}
				onValueChange={next => {
					const minutes = Number(next)
					if ((CONSULTATION_DURATION_OPTIONS_MINUTES as readonly number[]).includes(minutes)) {
						onChange(minutes as ConsultationDurationMinutes)
					}
				}}
			>
				<SelectTrigger id={id} className="w-full">
					<SelectValue>
						{(selected: string | null) =>
							selected ? formatConsultationDurationLabel(Number(selected)) : "Select length"
						}
					</SelectValue>
				</SelectTrigger>
				<SelectContent>
					{CONSULTATION_DURATION_OPTIONS_MINUTES.map(minutes => (
						<SelectItem key={minutes} value={String(minutes)}>
							{formatConsultationDurationLabel(minutes)}
						</SelectItem>
					))}
				</SelectContent>
			</Select>
		</div>
	)

	if (compact) return field

	return (
		<section className="space-y-3">
			<div className="flex items-start gap-3">
				<div className="border-primary/20 bg-primary/10 text-primary mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg border">
					<HugeiconsIcon icon={Clock01Icon} strokeWidth={1.75} className="size-4" />
				</div>
				<div className="min-w-0">
					<h3 className="text-sm font-semibold tracking-tight">How long do you need?</h3>
					<p className="text-muted-foreground mt-0.5 text-xs leading-relaxed">
						Extend in 30-minute steps.
					</p>
				</div>
			</div>
			{field}
		</section>
	)
}

export { DEFAULT_CONSULTATION_DURATION_MINUTES }
