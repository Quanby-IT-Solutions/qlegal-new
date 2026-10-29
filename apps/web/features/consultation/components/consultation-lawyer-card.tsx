"use client"

import { StarIcon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import type { NotaryDirectoryEntry } from "@repo/contracts"

import { Avatar, AvatarFallback, AvatarImage } from "@/core/components/ui/avatar"
import { Badge } from "@/core/components/ui/badge"
import { cn } from "@/core/lib/utils"
import type { BookingPurpose } from "@/features/consultation/lib/consultation-booking"

import { ConsultationProfileChatQr } from "./consultation-profile-chat-qr"
import {
	ConsultationScheduleGrid,
	type ConsultationSlotSelection,
} from "./consultation-schedule-grid"

const MAX_VISIBLE_SPECIALIZATIONS = 4

export type ConsultationProfessionalKind = "lawyer" | "enp"

export function lawyerDisplayName(entry: NotaryDirectoryEntry): string {
	return `Atty. ${entry.firstName} ${entry.lastName}`.trim()
}

export function lawyerLocation(entry: NotaryDirectoryEntry): string {
	return [entry.city, entry.province].filter(part => part?.trim()).join(", ") || "Philippines"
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
	const displayName = lawyerDisplayName(lawyer)
	const initials = `${lawyer.firstName.charAt(0)}${lawyer.lastName.charAt(0)}`.toUpperCase() || "?"
	const specializations = lawyer.legalSpecializations ?? []

	return (
		<article className="bg-card border-border/70 grid overflow-hidden rounded-2xl border shadow-sm md:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
			<div className="flex min-w-0 flex-col gap-4 p-4 sm:p-5">
				<div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
					<h2 className="text-foreground min-w-0 text-lg leading-snug font-semibold tracking-tight break-words sm:text-xl">
						{displayName}
					</h2>
					{/*
					 * Everyone in this directory is a lawyer, so "Lawyer" vs "ENP" named no
					 * difference the reader could use — and what it actually tracked was a live
					 * notarial commission, which is to say the absent badge covered expired,
					 * suspended and revoked commissions alongside never-commissioned ones. The
					 * one thing a client can act on is that this person could also notarize the
					 * document afterwards, so that is what it now says.
					 */}
					{kind === "enp" ? (
						<Badge variant="default" className="h-5 shrink-0 px-2 text-[0.7rem]">
							Also notarizes
						</Badge>
					) : null}
				</div>
				<div className="flex min-w-0 gap-3 sm:gap-4">
					<Avatar className="ring-border/60 size-24 shrink-0 rounded-xl ring-1 after:hidden sm:size-32">
						{lawyer.avatarUrl ? (
							<AvatarImage src={lawyer.avatarUrl} alt="" className="rounded-xl object-cover" />
						) : null}
						<AvatarFallback className="bg-primary/10 text-primary rounded-xl text-2xl font-semibold">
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

					<div className="min-w-0 flex-1 space-y-2">
						<p className="text-muted-foreground flex flex-wrap items-center gap-x-2 gap-y-1 text-sm break-words">
							<span className="min-w-0 break-words">{lawyerLocation(lawyer)}</span>
							{lawyer.isOnline ? (
								<span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-600">
									<span className="size-1.5 rounded-full bg-emerald-500" aria-hidden />
									Online
								</span>
							) : null}
						</p>

						{specializations.length > 0 ? (
							<div className="flex flex-wrap gap-1.5">
								{specializations.slice(0, MAX_VISIBLE_SPECIALIZATIONS).map(item => (
									<Badge
										key={item}
										variant="outline"
										className="h-5 px-2 text-[0.7rem] font-normal"
									>
										{item}
									</Badge>
								))}
								{specializations.length > MAX_VISIBLE_SPECIALIZATIONS ? (
									<Badge variant="outline" className="h-5 px-2 text-[0.7rem] font-normal">
										+{specializations.length - MAX_VISIBLE_SPECIALIZATIONS}
									</Badge>
								) : null}
							</div>
						) : null}

						<div className="space-y-1 pt-1">
							<p className="text-foreground text-sm font-medium">
								{purpose === "notarization" ? "Remote notarization" : "Online consultation"}
							</p>
							<div className="flex flex-wrap items-end gap-x-6 gap-y-1">
								<div>
									<p
										className={cn(
											"flex items-center gap-1 text-base font-semibold tabular-nums",
											lawyer.reviewCount > 0 ? "text-foreground" : "text-muted-foreground"
										)}
									>
										{lawyer.reviewCount > 0 ? lawyer.rating.toFixed(2) : "New"}
										<HugeiconsIcon
											icon={StarIcon}
											strokeWidth={0}
											className="size-4 fill-amber-400 text-amber-400"
											aria-hidden
										/>
									</p>
									<p className="text-muted-foreground text-xs">
										{lawyer.reviewCount > 0 ? `${lawyer.reviewCount} reviews` : "No reviews yet"}
									</p>
								</div>
							</div>
						</div>
					</div>
				</div>
				<div className="border-border/60 space-y-1.5 border-t pt-3">
					{/*
					 * Follows the directory, not the commission: everyone listed for notarization
					 * is an ENP, and everyone listed for a consultation is a lawyer — including
					 * the commissioned ones. Keying this off `kind` called a commissioned lawyer
					 * something other than a lawyer in the middle of a consultation directory.
					 */}
					<h3 className="text-foreground text-sm font-semibold">
						About the {purpose === "notarization" ? "ENP" : "lawyer"}
					</h3>
					<p className="text-muted-foreground text-xs leading-relaxed whitespace-pre-wrap">
						{lawyer.bionote?.trim() ||
							(purpose === "notarization"
								? "This electronic notary has not added a bionote yet."
								: "This lawyer has not added a bionote yet.")}
					</p>
				</div>
			</div>

			<div className="border-border/70 min-w-0 border-t md:border-t-0 md:border-l">
				<ConsultationScheduleGrid
					enpId={lawyer.id}
					purpose={purpose}
					onSelectSlot={slot => onSelectSlot(lawyer, slot)}
				/>
			</div>
		</article>
	)
}
