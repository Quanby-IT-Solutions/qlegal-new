"use client"

import { Cancel01Icon, CheckmarkCircle02Icon, Clock01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { cn } from "@/core/lib/utils"

import { TRANSACTION_STATUSES, type TransactionStatus } from "../lib/transaction-calendar"

export const STATUS_STYLES: Record<
	TransactionStatus,
	{ dot: string; chip: string; pill: string; rail: string }
> = {
	paid: {
		dot: "bg-emerald-500",
		chip: "bg-emerald-50 text-emerald-900 dark:bg-emerald-500/15 dark:text-emerald-100",
		pill: "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300",
		rail: "before:bg-emerald-500",
	},
	rescheduled: {
		dot: "bg-amber-500",
		chip: "bg-amber-50 text-amber-900 dark:bg-amber-500/15 dark:text-amber-100",
		pill: "bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300",
		rail: "before:bg-amber-500",
	},
	cancelled: {
		dot: "bg-red-500",
		chip: "bg-red-50 text-red-900 dark:bg-red-500/15 dark:text-red-100",
		pill: "bg-red-50 text-red-700 dark:bg-red-500/15 dark:text-red-300",
		rail: "before:bg-red-500",
	},
}

export const STATUS_LABEL = Object.fromEntries(
	TRANSACTION_STATUSES.map(s => [s.key, s.label])
) as Record<TransactionStatus, string>

const STATUS_ICONS = {
	paid: CheckmarkCircle02Icon,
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
