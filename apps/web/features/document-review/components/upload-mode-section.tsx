"use client"

import { Building02Icon, UserMultiple02Icon, Video01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon, type IconSvgElement } from "@hugeicons/react"

import type { HybridParticipant } from "@repo/contracts"

import { cn } from "@/core/lib/utils"
import { tourAnchors } from "@/features/guided-tours/lib/tour-ids"

import {
	APPOINTMENT_PURPOSE_OPTIONS,
	HYBRID_CLIENT_APPEARANCE_OPTIONS,
	reviewSessionModesForPurpose,
	type WizardAppointmentPurpose,
	type WizardClientAppearanceMode,
	type WizardSessionMode,
} from "../lib/constants"
import { HybridParticipantsEditor } from "./hybrid-participants-editor"
import { SharedSessionAdmissionNotice } from "./shared-session-admission-notice"

function ChoiceCard({
	selected,
	title,
	description,
	icon,
	onClick,
}: {
	selected: boolean
	title: string
	description?: string
	icon?: IconSvgElement
	onClick: () => void
}) {
	return (
		<button
			type="button"
			onClick={onClick}
			aria-pressed={selected}
			className={cn(
				"hover:bg-muted/50 flex w-full items-start gap-3 rounded-xl border p-3.5 text-left transition-colors",
				selected
					? "border-primary bg-primary/5 ring-primary/25 shadow-sm ring-1"
					: "border-border/80 bg-background"
			)}
		>
			<span
				className={cn(
					"mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg border",
					selected
						? "border-primary/40 bg-primary text-primary-foreground"
						: "border-border bg-muted/40 text-muted-foreground"
				)}
			>
				{icon ? (
					<HugeiconsIcon icon={icon} strokeWidth={1.75} className="size-4" />
				) : (
					<span
						className={cn(
							"size-2.5 rounded-full",
							selected ? "bg-primary-foreground" : "bg-muted-foreground/40"
						)}
					/>
				)}
			</span>
			<span className="min-w-0 space-y-0.5">
				<span className="block text-sm font-semibold tracking-tight">{title}</span>
				{description ? (
					<span className="text-muted-foreground block text-xs leading-relaxed">{description}</span>
				) : null}
			</span>
		</button>
	)
}

function sessionModeIcon(mode: WizardSessionMode): IconSvgElement {
	if (mode === "remote") return Video01Icon
	if (mode === "hybrid") return UserMultiple02Icon
	return Building02Icon
}

