import { Clock01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

/** Mobile-only summary under the title: notarization mode and when Start opens. */
export function MobileTransactionSummaryCard({
	modeLabel,
	scheduleNote,
}: {
	modeLabel: string | null
	scheduleNote: string | null
}) {
	if (!modeLabel && !scheduleNote) return null
	return (
		<section
			aria-label="Transaction summary"
			className="bg-card space-y-3 rounded-xl border p-4 text-sm shadow-xs"
		>
			{modeLabel ? (
				<div className="flex items-center justify-between gap-3">
					<span className="text-muted-foreground">Notarization mode</span>
					<span className="font-semibold">{modeLabel}</span>
				</div>
			) : null}
			{scheduleNote ? (
				<p className="bg-muted/60 text-muted-foreground flex items-center gap-2 rounded-lg px-3 py-2.5">
					<HugeiconsIcon icon={Clock01Icon} strokeWidth={1.8} className="size-4 shrink-0" />
					<span>{scheduleNote}</span>
				</p>
			) : null}
		</section>
	)
}
