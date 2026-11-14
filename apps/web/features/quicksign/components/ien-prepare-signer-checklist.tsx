"use client"

import * as React from "react"

import { Badge } from "@/core/components/ui/badge"
import { Checkbox } from "@/core/components/ui/checkbox"
import { cn } from "@/core/lib/utils"

import {
	buildIenPrepareChecklistRows,
	ienPrepareSignerCap,
	type IenPrepareChecklistParty,
	type IenPrepareChecklistRow,
} from "../lib/ien-prepare-signer-checklist"

interface IenPrepareSignerChecklistProps {
	parties: IenPrepareChecklistParty[]
	signingMode?: "live" | "pre_signed"
	sessionEnp: { firstName?: string; lastName?: string; email?: string }
	party0Email?: string | null
	selectedEmails: string[]
	storedCap?: number
	disabled?: boolean
	onSelectedEmailsChange: (next: string[]) => void
}

export function IenPrepareSignerChecklist({
	parties,
	signingMode = "pre_signed",
	sessionEnp,
	party0Email,
	selectedEmails,
	storedCap = 1,
	disabled = false,
	onSelectedEmailsChange,
}: IenPrepareSignerChecklistProps) {
	const cap = ienPrepareSignerCap({ storedCap, parties, signingMode })
	const rows = React.useMemo(
		() =>
			buildIenPrepareChecklistRows({
				parties,
				signingMode,
				sessionEnp,
				party0Email,
				selectedEmails,
			}),
		[parties, signingMode, sessionEnp, party0Email, selectedEmails]
	)

	function toggleRow(row: IenPrepareChecklistRow, checked: boolean) {
		if (disabled || !row.selectable || !row.email) return
		const email = row.email.trim().toLowerCase()
		if (checked) {
			if (selectedEmails.some(value => value.trim().toLowerCase() === email)) return
			if (row.kind === "to_sign") {
				const selectedToSignCount = rows.filter(item => item.kind === "to_sign" && item.checked).length
				if (1 + selectedToSignCount + 1 > cap) return
			}
			onSelectedEmailsChange([...selectedEmails, email])
			return
		}
		onSelectedEmailsChange(
			selectedEmails.filter(value => value.trim().toLowerCase() !== email)
		)
	}

	return (
		<div className="space-y-2 overflow-x-hidden" data-testid="ien-prepare-signer-checklist">
			<p className="text-muted-foreground text-[0.6875rem] leading-snug">
				Select who will sign this document. Up to {cap} signers including the notary.
				Presigned parties stay viewers and do not count.
			</p>
			<ul className="flex flex-col gap-2">
				{rows.map(row => (
					<li
						key={row.key}
						className={cn(
							"flex flex-col gap-2 rounded-md border p-2.5 sm:flex-row sm:items-start sm:gap-3",
							row.checked && row.kind !== "enp" ? "bg-muted/40" : ""
						)}
					>
						<Checkbox
							checked={row.checked}
							disabled={disabled || row.disabled}
							onCheckedChange={value => toggleRow(row, value === true)}
							aria-label={
								row.kind === "enp"
									? "ENP (you) will sign"
									: row.kind === "presigned"
										? `Include ${row.label} as a viewer`
										: `Select ${row.label} as a signer`
							}
						/>
						<div className="min-w-0 flex-1 space-y-1">
							<p className="text-sm leading-snug font-medium [overflow-wrap:anywhere] wrap-break-word">
								{row.kind === "enp" ? "ENP (you) " : null}
								{row.label}
							</p>
							{row.email ? (
								<p className="text-muted-foreground text-[0.6875rem] leading-snug [overflow-wrap:anywhere] wrap-break-word">
									{row.email}
								</p>
							) : row.kind === "to_sign" || row.kind === "presigned" ? (
								<p className="text-muted-foreground text-[0.6875rem] leading-snug">
									Email required before this party can be selected.
								</p>
							) : null}
							<div className="flex flex-wrap items-start gap-1.5">
								<span className="text-muted-foreground text-[0.6875rem]">{row.roleLabel}</span>
								{row.badge ? (
									<Badge
										variant="outline"
										className="text-foreground max-w-full whitespace-normal text-left text-[0.625rem] leading-tight font-medium"
									>
										<span className="block">{row.badge.label}</span>
										{row.badge.detail ? (
											<span className="text-muted-foreground block font-normal">
												{row.badge.detail}
											</span>
										) : null}
									</Badge>
								) : null}
							</div>
						</div>
					</li>
				))}
			</ul>
		</div>
	)
}
