"use client"

import * as React from "react"
import { InformationCircleIcon, SquareLock02Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import type { AdminRoleOption, AdminUser } from "@repo/contracts"

import { Badge } from "@/core/components/ui/badge"
import {
	Select,
	SelectContent,
	SelectItem,
	SelectSeparator,
	SelectTrigger,
} from "@/core/components/ui/select"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/core/components/ui/tooltip"

const LOCK_NOTE = {
	self: "You can't change your own role.",
	staff_target: "Staff account",
	legacy_role_needs_super_admin: "Only a super admin can change this role.",
} as const

const STAFF_TARGET_TOOLTIP = "Staff accounts can only be changed by a super admin"

/** Option keys are prefixed so a Remove staff role value never collides with the current role. */
function optionKey(option: AdminRoleOption): string {
	return `${option.kind}:${option.value}`
}

/**
 * T-008 design §5.1: the Users & Roles role column. Locked rows show a lock badge and why;
 * editable rows show only the options the server says this viewer may grant. Picking an option
 * doesn't save; it asks the parent to open the confirm dialog.
 */
export function AdminUserRoleCell({
	user,
	viewerIsSuperAdmin,
	onPick,
}: {
	user: AdminUser
	viewerIsSuperAdmin: boolean
	onPick: (option: AdminRoleOption) => void
}) {
	const edit = user.roleEdit
	const label = user.roleLabel
	if (!edit || !edit.editable || edit.options.length === 0) {
		const reason = edit && !edit.editable ? edit.reason : null
		const badge = (
			<Badge variant={reason ? "outline" : "secondary"} className="gap-1 font-normal">
				{reason ? <HugeiconsIcon icon={SquareLock02Icon} strokeWidth={2} aria-hidden /> : null}
				{label}
			</Badge>
		)
		return (
			<div className="space-y-0.5">
				{reason === "staff_target" ? (
					<Tooltip>
						<TooltipTrigger
							render={
								<span
									tabIndex={0}
									className="inline-flex rounded-md outline-none focus-visible:ring-2"
								/>
							}
						>
							{badge}
						</TooltipTrigger>
						<TooltipContent>{STAFF_TARGET_TOOLTIP}</TooltipContent>
					</Tooltip>
				) : (
					badge
				)}
				{reason ? (
					<p className="text-muted-foreground text-xs leading-tight">{LOCK_NOTE[reason]}</p>
				) : null}
			</div>
		)
	}

	const byKey = new Map(edit.options.map(option => [optionKey(option), option]))
	return (
		<Select
			value="current"
			onValueChange={value => {
				const option = typeof value === "string" ? byKey.get(value) : undefined
				if (option) onPick(option)
			}}
		>
			<SelectTrigger size="sm" className="min-w-[9rem]" aria-label={`Role for ${user.name}`}>
				<span data-slot="select-value">{edit.current.label}</span>
			</SelectTrigger>
			<SelectContent className="min-w-[16rem]">
				<SelectItem value="current">
					<span className="flex flex-col items-start">
						<span>{edit.current.label}</span>
						<span className="text-muted-foreground text-xs">Current</span>
					</span>
				</SelectItem>
				{edit.options.map(option => (
					<SelectItem key={optionKey(option)} value={optionKey(option)}>
						<span className="flex flex-col items-start whitespace-normal">
							<span>{option.label}</span>
							{option.hint ? (
								<span className="text-muted-foreground text-xs">{option.hint}</span>
							) : null}
						</span>
					</SelectItem>
				))}
				{!viewerIsSuperAdmin ? (
					<>
						<SelectSeparator />
						<p className="text-muted-foreground flex items-center gap-1.5 px-1.5 py-1 text-xs">
							<HugeiconsIcon icon={InformationCircleIcon} strokeWidth={2} aria-hidden />
							Only a super admin can assign staff roles.
						</p>
					</>
				) : null}
			</SelectContent>
		</Select>
	)
}
