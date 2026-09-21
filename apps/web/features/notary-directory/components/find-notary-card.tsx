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

function StatusBadges({
	notary,
	isRecent,
}: {
	notary: FindNotarySample
	isRecent: boolean
}) {
	return (
		<div className="flex flex-wrap items-center gap-1.5">
			<Badge
				variant="secondary"
				className={cn(
					"h-5 gap-1.5 border-0 px-2 text-[0.65rem] font-medium",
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
					className="bg-primary/8 text-primary h-5 border-0 px-2 text-[0.65rem] font-medium"
				>
					Recent session
				</Badge>
			) : null}
		</div>
	)
}

function RateRows({
	notary,
	className,
}: {
	notary: FindNotarySample
	className?: string
}) {
	return (
		<div className={cn("bg-muted/45 space-y-1.5 rounded-lg px-3 py-2", className)}>
			<p className="flex items-baseline justify-between gap-3">
				<span className="text-muted-foreground text-[0.7rem]">Notarization</span>
				<span className="text-foreground text-[0.7rem] font-semibold tabular-nums">
					{formatPhpRate(notary.notarizationRate)}
					<span className="text-muted-foreground font-normal"> / doc</span>
				</span>
			</p>
			<p className="flex items-baseline justify-between gap-3">
				<span className="text-muted-foreground text-[0.7rem]">Consultation</span>
				<span className="text-foreground text-[0.7rem] font-semibold tabular-nums">
					{formatPhpRate(notary.consultationRate)}
					<span className="text-muted-foreground font-normal"> / 30 min</span>
				</span>
			</p>
		</div>
	)
}

