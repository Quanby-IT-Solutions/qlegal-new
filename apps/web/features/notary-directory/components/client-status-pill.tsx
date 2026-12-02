import {
	Cancel01Icon,
	CheckmarkCircle02Icon,
	Clock01Icon,
	File01Icon,
	Video01Icon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { CTC_STAGE_LABELS } from "@repo/contracts"

import { cn } from "@/core/lib/utils"
import type { ClientTransactionStatus } from "@/features/notary-directory/lib/client-transaction-rows"

/**
 * Six states, six tones — state colour, not brand colour.
 *
 * Deliberately not drawn from `surfaceMark` like the Type pill is. Three tones were being
 * stretched over six statuses, so "Scheduled" and "Completed" were literally the same pill and
 * so were "For Review" and "Cancelled". And neither brand palette contains a green: "Completed"
 * must not read brand-blue on one door and brand-purple on the other. This is the good /
 * waiting / bad vocabulary `transaction-status-badge.tsx` already uses in this folder.
 *
 * Shared by the book-appointments transactions list and the dashboards, so a transaction keeps
 * one status colour everywhere it appears.
 */
export const STATUS_PILL: Record<
	ClientTransactionStatus,
	{ label: string; className: string; icon: typeof Clock01Icon }
> = {
	pending: {
		label: "For Review",
		className: "bg-amber-100 text-amber-900 dark:bg-amber-500/20 dark:text-amber-100",
		icon: Clock01Icon,
	},
	quote_sent: {
		label: "Quote sent",
		className: "bg-sky-100 text-sky-900 dark:bg-sky-500/20 dark:text-sky-100",
		icon: File01Icon,
	},
	scheduled: {
		label: "Scheduled",
		className: "bg-indigo-100 text-indigo-900 dark:bg-indigo-500/20 dark:text-indigo-100",
		icon: Clock01Icon,
	},
	// Waiting for the new slot after a reschedule — distinct from indigo Scheduled.
	rescheduled: {
		label: "Rescheduled",
		className: "bg-orange-100 text-orange-950 dark:bg-orange-500/20 dark:text-orange-100",
		icon: Clock01Icon,
	},
	// Happening right now — the one status that should pull the eye across the row.
	in_session: {
		label: "In session",
		className: "bg-emerald-600 text-white dark:bg-emerald-500 dark:text-emerald-950",
		icon: Video01Icon,
	},
	// Done and good — a light green chip, so it reads as success without competing with the
	// solid green "In session" pill (same emerald family as `transaction-status-badge.tsx`).
	completed: {
		label: "Completed",
		className: "bg-emerald-100 text-emerald-900 dark:bg-emerald-500/20 dark:text-emerald-100",
		icon: CheckmarkCircle02Icon,
	},
	// Meeting closed without a finished notarization — not success green.
	incomplete: {
		label: "Session ended",
		className: "bg-slate-100 text-slate-800 dark:bg-slate-500/20 dark:text-slate-100",
		icon: Clock01Icon,
	},
	cancelled: {
		label: "Cancelled",
		className: "bg-rose-100 text-rose-900 dark:bg-rose-500/20 dark:text-rose-100",
		icon: Cancel01Icon,
	},
	// Certified True Copy (RON-128): the official stage labels.
	ctc_received: {
		label: CTC_STAGE_LABELS.received,
		className: "bg-amber-100 text-amber-900 dark:bg-amber-500/20 dark:text-amber-100",
		icon: Clock01Icon,
	},
	ctc_under_review: {
		label: CTC_STAGE_LABELS.under_review,
		className: "bg-amber-100 text-amber-900 dark:bg-amber-500/20 dark:text-amber-100",
		icon: File01Icon,
	},
	ctc_awaiting_payment: {
		label: CTC_STAGE_LABELS.approved_awaiting_payment,
		className: "bg-sky-100 text-sky-900 dark:bg-sky-500/20 dark:text-sky-100",
		icon: File01Icon,
	},
	ctc_denied: {
		label: CTC_STAGE_LABELS.denied,
		className: "bg-rose-100 text-rose-900 dark:bg-rose-500/20 dark:text-rose-100",
		icon: Cancel01Icon,
	},
	ctc_paid_ready: {
		label: CTC_STAGE_LABELS.paid_ready,
		className: "bg-indigo-100 text-indigo-900 dark:bg-indigo-500/20 dark:text-indigo-100",
		icon: Clock01Icon,
	},
	ctc_released: {
		label: CTC_STAGE_LABELS.certified_released,
		className: "bg-emerald-100 text-emerald-900 dark:bg-emerald-500/20 dark:text-emerald-100",
		icon: CheckmarkCircle02Icon,
	},
}

export function StatusPill({ status }: { status: ClientTransactionStatus }) {
	const style = STATUS_PILL[status]
	return (
		<span
			className={cn(
				"inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-medium",
				style.className
			)}
		>
			<HugeiconsIcon icon={style.icon} className="size-3.5" aria-hidden />
			{style.label}
		</span>
	)
}
