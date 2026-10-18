"use client"

import { StarIcon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { CONSULTATION_RATE_PHP_PER_STEP, type NotaryDirectoryEntry } from "@repo/contracts"

import { Avatar, AvatarFallback, AvatarImage } from "@/core/components/ui/avatar"
import { Badge } from "@/core/components/ui/badge"
import { cn } from "@/core/lib/utils"
import type { BookingPurpose } from "@/features/consultation/lib/consultation-booking"
import { formatPhpRate } from "@/features/notary-directory/lib/find-notary-sample"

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
}

export function ConsultationLawyerCard({
	lawyer,
	kind,
	purpose = "consultation",
	onSelectSlot,
}: ConsultationLawyerCardProps) {
	const displayName = lawyerDisplayName(lawyer)
	const initials = `${lawyer.firstName.charAt(0)}${lawyer.lastName.charAt(0)}`.toUpperCase() || "?"
	const specializations = lawyer.legalSpecializations ?? []

	return (
		<article className="bg-card border-border/70 grid overflow-hidden rounded-2xl border shadow-sm md:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
			<div className="flex min-w-0 flex-col gap-4 p-4 sm:p-5">
				<div className="flex min-w-0 gap-4">
					<Avatar className="ring-border/60 size-24 shrink-0 rounded-xl ring-1 after:hidden sm:size-32">
						{lawyer.avatarUrl ? (
							<AvatarImage src={lawyer.avatarUrl} alt="" className="rounded-xl object-cover" />
						) : null}
						<AvatarFallback className="bg-primary/10 text-primary rounded-xl text-2xl font-semibold">
							{initials}
						</AvatarFallback>
					</Avatar>

					<div className="min-w-0 flex-1 space-y-2">
						<div className="space-y-0.5">
							<div className="flex min-w-0 items-center gap-2">
								<h2 className="text-foreground truncate text-lg font-semibold tracking-tight sm:text-xl">
									{displayName}
								</h2>
								<Badge
									variant={kind === "enp" ? "default" : "secondary"}
									className="h-5 shrink-0 px-2 text-[0.7rem]"
								>
									{kind === "enp" ? "ENP" : "Lawyer"}
								</Badge>
							</div>
							<p className="text-muted-foreground flex items-center gap-2 text-sm">
								{lawyerLocation(lawyer)}
								{lawyer.isOnline ? (
									<span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-600">
										<span className="size-1.5 rounded-full bg-emerald-500" aria-hidden />
										Online
									</span>
								) : null}
							</p>
						</div>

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
								{purpose === "consultation" ? (
									<div>
										<p className="text-muted-foreground text-xs">Estimated rates</p>
										<div className="mt-1 flex items-end gap-6">
											<div>
												<p className="text-foreground text-base font-semibold tabular-nums">
													{formatPhpRate(CONSULTATION_RATE_PHP_PER_STEP)}
												</p>
												<p className="text-muted-foreground text-xs">30 min</p>
											</div>
											<div>
												<p className="text-foreground text-base font-semibold tabular-nums">
													{formatPhpRate(CONSULTATION_RATE_PHP_PER_STEP * 2)}
												</p>
												<p className="text-muted-foreground text-xs">60 min</p>
											</div>
										</div>
									</div>
								) : null}
							</div>
						</div>
					</div>
				</div>
				<div className="border-border/60 space-y-1.5 border-t pt-3">
					<h3 className="text-foreground text-sm font-semibold">
						About the {kind === "enp" ? "ENP" : "lawyer"}
					</h3>
					<p className="text-muted-foreground text-xs leading-relaxed whitespace-pre-wrap">
						{lawyer.bionote?.trim() ||
							(kind === "enp"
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
