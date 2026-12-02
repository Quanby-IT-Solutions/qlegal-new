"use client"

import * as React from "react"
import {
	ArrowDown01Icon,
	ArrowUp01Icon,
	SecurityCheckIcon,
	Video01Icon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import type { NotaryDirectoryEntry } from "@repo/contracts"

import { Avatar, AvatarFallback, AvatarImage } from "@/core/components/ui/avatar"
import { Badge } from "@/core/components/ui/badge"
import {
	Tooltip,
	TooltipContent,
	TooltipProvider,
	TooltipTrigger,
} from "@/core/components/ui/tooltip"
import { formatDirectoryLocation } from "@/core/lib/directory-location"
import { resolveProfilePhotoSrc } from "@/core/lib/profile-photo-url"
import { cn } from "@/core/lib/utils"
import type { BookingPurpose } from "@/features/consultation/lib/consultation-booking"

import { ConsultationProfileChatQr } from "./consultation-profile-chat-qr"
import {
	ConsultationScheduleGrid,
	type ConsultationSlotSelection,
} from "./consultation-schedule-grid"

const MAX_VISIBLE_SPECIALIZATIONS = 3
const BIONOTE_COLLAPSE_CHARS = 360

export type ConsultationProfessionalKind = "lawyer" | "enp"

export function lawyerDisplayName(entry: NotaryDirectoryEntry): string {
	return `Atty. ${entry.firstName} ${entry.lastName}`.trim()
}

export function lawyerLocation(entry: NotaryDirectoryEntry): string {
	return formatDirectoryLocation(entry)
}

interface ConsultationLawyerCardProps {
	lawyer: NotaryDirectoryEntry
	kind: ConsultationProfessionalKind
	purpose?: BookingPurpose
	onSelectSlot: (lawyer: NotaryDirectoryEntry, slot: ConsultationSlotSelection) => void
	/** Opens the chat modal for this professional over the directory. */
	onChat?: (lawyer: NotaryDirectoryEntry, kind: ConsultationProfessionalKind) => void
	/** T-014: firm-workspace pool shows the ENP's enterprise name chip (never an email). */
	showEnterprise?: boolean
}

export function ConsultationLawyerCard({
	lawyer,
	kind,
	purpose = "consultation",
	onSelectSlot,
	onChat,
	showEnterprise = false,
}: ConsultationLawyerCardProps) {
	const [bioExpanded, setBioExpanded] = React.useState(false)
	const displayName = lawyerDisplayName(lawyer)
	const initials = `${lawyer.firstName.charAt(0)}${lawyer.lastName.charAt(0)}`.toUpperCase() || "?"
	const avatarSrc = resolveProfilePhotoSrc(lawyer.avatarUrl)
	const specializations = lawyer.legalSpecializations ?? []
	const isNotarization = purpose === "notarization"
	const bionote =
		lawyer.bionote?.trim() ||
		(kind === "enp"
			? "This electronic notary has not added a bionote yet."
			: "This lawyer has not added a bionote yet.")
	const bioIsLong = bionote.length > BIONOTE_COLLAPSE_CHARS

	return (
		<article className="bg-card border-border/70 grid overflow-hidden rounded-2xl border shadow-sm lg:grid-cols-[188px_minmax(0,1fr)_minmax(360px,0.88fr)]">
			<div className="flex min-h-full min-w-0 flex-row flex-wrap items-center justify-center gap-4 border-b p-4 sm:p-5 lg:flex-col lg:justify-start lg:border-r lg:border-b-0">
				<Avatar className="ring-border/60 size-24 shrink-0 rounded-2xl ring-1 after:hidden sm:size-32">
					{avatarSrc ? (
						<AvatarImage src={avatarSrc} alt="" className="rounded-2xl object-cover" />
					) : null}
					<AvatarFallback className="bg-primary/10 text-primary rounded-2xl text-3xl font-semibold">
						{initials}
					</AvatarFallback>
				</Avatar>
				<ConsultationProfileChatQr
					userId={lawyer.id}
					name={displayName}
					kind={kind}
					purpose={purpose}
					onChat={() => onChat?.(lawyer, kind)}
					className="mt-auto"
					stacked
					mobileProfileRow
				/>
			</div>
			<div className="flex min-w-0 flex-col gap-5 p-5 sm:p-6">
				<div className="min-w-0 space-y-3">
					<div className="space-y-1.5">
						<div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
							<h2
								className="text-foreground min-w-0 text-xl font-bold tracking-tight break-words sm:text-2xl"
								title={displayName}
							>
								{displayName}
							</h2>
							{kind === "lawyer" ? (
								<Badge
									variant="secondary"
									className="h-6 shrink-0 rounded-full px-2.5 text-xs font-semibold"
								>
									Lawyer
								</Badge>
							) : null}
							{lawyer.isOnline ? (
								<span className="inline-flex items-center gap-1.5 text-sm font-medium whitespace-nowrap text-emerald-700 dark:text-emerald-300">
									<span className="relative flex size-2" aria-hidden>
										<span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-400 opacity-75 motion-reduce:hidden" />
										<span className="relative inline-flex size-2 rounded-full bg-emerald-500" />
									</span>
									Online now
								</span>
							) : (
								<span className="text-muted-foreground inline-flex items-center gap-1.5 text-sm font-medium whitespace-nowrap">
									<span className="bg-muted-foreground/50 size-2 rounded-full" aria-hidden />
									Offline
								</span>
							)}
						</div>
						<div className="text-muted-foreground flex flex-wrap items-center gap-2 text-sm sm:text-base">
							<span>{lawyerLocation(lawyer)}</span>
							{kind === "enp" ? (
								<Badge variant="default" className="h-6 rounded-full px-2.5 text-xs font-semibold">
									ENP
								</Badge>
							) : null}
							{showEnterprise && lawyer.enterpriseName ? (
								<span className="bg-primary/12 text-primary dark:text-foreground inline-flex h-6 items-center rounded-full px-2.5 text-xs font-medium">
									{lawyer.enterpriseName}
								</span>
							) : null}
						</div>
					</div>

					{specializations.length > 0 ? (
						<div className="flex flex-wrap gap-2">
							{specializations.slice(0, MAX_VISIBLE_SPECIALIZATIONS).map(item => (
								<Badge
									key={item}
									variant="outline"
									className="h-7 rounded-full px-3 text-xs font-normal"
								>
									{item}
								</Badge>
							))}
							{specializations.length > MAX_VISIBLE_SPECIALIZATIONS ? (
								<TooltipProvider delay={150}>
									<Tooltip>
										<TooltipTrigger
											render={
												<Badge
													variant="outline"
													className="hover:bg-primary/10 hover:border-primary/40 h-7 cursor-help rounded-full px-3 text-xs font-medium transition-colors"
												>
													+{specializations.length - MAX_VISIBLE_SPECIALIZATIONS}
												</Badge>
											}
										/>
										<TooltipContent side="top" align="start" className="block p-3">
											<p className="mb-1 font-semibold">More areas of practice</p>
											<ul className="text-background/80 space-y-0.5">
												{specializations.slice(MAX_VISIBLE_SPECIALIZATIONS).map(item => (
													<li key={item}>{item}</li>
												))}
											</ul>
										</TooltipContent>
									</Tooltip>
								</TooltipProvider>
							) : null}
						</div>
					) : null}

					<div className="flex flex-wrap gap-2">
						{kind === "enp" ? (
							<span
								title="Supreme Court-commissioned Electronic Notary Public. The facility, not the ENP, is the accredited body."
								className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 px-3 py-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400"
							>
								<HugeiconsIcon
									icon={SecurityCheckIcon}
									strokeWidth={2}
									className="size-4"
									aria-hidden
								/>
								Supreme Court commissioned
							</span>
						) : null}
						{/*
						 * One accreditation badge, with its words. This row used to draw the same
						 * fact twice for an ENP — an emerald shield with no text at all beside an
						 * "SC Accredited" pill — so the reader met a wordless icon and a piece of
						 * jargon where one labelled claim belongs. The title spells the acronym
						 * out for whoever hovers or reads by screen reader.
						 */}
						{/* No review pill: the platform does not store reviews yet, so every card
							    would read "No reviews yet" — a feature-shaped empty state. */}
					</div>
				</div>

				<div className="border-border/70 flex items-center gap-4 border-y py-4">
					<span className="bg-primary/10 text-primary flex size-11 shrink-0 items-center justify-center rounded-xl">
						<HugeiconsIcon icon={Video01Icon} strokeWidth={1.8} className="size-5" aria-hidden />
					</span>
					<div className="min-w-0">
						<p className="text-foreground font-semibold">
							{isNotarization ? "Online notarization" : "Online consultation"}
						</p>
						<p className="text-muted-foreground text-sm">
							{isNotarization
								? "Notarize your documents online, anywhere in the Philippines."
								: `Meet with your ${kind === "enp" ? "ENP" : "lawyer"} online, anywhere in the Philippines.`}
						</p>
					</div>
				</div>

				<div className="bg-primary/5 space-y-2 rounded-xl p-4">
					<h3 className="text-primary text-base font-semibold">
						About the {kind === "enp" ? "ENP" : "lawyer"}
					</h3>
					<p
						className={cn(
							"text-muted-foreground text-sm leading-relaxed whitespace-pre-wrap",
							bioIsLong && !bioExpanded && "line-clamp-6"
						)}
					>
						{bionote}
					</p>
					{bioIsLong ? (
						<button
							type="button"
							onClick={() => setBioExpanded(value => !value)}
							aria-expanded={bioExpanded}
							className="text-primary inline-flex items-center gap-1 text-sm font-semibold hover:underline"
						>
							{bioExpanded ? "Show less" : "Read more"}
							<HugeiconsIcon
								icon={bioExpanded ? ArrowUp01Icon : ArrowDown01Icon}
								strokeWidth={2}
								className="size-4"
								aria-hidden
							/>
						</button>
					) : null}
				</div>
			</div>
			<div className="border-border/70 min-w-0 border-t lg:border-t-0 lg:border-l">
				<ConsultationScheduleGrid
					enpId={lawyer.id}
					purpose={purpose}
					onSelectSlot={slot => onSelectSlot(lawyer, slot)}
				/>
			</div>
		</article>
	)
}
