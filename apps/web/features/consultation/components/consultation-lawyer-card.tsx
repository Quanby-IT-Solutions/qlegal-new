"use client"

import * as React from "react"
import {
	ArrowDown01Icon,
	ArrowUp01Icon,
	SecurityCheckIcon,
	StarIcon,
	Video01Icon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import type { NotaryDirectoryEntry } from "@repo/contracts"

import { Avatar, AvatarFallback, AvatarImage } from "@/core/components/ui/avatar"
import { Badge } from "@/core/components/ui/badge"
import { formatDirectoryLocation } from "@/core/lib/directory-location"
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
}

export function ConsultationLawyerCard({
	lawyer,
	kind,
	purpose = "consultation",
	onSelectSlot,
	onChat,
}: ConsultationLawyerCardProps) {
	const [bioExpanded, setBioExpanded] = React.useState(false)
	const displayName = lawyerDisplayName(lawyer)
	const initials = `${lawyer.firstName.charAt(0)}${lawyer.lastName.charAt(0)}`.toUpperCase() || "?"
	const specializations = lawyer.legalSpecializations ?? []
	const isNotarization = purpose === "notarization"
	const bionote =
		lawyer.bionote?.trim() ||
		(kind === "enp"
			? "This electronic notary has not added a bionote yet."
			: "This lawyer has not added a bionote yet.")
	const bioIsLong = bionote.length > BIONOTE_COLLAPSE_CHARS

	return (
		<article className="bg-card border-border/70 grid overflow-hidden rounded-2xl border shadow-sm lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
			<div className="flex min-w-0 flex-col gap-5 p-5 sm:p-6">
				<div className="flex min-w-0 flex-col gap-4 sm:flex-row sm:gap-5">
					<Avatar className="ring-border/60 size-24 shrink-0 rounded-2xl ring-1 after:hidden sm:size-32">
						{lawyer.avatarUrl ? (
							<AvatarImage src={lawyer.avatarUrl} alt="" className="rounded-2xl object-cover" />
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
					/>

					<div className="min-w-0 flex-1 space-y-3">
						<div className="space-y-1">
							<div className="flex min-w-0 items-center gap-2">
								<h2
									className="text-foreground truncate text-xl font-bold tracking-tight sm:text-2xl"
									title={displayName}
								>
									{displayName}
								</h2>
								<Badge
									variant={kind === "enp" ? "default" : "secondary"}
									className="h-6 shrink-0 rounded-full px-2.5 text-xs font-semibold"
								>
									{kind === "enp" ? "ENP" : "Lawyer"}
								</Badge>
							</div>
							<p className="text-muted-foreground flex flex-wrap items-center gap-x-3 gap-y-1 text-sm sm:text-base">
								{lawyerLocation(lawyer)}
								{lawyer.isOnline ? (
									<span className="inline-flex items-center gap-1.5 text-sm font-medium whitespace-nowrap text-emerald-600">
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
							</p>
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
									<Badge
										variant="outline"
										className="h-7 rounded-full px-3 text-xs font-normal"
										title={specializations.slice(MAX_VISIBLE_SPECIALIZATIONS).join(", ")}
									>
										+{specializations.length - MAX_VISIBLE_SPECIALIZATIONS}
									</Badge>
								) : null}
							</div>
						) : null}

						<div className="flex flex-wrap gap-2">
							{/*
							 * One accreditation badge, with its words. This row used to draw the same
							 * fact twice for an ENP — an emerald shield with no text at all beside an
							 * "SC Accredited" pill — so the reader met a wordless icon and a piece of
							 * jargon where one labelled claim belongs. The title spells the acronym
							 * out for whoever hovers or reads by screen reader.
							 */}
							{kind === "enp" ? (
								<span
									title="Commissioned Electronic Notary Public, accredited by the Supreme Court of the Philippines"
									className="inline-flex items-center gap-1.5 rounded-md bg-emerald-500/10 px-2.5 py-1 text-xs font-medium text-emerald-700 dark:text-emerald-400"
								>
									<HugeiconsIcon
										icon={SecurityCheckIcon}
										strokeWidth={2}
										className="size-4"
										aria-hidden
									/>
									Supreme Court Accredited
								</span>
							) : null}
							{/*
							 * Zero reviews is a neutral fact, not a caution: the amber "New to …" pill
							 * read like a warning sticker on exactly the professionals who need their
							 * first booking.
							 */}
							<span className="bg-muted text-foreground inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium tabular-nums">
								<HugeiconsIcon
									icon={StarIcon}
									strokeWidth={0}
									className="size-4 fill-amber-400 text-amber-400"
									aria-hidden
								/>
								{lawyer.reviewCount > 0
									? `${lawyer.rating.toFixed(2)} · ${lawyer.reviewCount} reviews`
									: "No reviews yet"}
							</span>
						</div>
					</div>
				</div>
				<div className="border-border/60 flex items-start gap-4 border-y py-4">
					<span className="bg-primary/10 text-primary flex size-11 shrink-0 items-center justify-center rounded-xl">
						<HugeiconsIcon icon={Video01Icon} strokeWidth={1.8} className="size-5" aria-hidden />
					</span>
					<div className="min-w-0">
						<p className="text-foreground font-semibold">
							{isNotarization ? "Remote notarization" : "Online consultation"}
						</p>
						<p className="text-muted-foreground text-sm">
							{isNotarization
								? "Notarize your documents online, anywhere in the Philippines."
								: `Meet with your ${kind === "enp" ? "ENP" : "lawyer"} online, anywhere in the Philippines.`}
						</p>
					</div>
				</div>

				<div className="space-y-2">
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
