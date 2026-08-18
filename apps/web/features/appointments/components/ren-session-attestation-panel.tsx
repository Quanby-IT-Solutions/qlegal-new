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
	customText?: string | null
	className?: string
	compact?: boolean
	acknowledged: boolean
	onAcknowledgedChange: (checked: boolean) => void
	disabled?: boolean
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
		if (!enabled) {
			setAcknowledged(false)
			return
		}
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
	customText,
	className,
	compact = false,
	acknowledged,
	onAcknowledgedChange,
	disabled = false,
}: RenSessionAttestationPanelProps) {
	if (!roleNeedsRenAttestation({ role, notarizationType })) return null

	const attestationText = resolveRenAttestationText({
		notarizationType,
		sessionMode,
		role,
		signingMode,
		appearanceMode,
		customText,
	})
	if (!attestationText.trim()) return null

	const sessionLabel =
		sessionMode === "hybrid" ? "hybrid" : sessionMode === "in_person" ? "in-person" : "remote"

	return (
		<Card className={cn("h-full", className)}>
			{!compact ? (
				<CardHeader>
					<CardTitle className="text-base">Notarial acknowledgment</CardTitle>
					<CardDescription>
						Confirm the statement for this {sessionLabel} session before entering the meeting. The
						same acknowledgment is used when the notarial book records DocOnChain signatures.
					</CardDescription>
				</CardHeader>
			) : null}
			<CardContent className={cn(compact ? "pt-0" : undefined)}>
				<IenAttestationPrompt
					role={role}
					notarizationType={notarizationType}
					attestationText={attestationText}
					acknowledged={acknowledged}
					onAcknowledgedChange={onAcknowledgedChange}
					disabled={disabled}
					layout="stack"
					compact={compact}
				/>
			</CardContent>
		</Card>
	)
}
