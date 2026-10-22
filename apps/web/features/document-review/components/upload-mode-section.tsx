"use client"

import type { Ref } from "react"
import { Building02Icon, UserMultiple02Icon, Video01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon, type IconSvgElement } from "@hugeicons/react"

import type { HybridParticipant } from "@repo/contracts"

import { cn } from "@/core/lib/utils"
import {
	renRecordingAvailable,
	RenRecordingPreferenceCheckbox,
} from "@/features/appointments/components/ren-recording-preference-checkbox"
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
	clientRecordingRequested,
	onClientRecordingRequestedChange,
	recordingHighlighted = false,
	recordingCheckboxRef,
	/** Find a Lawyer consultation booking — purpose/mode are fixed. */
	lockedToConsultationRen = false,
	lockedToNotarizationRen = false,
	lockedPurpose,
	hybridParticipants,
	onHybridParticipantsChange,
	hybridParticipantsDisabled = false,
}: {
	appointmentPurpose: WizardAppointmentPurpose
	sessionMode: WizardSessionMode | null
	onAppointmentPurposeChange: (purpose: WizardAppointmentPurpose) => void
	onSessionModeChange: (mode: WizardSessionMode) => void
	clientAppearanceMode?: WizardClientAppearanceMode
	onClientAppearanceModeChange?: (mode: WizardClientAppearanceMode) => void
	clientRecordingRequested?: boolean
	onClientRecordingRequestedChange?: (value: boolean) => void
	recordingHighlighted?: boolean
	recordingCheckboxRef?: Ref<HTMLDivElement>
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
}) {
	const sessionModeOptions = reviewSessionModesForPurpose(appointmentPurpose)
	const showRecordingCheckbox =
		renRecordingAvailable({ sessionMode, appointmentPurpose }) &&
		typeof onClientRecordingRequestedChange === "function"
	const showHybridAppearance =
		sessionMode === "hybrid" && typeof onClientAppearanceModeChange === "function"

	if (lockedToConsultationRen || lockedToNotarizationRen) {
		return (
			<section id={tourAnchors.notarizationMode} className="space-y-3">
				<p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">Mode</p>
				<div className="border-primary/25 bg-primary/5 space-y-2 rounded-xl border px-4 py-3">
					<p className="text-sm font-semibold tracking-tight">
						{lockedToNotarizationRen ? "Notarization" : "Consultation"} &middot; Remote (REN)
					</p>
					<p className="text-muted-foreground text-xs leading-relaxed">
						{lockedToNotarizationRen
							? "Upload your document for remote notarization with your selected ENP."
							: "Consultations are remote (REN) video sessions. In-person (IEN) is not available for consultations."}
					</p>
				</div>
				{showRecordingCheckbox ? (
					<RenRecordingPreferenceCheckbox
						id="upload-client-recording"
						checked={Boolean(clientRecordingRequested)}
						onCheckedChange={onClientRecordingRequestedChange}
						highlighted={recordingHighlighted}
						containerRef={recordingCheckboxRef}
					/>
				) : null}
			</section>
		)
	}

	return (
		<section id={tourAnchors.notarizationMode} className="space-y-4">
			<p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">Mode</p>
			<div className="space-y-3">
				{lockedPurpose ? (
					// The tab already said which service this is; repeating the choice here is
					// what made the page read as two ways to ask the same question.
					<div className="border-primary/25 bg-primary/5 rounded-xl border px-4 py-3">
						<p className="text-sm font-semibold tracking-tight">
							{lockedPurpose === "consultation" ? "Consultation" : "Notarization"}
						</p>
						<p className="text-muted-foreground text-xs leading-relaxed">
							{lockedPurpose === "consultation"
								? "A remote (REN) video session with a lawyer. Documents are optional."
								: "Electronic notarization with an available notary."}
						</p>
					</div>
				) : (
					<div className="grid gap-2 sm:grid-cols-2">
						{APPOINTMENT_PURPOSE_OPTIONS.map(option => (
							<ChoiceCard
								key={option.value}
								selected={appointmentPurpose === option.value}
								title={option.label}
								description={
									option.value === "notarization"
										? "Electronic notarization with an available notary."
										: "Document review and legal consultation (remote / REN only)."
								}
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
				{showRecordingCheckbox ? (
					<RenRecordingPreferenceCheckbox
						id="upload-client-recording"
						checked={Boolean(clientRecordingRequested)}
						onCheckedChange={onClientRecordingRequestedChange}
						highlighted={recordingHighlighted}
						containerRef={recordingCheckboxRef}
					/>
				) : null}
			</div>
		</section>
	)
}