function ActionButtons({
	notary,
	canRate,
	sideBySideSecondary,
	onViewProfile,
	onBook,
	onRate,
}: {
	notary: FindNotarySample
	canRate: boolean
	sideBySideSecondary: boolean
	onViewProfile: (notary: FindNotarySample) => void
	onBook: (notary: FindNotarySample) => void
	onRate?: (notary: FindNotarySample) => void
}) {
	return (
		<>
			<Button
				type="button"
				size="sm"
				className="w-full gap-1.5 px-2.5"
				onClick={() => onBook(notary)}
			>
				<HugeiconsIcon
					icon={Calendar03Icon}
					strokeWidth={1.75}
					className="size-3.5 shrink-0"
					aria-hidden
				/>
				<span className="truncate">Book Now</span>
			</Button>

			{canRate && onRate && sideBySideSecondary ? (
				<div className="flex gap-1.5">
					<Button
						type="button"
						variant="outline"
						size="sm"
						className="min-w-0 flex-1 px-2.5"
						onClick={() => onViewProfile(notary)}
					>
						<span className="truncate">View Profile</span>
					</Button>
					<Button
						type="button"
						variant="outline"
						size="sm"
						className="text-foreground min-w-0 flex-1 gap-1 px-2.5"
						onClick={() => onRate(notary)}
					>
						<HugeiconsIcon
							icon={StarIcon}
							strokeWidth={1.75}
							className="size-3.5 shrink-0 text-amber-500"
							aria-hidden
						/>
						<span className="truncate">Rate</span>
					</Button>
				</div>
			) : (
				<>
					<Button
						type="button"
						variant="outline"
						size="sm"
						className="w-full px-2.5"
						onClick={() => onViewProfile(notary)}
					>
						<span className="truncate">View Profile</span>
					</Button>
					{canRate && onRate ? (
						<Button
							type="button"
							variant="outline"
							size="sm"
							className="text-foreground w-full gap-1.5 px-2.5"
							onClick={() => onRate(notary)}
						>
							<HugeiconsIcon
								icon={StarIcon}
								strokeWidth={1.75}
								className="size-3.5 shrink-0 text-amber-500"
								aria-hidden
							/>
							<span className="truncate">Rate</span>
						</Button>
					) : null}
				</>
			)}
		</>
	)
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

	if (isList) {
		return (
			<article className="border-border/70 bg-card flex flex-col gap-3 rounded-xl border p-3.5 shadow-xs transition-shadow hover:shadow-sm sm:flex-row sm:items-center sm:gap-4 sm:p-4">
				<div className="flex min-w-0 flex-1 items-start gap-3">
					<Avatar className="size-12 shrink-0 ring-1 ring-border/60 after:hidden">
						{notary.avatarUrl ? <AvatarImage src={notary.avatarUrl} alt="" /> : null}
						<AvatarFallback className="bg-primary/10 text-primary text-sm font-semibold">
							{notary.initials}
						</AvatarFallback>
					</Avatar>

					<div className="min-w-0 flex-1 space-y-1.5">
						<StatusBadges notary={notary} isRecent={isRecent} />
						<div className="min-w-0 space-y-0.5">
							<h3 className="text-foreground truncate text-sm leading-snug font-semibold tracking-tight">
								{notary.displayName}
							</h3>
							<p className="text-muted-foreground truncate text-xs">
								{notary.title} · {notary.commissionArea}
							</p>
						</div>
						<p className="text-foreground flex items-center gap-1.5 text-xs font-medium">
							<HugeiconsIcon
								icon={StarIcon}
								strokeWidth={0}
								className="size-3.5 fill-amber-400 text-amber-400"
								aria-hidden
							/>
							<span className="tabular-nums">{notary.rating.toFixed(1)}</span>
							<span className="text-muted-foreground font-normal">
								{notary.reviewCount > 0
									? `· ${notary.reviewCount} reviews`
									: "· Registered ENP"}
							</span>
						</p>
					</div>
				</div>

				<RateRows
					notary={notary}
					className="w-full shrink-0 sm:w-44"
				/>

				<div className="flex w-full shrink-0 flex-col gap-1.5 sm:w-36">
					<ActionButtons
						notary={notary}
						canRate={canRate}
						sideBySideSecondary={false}
						onViewProfile={onViewProfile}
						onBook={onBook}
						onRate={onRate}
					/>
				</div>
			</article>
		)
	}

	return (
		<article className="border-border/70 bg-card flex flex-col overflow-hidden rounded-xl border shadow-xs transition-shadow hover:shadow-sm">
			<div className="flex min-w-0 flex-1 flex-col gap-3.5 p-4 pb-3">
				<div className="flex items-start gap-3">
					<Avatar className="size-14 shrink-0 ring-1 ring-border/60 after:hidden">
						{notary.avatarUrl ? <AvatarImage src={notary.avatarUrl} alt="" /> : null}
						<AvatarFallback className="bg-primary/10 text-primary text-sm font-semibold">
							{notary.initials}
						</AvatarFallback>
					</Avatar>

					<div className="min-w-0 flex-1 space-y-1.5">
						<StatusBadges notary={notary} isRecent={isRecent} />
						<div className="min-w-0 space-y-0.5">
							<h3 className="text-foreground truncate text-[0.95rem] leading-snug font-semibold tracking-tight">
								{notary.displayName}
							</h3>
							<p className="text-muted-foreground truncate text-xs">
								{notary.title} · {notary.commissionArea}
							</p>
						</div>
						<p className="text-foreground flex items-center gap-1.5 text-xs font-medium">
							<HugeiconsIcon
								icon={StarIcon}
								strokeWidth={0}
								className="size-3.5 fill-amber-400 text-amber-400"
								aria-hidden
							/>
							<span className="tabular-nums">{notary.rating.toFixed(1)}</span>
							<span className="text-muted-foreground font-normal">
								{notary.reviewCount > 0
									? `· ${notary.reviewCount} reviews`
									: "· Registered ENP"}
							</span>
						</p>
					</div>
				</div>

				<RateRows notary={notary} />
			</div>

			<div className="border-border/60 flex flex-col gap-1.5 border-t px-4 pt-3 pb-3.5">
				<ActionButtons
					notary={notary}
					canRate={canRate}
					sideBySideSecondary
					onViewProfile={onViewProfile}
					onBook={onBook}
					onRate={onRate}
				/>
			</div>
		</article>
	)
}
