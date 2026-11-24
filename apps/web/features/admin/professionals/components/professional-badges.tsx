import { UserBlock01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import type { ProfessionalCertificateStatus, ProfessionalListItem } from "@repo/contracts"

import { Avatar, AvatarFallback, AvatarImage } from "@/core/components/ui/avatar"
import { Badge } from "@/core/components/ui/badge"
import { cn } from "@/core/lib/utils"
import {
	CERTIFICATE_LABEL,
	formatManilaDate,
	formatSyncedShort,
	initialsOf,
	ROLE_BADGE_VARIANT,
	scStatusView,
} from "@/features/admin/professionals/lib/professionals-view"

export function ProfessionalAvatar({
	name,
	photoUrl,
	className,
}: {
	name: string
	photoUrl: string | null
	className?: string
}) {
	return (
		<Avatar className={className}>
			{photoUrl ? <AvatarImage src={photoUrl} alt="" /> : null}
			<AvatarFallback>{initialsOf(name)}</AvatarFallback>
		</Avatar>
	)
}

export function ProfessionalRoleBadge({
	role,
	label,
}: {
	role: ProfessionalListItem["role"]
	label: string
}) {
	return <Badge variant={ROLE_BADGE_VARIANT[role]}>{label}</Badge>
}

export function CertificateStatusBadge({ status }: { status: ProfessionalCertificateStatus }) {
	if (status === "none") {
		return <span className="text-muted-foreground text-xs">{CERTIFICATE_LABEL.none}</span>
	}
	const variant =
		status === "approved" ? "default" : status === "pending" ? "secondary" : "destructive"
	return (
		<Badge variant={variant}>
			{status === "revoked" ? (
				<HugeiconsIcon icon={UserBlock01Icon} strokeWidth={2} aria-hidden />
			) : null}
			{CERTIFICATE_LABEL[status]}
		</Badge>
	)
}

/** Word + dot; emerald for Active, red for blocked words, muted otherwise (design §8). */
export function ScStatus({
	status,
	syncedAt,
	showSynced = true,
}: {
	status: string | null
	syncedAt: string | null
	showSynced?: boolean
}) {
	const view = scStatusView(status)
	const synced = formatSyncedShort(syncedAt)
	return (
		<div className="text-xs">
			<span
				className={cn(
					"inline-flex items-center gap-1.5 font-medium",
					view.tone === "active" && "text-emerald-700 dark:text-emerald-300",
					view.tone === "blocked" && "text-red-700 dark:text-red-300",
					view.tone === "muted" && "text-muted-foreground"
				)}
			>
				<span aria-hidden className="size-1.5 rounded-full bg-current" />
				{view.label}
			</span>
			{showSynced && synced ? <div className="text-muted-foreground">synced {synced}</div> : null}
		</div>
	)
}

export function CommissionValidity({
	validUntil,
	validity,
	daysLeft,
}: {
	validUntil: string | null
	validity: ProfessionalListItem["validity"]
	daysLeft: number | null
}) {
	const date = formatManilaDate(validUntil)
	if (!date || validity === "none") {
		return <span className="text-muted-foreground text-xs italic">Not on file</span>
	}
	if (validity === "expired") {
		return (
			<span className="inline-flex rounded-md bg-red-500/15 px-1.5 py-0.5 text-xs font-medium text-red-700 dark:text-red-300">
				Expired {date}
			</span>
		)
	}
	if (validity === "expiring") {
		const n = daysLeft ?? 0
		return (
			<span className="inline-flex rounded-md bg-amber-500/15 px-1.5 py-0.5 text-xs font-medium text-amber-800 dark:text-amber-300">
				{date} · {n} {n === 1 ? "day" : "days"}
			</span>
		)
	}
	return <span className="text-xs">{date}</span>
}

export function CannotNotarizeChip({ text }: { text: string | null }) {
	if (!text) return null
	return (
		<span className="text-muted-foreground inline-flex rounded-md border border-dashed px-1.5 py-0.5 text-xs">
			{text}
		</span>
	)
}
