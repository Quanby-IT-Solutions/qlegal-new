"use client"

import { Cancel01Icon, CheckmarkCircle02Icon, Clock01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { cn } from "@/core/lib/utils"

import { TRANSACTION_STATUSES, type TransactionStatus } from "../lib/transaction-calendar"

/**
 * Paid, free, completed, rescheduled and cancelled have to read apart at a glance, not
 * only by hue: paid is a solid green chip, free a soft teal one, completed a light green
 * chip (the same tone as the list's Completed pill, so a finished session is not mistaken
 * for a still-open paid one), rescheduled a light amber one, cancelled a grey one with
 * its title struck through — the way a calendar shows an event that is no longer happening.
 */
export const STATUS_STYLES: Record<
	TransactionStatus,
	{ dot: string; chip: string; pill: string; rail: string; title: string }
> = {
	paid: {
		dot: "bg-emerald-500",
		chip: "bg-emerald-600 text-white dark:bg-emerald-500 dark:text-emerald-950",
		pill: "bg-emerald-600 text-white dark:bg-emerald-500 dark:text-emerald-950",
		rail: "before:bg-emerald-500",
		title: "",
	},
	free: {
		dot: "bg-teal-500",
		chip: "bg-teal-100 text-teal-900 dark:bg-teal-500/20 dark:text-teal-100",
		pill: "bg-teal-100 text-teal-800 dark:bg-teal-500/20 dark:text-teal-200",
		rail: "before:bg-teal-500",
		title: "",
	},
	completed: {
		dot: "bg-emerald-600",
		chip: "bg-emerald-100 text-emerald-900 dark:bg-emerald-500/20 dark:text-emerald-100",
		pill: "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-200",
		rail: "before:bg-emerald-600",
		title: "",
	},
	rescheduled: {
		dot: "bg-amber-500",
		chip: "bg-amber-100 text-amber-900 dark:bg-amber-500/20 dark:text-amber-100",
		pill: "bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-200",
		rail: "before:bg-amber-500",
		title: "",
	},
	cancelled: {
		dot: "bg-slate-400",
		chip: "bg-muted text-muted-foreground",
		pill: "bg-muted text-muted-foreground",
		rail: "before:bg-slate-300 dark:before:bg-slate-600",
		title: "line-through decoration-1 opacity-70",
	},
}

export const STATUS_LABEL = Object.fromEntries(
	TRANSACTION_STATUSES.map(s => [s.key, s.label])
) as Record<TransactionStatus, string>

const STATUS_ICONS = {
	paid: CheckmarkCircle02Icon,
	free: CheckmarkCircle02Icon,
	completed: CheckmarkCircle02Icon,
	rescheduled: Clock01Icon,
	cancelled: Cancel01Icon,
} as const

export function TransactionStatusBadge({
	status,
	className,
}: {
	status: TransactionStatus
	className?: string
}) {
	return (
		<span
			className={cn(
				"inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold",
				STATUS_STYLES[status].pill,
				className
			)}
		>
			<HugeiconsIcon icon={STATUS_ICONS[status]} className="size-4" strokeWidth={2} aria-hidden />
			{STATUS_LABEL[status]}
		</span>
	)
}
