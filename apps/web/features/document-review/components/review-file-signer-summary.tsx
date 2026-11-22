"use client"

import * as React from "react"
import { ArrowDown01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import type { SessionSigningMode } from "@repo/contracts"

import { Badge } from "@/core/components/ui/badge"
import { cn } from "@/core/lib/utils"

import {
	REVIEW_FILE_VISIBLE_AVATARS,
	countReviewFilePreSigned,
	isReviewFileSignerPreSigned,
	reviewFileSignerAppearanceLabel,
	reviewFileSignerDisplayName,
	reviewFileSignerInitials,
	reviewFileSignerSecondaryLine,
	reviewFileSignerStatusLabel,
} from "../lib/review-file-signer-summary"
import type { SigningPartyStatusInput } from "../lib/signing-party-status"

function SignerAvatar({
	name,
	preSigned,
	size = "md",
	title,
}: {
	name: string
	preSigned: boolean
	size?: "sm" | "md"
	title?: string
}) {
	return (
		<span
			title={title}
			className={cn(
				"flex shrink-0 items-center justify-center rounded-full font-semibold ring-2 ring-offset-1 ring-offset-muted",
				size === "md" ? "size-8 text-[10px]" : "size-6 text-[9px]",
				preSigned
					? "bg-green-50 text-green-700 ring-green-600 dark:bg-green-500/15 dark:text-green-300 dark:ring-green-400"
					: "bg-background text-muted-foreground ring-slate-300 dark:ring-slate-600"
			)}
		>
			{reviewFileSignerInitials(name)}
		</span>
	)
}

export function ReviewFileSignerSummary({
	parties,
	signingMode,
	className,
}: {
	parties: readonly SigningPartyStatusInput[]
	signingMode: SessionSigningMode
	className?: string
}) {
	const listId = React.useId()
	const [expanded, setExpanded] = React.useState(false)
	if (parties.length === 0) return null

	const { preSigned, total } = countReviewFilePreSigned(parties)
	const hiddenAvatarCount = Math.max(0, total - REVIEW_FILE_VISIBLE_AVATARS)
	const visibleAvatars = hiddenAvatarCount > 0 ? parties.slice(0, REVIEW_FILE_VISIBLE_AVATARS) : parties

	return (
		<div className={cn("bg-muted/80 overflow-hidden rounded-lg", className)}>
			<button
				type="button"
				className="hover:bg-muted focus-visible:ring-ring w-full rounded-lg px-2.5 py-2 text-left focus-visible:ring-2 focus-visible:outline-none"
				aria-expanded={expanded}
				aria-controls={listId}
				onClick={() => setExpanded(current => !current)}
			>
				<div className="flex items-center justify-between gap-2">
					<p className="text-xs font-medium">
						{preSigned} of {total} already signed
					</p>
					<span className="inline-flex shrink-0 items-center gap-1 text-[11px] font-medium text-blue-700 dark:text-blue-300">
						{expanded ? "Hide signers" : "View signers"}
						<HugeiconsIcon
							icon={ArrowDown01Icon}
							className={cn("size-3.5", expanded && "rotate-180")}
							strokeWidth={2}
						/>
					</span>
				</div>
				<div className="mt-1.5 flex h-1.5 gap-0.5" aria-hidden>
					{parties.map((party, index) => (
						<span
							key={`${party.name ?? "party"}-${index}-bar`}
							className={cn(
								"h-full flex-1 rounded-full",
								isReviewFileSignerPreSigned(party)
									? "bg-green-600 dark:bg-green-500"
									: "bg-amber-400 dark:bg-amber-500"
							)}
						/>
					))}
				</div>
				<div className="mt-2 flex flex-wrap gap-1">
					{visibleAvatars.map((party, index) => {
						const name = reviewFileSignerDisplayName(party, index)
						return (
							<SignerAvatar
								key={`${name}-${index}-avatar`}
								name={name}
								preSigned={isReviewFileSignerPreSigned(party)}
								title={`${name} · ${reviewFileSignerStatusLabel(party) ?? "Unsigned"}`}
							/>
						)
					})}
					{hiddenAvatarCount > 0 ? (
						<span
							className="bg-background text-muted-foreground ring-border flex size-8 shrink-0 items-center justify-center rounded-full text-[10px] font-semibold ring-2 ring-offset-1 ring-offset-muted"
							title={`${hiddenAvatarCount} more signer${hiddenAvatarCount === 1 ? "" : "s"}`}
						>
							+{hiddenAvatarCount}
						</span>
					) : null}
				</div>
			</button>
			{expanded ? (
				<ul
					id={listId}
					className="divide-border/60 border-border/60 divide-y border-t px-2.5 pb-1.5"
				>
					{parties.map((party, index) => {
						const name = reviewFileSignerDisplayName(party, index)
						const statusLabel = reviewFileSignerStatusLabel(party)
						const appearanceLabel = reviewFileSignerAppearanceLabel(party)
						const secondary = reviewFileSignerSecondaryLine(party, index, signingMode)
						return (
							<li
								key={`${name}-${index}`}
								className="flex min-w-0 items-start gap-2 py-1.5"
							>
								<SignerAvatar
									name={name}
									preSigned={isReviewFileSignerPreSigned(party)}
									size="sm"
								/>
								<div className="min-w-0 flex-1">
									<p className="truncate text-xs font-medium" title={name}>
										{name}
									</p>
									{secondary ? (
										<p className="text-muted-foreground truncate text-[11px]" title={secondary}>
											{secondary}
										</p>
									) : null}
								</div>
								{appearanceLabel ? (
									<Badge variant="outline" className="h-5 shrink-0 px-1.5 text-[0.625rem] font-normal">
										{appearanceLabel}
									</Badge>
								) : null}
								{statusLabel ? (
									<Badge
										variant={party.signingStatus === "to_sign" ? "secondary" : "outline"}
										className="h-5 shrink-0 px-1.5 text-[0.625rem] font-normal"
									>
										{statusLabel}
									</Badge>
								) : null}
							</li>
						)
					})}
				</ul>
			) : null}
		</div>
	)
}