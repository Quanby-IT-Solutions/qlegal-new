"use client"

import * as React from "react"

import type {
	Appointment,
	IenAttestationRole,
	NotarialAttestationActType,
	NotarialAttestationSigningMode,
	SignerAppearanceMode,
} from "@repo/contracts"

import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/core/components/ui/card"
import { cn } from "@/core/lib/utils"
import { IenAttestationPrompt } from "@/features/appointments/components/ien-attestation-prompt"
import {
	LOBBY_CHECK_ROW_INSET,
	LobbyCheckRow,
} from "@/features/sessions/components/lobby-check-row"
import {
	hasRenLobbyAttestationAck,
	renLobbyAttestationStorageKey,
	resolveRenAttestationText,
	roleNeedsRenAttestation,
	writeRenLobbyAttestationAck,
} from "@/features/appointments/lib/ren-session-attestation"

interface RenSessionAttestationPanelProps {
	appointmentId: string
	role: IenAttestationRole
	notarizationType: NotarialAttestationActType
	sessionMode: Appointment["sessionMode"]
	signingMode?: NotarialAttestationSigningMode
	appearanceMode?: SignerAppearanceMode | null
	className?: string
	compact?: boolean
	acknowledged: boolean
	onAcknowledgedChange: (checked: boolean) => void
	disabled?: boolean
	/** Backend-resolved template text. When omitted, falls back to the shared system default. */
	attestationText?: string
	recordedAcknowledgmentText?: string
	editable?: boolean
	editableText?: string
	onEditableTextChange?: (value: string) => void
	/**
	 * `row`: one line of the compact lobby checks card. A 2-line statement preview with a
	 * chevron for the full statement; the checkbox row always shows.
	 */
	layout?: "card" | "row"
}

/** Loads checkbox state from sessionStorage so HyperVerge redirects keep the ack. */
export function useRenLobbyAttestationState(
	appointmentId: string,
	role: IenAttestationRole,
	enabled: boolean
) {
	const storageKey = React.useMemo(
		() => renLobbyAttestationStorageKey(appointmentId, role),
		[appointmentId, role]
	)
	const [acknowledged, setAcknowledged] = React.useState(false)

	React.useLayoutEffect(() => {
		// Do not clear on enabled=false — lobby query flicker on iPhone refresh was wiping the
		// checked state (and sessionStorage restore) mid-tap / after HyperVerge return.
		if (!enabled) return
		setAcknowledged(hasRenLobbyAttestationAck(appointmentId, role))
	}, [appointmentId, enabled, role])

	const onAcknowledgedChange = React.useCallback(
		(checked: boolean) => {
			setAcknowledged(checked)
			writeRenLobbyAttestationAck(storageKey, checked)
		},
		[storageKey]
	)

	return { acknowledged, onAcknowledgedChange, storageKey }
}

export function RenSessionAttestationPanel({
	appointmentId: _appointmentId,
	role,
	notarizationType,
	sessionMode,
	signingMode = "live",
	appearanceMode,
	className,
	compact = false,
	acknowledged,
	onAcknowledgedChange,
	disabled = false,
	attestationText,
	recordedAcknowledgmentText,
	editable = false,
	editableText,
	onEditableTextChange,
	layout = "card",
}: RenSessionAttestationPanelProps) {
	if (!roleNeedsRenAttestation({ role, notarizationType })) return null

	const resolvedText =
		attestationText?.trim() ||
		resolveRenAttestationText({
			notarizationType,
			sessionMode,
			role,
			signingMode,
			appearanceMode,
		})
	if (!resolvedText.trim()) return null

	const sessionLabel =
		sessionMode === "hybrid" ? "hybrid" : sessionMode === "in_person" ? "in-person" : "remote"

	if (layout === "row") {
		return (
			<LobbyCheckRow
				testId="lobby-attestation-row"
				className={className}
				state={acknowledged ? "done" : "wait"}
				title="Notarial acknowledgment"
				chevronLabel="full statement"
				expandable
				// The ENP edits the statement in place, so it starts open and not clipped to 2 lines.
				autoExpand={editable}
			>
				{(expanded, setExpanded) => (
					<div className={cn(LOBBY_CHECK_ROW_INSET, "pb-1")}>
						{expanded ? (
							<p className="text-muted-foreground pt-0.5 text-xs leading-snug">
								Confirm the statement for this {sessionLabel} session before entering the meeting.
								The same acknowledgment is used when the notarial book records Blockchain
								signatures.
							</p>
						) : null}
						<IenAttestationPrompt
							role={role}
							notarizationType={notarizationType}
							attestationText={resolvedText}
							editable={editable}
							editableText={editableText}
							onEditableTextChange={onEditableTextChange}
							recordedAcknowledgmentText={recordedAcknowledgmentText}
							acknowledged={acknowledged}
							onAcknowledgedChange={onAcknowledgedChange}
							disabled={disabled}
							layout="row"
							statementExpanded={expanded}
							onStatementExpand={() => setExpanded(true)}
							hideHeading
						/>
					</div>
				)}
			</LobbyCheckRow>
		)
	}

	return (
		<Card className={cn("h-full", className)}>
			{!compact ? (
				<CardHeader>
					<CardTitle className="text-base">Notarial acknowledgment</CardTitle>
					<CardDescription>
						Confirm the statement for this {sessionLabel} session before entering the meeting. The
						same acknowledgment is used when the notarial book records Blockchain signatures.
					</CardDescription>
				</CardHeader>
			) : null}
			<CardContent className={cn(compact ? "pt-0" : undefined)}>
				<IenAttestationPrompt
					role={role}
					notarizationType={notarizationType}
					attestationText={resolvedText}
					editable={editable}
					editableText={editableText}
					onEditableTextChange={onEditableTextChange}
					recordedAcknowledgmentText={recordedAcknowledgmentText}
					acknowledged={acknowledged}
					onAcknowledgedChange={onAcknowledgedChange}
					disabled={disabled}
					layout="stack"
					compact={compact}
					hideHeading
					unframed
				/>
			</CardContent>
		</Card>
	)
}
