"use client"

import { Calendar03Icon, StarIcon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { Avatar, AvatarFallback, AvatarImage } from "@/core/components/ui/avatar"
import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import { cn } from "@/core/lib/utils"

import {
	formatPhpRate,
	type FindNotaryLayout,
	type FindNotarySample,
} from "../lib/find-notary-sample"

interface FindNotaryCardProps {
	notary: FindNotarySample
	layout: FindNotaryLayout
	isRecent?: boolean
	canRate?: boolean
	onViewProfile: (notary: FindNotarySample) => void
	onBook: (notary: FindNotarySample) => void
	onRate?: (notary: FindNotarySample) => void
}

export function FindNotaryCard({
	notary,
	layout,
	isRecent = false,
	canRate = false,
	onViewProfile,
	onBook,
	onRate,
}: FindNotaryCardProps) {
	const isList = layout === "list"

	return (
		<article
			className={cn(
				"border-border/80 bg-card relative flex rounded-xl border shadow-sm",
				isList ? "flex-col gap-4 p-4 sm:flex-row sm:items-center sm:gap-5 sm:p-5" : "flex-col gap-4 p-5"
			)}
		>
			<div
				className={cn(
					"absolute top-3 right-3 z-10 flex flex-col items-end gap-1.5",
					isList && "sm:top-4 sm:right-4"
				)}
			>
				<Badge
					variant="secondary"
					className={cn(
						"gap-1.5 border-0 text-[0.65rem] font-medium",
						notary.isOnline
							? "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300"
							: "bg-muted text-muted-foreground"
					)}
				>
					<span
						className={cn(
							"size-1.5 rounded-full",
							notary.isOnline ? "bg-emerald-500" : "bg-muted-foreground/50"
						)}
						aria-hidden
					/>
					{notary.availabilityLabel}
				</Badge>
				{isRecent ? (
					<Badge
						variant="secondary"
						className="border-0 bg-primary/10 text-primary text-[0.65rem] font-medium"
					>
						Recent session
					</Badge>
				) : null}
			</div>

			<div className={cn("flex min-w-0 gap-4", isList ? "flex-1 sm:pr-4" : "flex-col")}>
				<Avatar
					className={cn("shrink-0 after:hidden", isList ? "size-16 sm:size-[4.5rem]" : "size-20")}
				>
					{notary.avatarUrl ? <AvatarImage src={notary.avatarUrl} alt="" /> : null}
					<AvatarFallback className="bg-primary/10 text-primary text-base font-semibold">
						{notary.initials}
					</AvatarFallback>
				</Avatar>

				<div className={cn("min-w-0 flex-1 space-y-3", !isList && "pr-0")}>
					<div className="space-y-1 pr-28">
						<h3 className="text-foreground text-base font-semibold tracking-tight">
							{notary.displayName}
						</h3>
						<p className="text-muted-foreground text-xs">
							{notary.title} | {notary.commissionArea}
						</p>
						<p className="text-foreground flex items-center gap-1.5 text-sm font-medium">
							<HugeiconsIcon
								icon={StarIcon}
								strokeWidth={1.75}
								className="size-3.5 fill-amber-400 text-amber-400"
								aria-hidden
							/>
							<span>
								{notary.rating.toFixed(1)}{" "}
								<span className="text-muted-foreground font-normal">
									{notary.reviewCount > 0
										? `(${notary.reviewCount} reviews)`
										: "· Registered ENP"}
								</span>
							</span>
						</p>
					</div>

					<div className={cn("space-y-0.5 text-sm", isList && "max-w-sm")}>
						<p className="text-muted-foreground flex flex-wrap justify-between gap-x-3 gap-y-0.5">
							<span>Notarization Rate</span>
							<span className="text-foreground font-medium tabular-nums">
								{formatPhpRate(notary.notarizationRate)} / document
							</span>
						</p>
						<p className="text-muted-foreground flex flex-wrap justify-between gap-x-3 gap-y-0.5">
							<span>Consultation Rate</span>
							<span className="text-foreground font-medium tabular-nums">
								{formatPhpRate(notary.consultationRate)} / 30 minutes
							</span>
						</p>
					</div>
				</div>
			</div>

			<div
				className={cn(
					"flex gap-2",
					isList ? "w-full sm:w-40 sm:shrink-0 sm:flex-col" : "w-full flex-wrap"
				)}
			>
				<Button type="button" className="min-w-0 flex-1 gap-1.5" onClick={() => onBook(notary)}>
					<HugeiconsIcon icon={Calendar03Icon} strokeWidth={1.75} className="size-4" aria-hidden />
					Book Now
				</Button>
				<Button
					type="button"
					variant="outline"
					className="min-w-0 flex-1"
					onClick={() => onViewProfile(notary)}
				>
					View Profile
				</Button>
				{canRate && onRate ? (
					<Button
						type="button"
						variant="secondary"
						className="min-w-0 flex-1 gap-1.5"
						onClick={() => onRate(notary)}
					>
						<HugeiconsIcon icon={StarIcon} strokeWidth={1.75} className="size-3.5" aria-hidden />
						Rate
					</Button>
				) : null}
			</div>
		</article>
	)
}