export function UploadModeSection({
	appointmentPurpose,
	sessionMode,
	onAppointmentPurposeChange,
	onSessionModeChange,
	clientAppearanceMode = "in_person",
	onClientAppearanceModeChange,
	/** Find a Lawyer consultation booking — purpose/mode are fixed. */
	lockedToConsultationRen = false,
	lockedToNotarizationRen = false,
	lockedPurpose,
	hybridParticipants,
	onHybridParticipantsChange,
	hybridParticipantsDisabled = false,
	purposeOnly = false,
}: {
	appointmentPurpose: WizardAppointmentPurpose
	sessionMode: WizardSessionMode | null
	onAppointmentPurposeChange: (purpose: WizardAppointmentPurpose) => void
	onSessionModeChange: (mode: WizardSessionMode) => void
	clientAppearanceMode?: WizardClientAppearanceMode
	onClientAppearanceModeChange?: (mode: WizardClientAppearanceMode) => void
	lockedToConsultationRen?: boolean
	lockedToNotarizationRen?: boolean
	/**
	 * The service is settled, the session mode is not.
	 *
	 * Set when the upload was started from the Notarizations or Consultations tab, which
	 * has already said which of the two this is. Unlike the `*Ren` locks it leaves the
	 * session-mode choice alone, so a notarization started from its own tab can still be
	 * remote, in-person or hybrid.
	 */
	lockedPurpose?: WizardAppointmentPurpose
	/** Hybrid only: extra principals/witnesses and their IEN/REN mode. */
	hybridParticipants?: HybridParticipant[]
	onHybridParticipantsChange?: (next: HybridParticipant[]) => void
	hybridParticipantsDisabled?: boolean
	/**
	 * FEAT-033 notarization Step 2: each document picks its own mode, so only the
	 * Notarization / Consultation choice is shown here (nothing when it is fixed).
	 */
	purposeOnly?: boolean
}) {
	const effectivePurpose = lockedPurpose ?? appointmentPurpose
	const sessionModeOptions = reviewSessionModesForPurpose(effectivePurpose)
	const showHybridAppearance =
		sessionMode === "hybrid" && typeof onClientAppearanceModeChange === "function"
	// "Mode" alone did not say mode of what. The purpose is pickable right below when it
	// is not locked, so the heading follows the choice instead of always saying notarization.
	const selectModeLabel =
		effectivePurpose === "consultation"
			? "Select Mode of Consultation"
			: "Select Mode of Notarization"

	if (purposeOnly) {
		if (lockedToConsultationRen || lockedToNotarizationRen || lockedPurpose) return null
		return (
			<section className="space-y-3">
				<p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">Service</p>
				<div className="grid gap-2 sm:grid-cols-2">
					{APPOINTMENT_PURPOSE_OPTIONS.map(option => (
						<ChoiceCard
							key={option.value}
							selected={appointmentPurpose === option.value}
							title={option.label}
							onClick={() => onAppointmentPurposeChange(option.value)}
						/>
					))}
				</div>
			</section>
		)
	}

	if (lockedToConsultationRen || lockedToNotarizationRen) {
		return (
			<section id={tourAnchors.notarizationMode} className="space-y-3">
				{/* Fixed here, so the heading names the mode without inviting a choice. */}
				<p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
					Mode of {lockedToNotarizationRen ? "Notarization" : "Consultation"}
				</p>
				<div className="border-primary/25 bg-primary/5 space-y-2 rounded-xl border px-4 py-3">
					{/* REN names remote notarization; a consultation is just a remote video session. */}
					<p className="text-sm font-semibold tracking-tight">
						{lockedToNotarizationRen
							? "Notarization · Remote (REN)"
							: "Consultation · Remote video"}
					</p>
					<p className="text-muted-foreground text-xs leading-relaxed">
						{lockedToNotarizationRen
							? "Upload your document for remote notarization with your selected ENP."
							: "Consultations are remote video sessions. In-person meetings are not available for consultations."}
					</p>
				</div>
				<SharedSessionAdmissionNotice />
			</section>
		)
	}

	return (
		<section id={tourAnchors.notarizationMode} className="space-y-4">
			<p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
				{selectModeLabel}
			</p>
			<div className="space-y-3">
				{lockedPurpose ? null : (
					<div className="grid gap-2 sm:grid-cols-2">
						{APPOINTMENT_PURPOSE_OPTIONS.map(option => (
							<ChoiceCard
								key={option.value}
								selected={appointmentPurpose === option.value}
								title={option.label}
								onClick={() => onAppointmentPurposeChange(option.value)}
							/>
						))}
					</div>
				)}
				<div className="grid gap-2">
					{sessionModeOptions.map(option => (
						<ChoiceCard
							key={option.value}
							selected={sessionMode === option.value}
							title={option.label}
							description={option.description}
							icon={sessionModeIcon(option.value)}
							onClick={() => onSessionModeChange(option.value)}
						/>
					))}
				</div>
				{sessionMode === "remote" || sessionMode === "hybrid" ? (
					<SharedSessionAdmissionNotice />
				) : null}
				{showHybridAppearance ? (
					<div className="space-y-2">
						<p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
							Your appearance
						</p>
						<div className="grid gap-2 sm:grid-cols-2">
							{HYBRID_CLIENT_APPEARANCE_OPTIONS.map(option => (
								<ChoiceCard
									key={option.value}
									selected={clientAppearanceMode === option.value}
									title={option.label}
									description={option.description}
									icon={option.value === "remote" ? Video01Icon : Building02Icon}
									onClick={() => onClientAppearanceModeChange(option.value)}
								/>
							))}
						</div>
					</div>
				) : null}
				{showHybridAppearance && hybridParticipants && onHybridParticipantsChange ? (
					<HybridParticipantsEditor
						value={hybridParticipants}
						onChange={onHybridParticipantsChange}
						clientMode={clientAppearanceMode}
						disabled={hybridParticipantsDisabled}
					/>
				) : null}
			</div>
		</section>
	)
}
