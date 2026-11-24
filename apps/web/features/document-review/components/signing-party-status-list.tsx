"use client"

import {
	documentNotarizationModeLabel,
	partySigningStatusLabel,
	type PartySigningStatus,
	type SessionSigningMode,
} from "@repo/contracts"

import { Badge } from "@/core/components/ui/badge"
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/core/components/ui/select"

import { signingPartyStatusLine, type SigningPartyStatusInput } from "../lib/signing-party-status"

const PARTY_STATUS_OPTIONS: { value: PartySigningStatus; label: string }[] = [
	{ value: "pre_signed", label: "Pre-signed" },
	{ value: "to_sign", label: "Unsigned" },
]

export function SigningPartyStatusList({
	parties,
	signingMode,
	heading = "Signing parties",
	notarizationMode = null,
	editable = false,
	showStatusBadges = true,
	disabled = false,
	onPartySigningStatusChange,
}: {
	parties: readonly SigningPartyStatusInput[]
	signingMode: SessionSigningMode
	heading?: string | null
	/** The document's own mode (IEN, REN, or hybrid). Omitted on older rows. */
	notarizationMode?: string | null
	/** When true, each party with a known status gets a Pre-signed / Unsigned control. */
	editable?: boolean
	/** Hide read-only status badges when a document-level badge already shows the status. */
	showStatusBadges?: boolean
	disabled?: boolean
	onPartySigningStatusChange?: (partyIndex: number, status: PartySigningStatus) => void
}) {
	if (parties.length === 0) return null
	const modeLabel = documentNotarizationModeLabel(notarizationMode)
	const hybrid = notarizationMode === "hybrid"
	const canEdit = editable && typeof onPartySigningStatusChange === "function"

	return (
		<div className="space-y-2">
			{heading ? <p className="text-sm font-medium">{heading}</p> : null}
			{modeLabel ? (
				<p className="text-muted-foreground text-xs">Notarization mode: {modeLabel}</p>
			) : null}
			{canEdit ? (
				<p className="text-muted-foreground text-xs leading-relaxed">
					Review each signatory and correct Pre-signed or Unsigned when needed.
				</p>
			) : null}
			<ul className="text-muted-foreground space-y-1 text-xs leading-relaxed">
				{parties.map((party, index) => {
					const statusLabel = partySigningStatusLabel(party.signingStatus)
					const signerMode = hybrid ? documentNotarizationModeLabel(party.appearanceMode) : null
					const statusValue =
						party.signingStatus === "pre_signed" || party.signingStatus === "to_sign"
							? party.signingStatus
							: null
					const showEditor = canEdit && statusValue !== null
					return (
						<li
							key={`${party.name ?? "party"}-${index}`}
							className="flex flex-wrap items-center gap-2"
						>
							<span className="min-w-0 flex-1">
								{signingPartyStatusLine(party, index, signingMode)}
							</span>
							{signerMode ? <Badge variant="outline">{signerMode}</Badge> : null}
							{showEditor ? (
								<Select
									value={statusValue}
									disabled={disabled}
									onValueChange={next => {
										if (next === "pre_signed" || next === "to_sign") {
											onPartySigningStatusChange(index, next)
										}
									}}
								>
									<SelectTrigger
										size="sm"
										className="h-7 w-[8.5rem] shrink-0 text-xs"
										aria-label={`Signing status for ${party.name ?? `signatory ${index + 1}`}`}
									>
										<SelectValue>
											{(selected: string | null) =>
												PARTY_STATUS_OPTIONS.find(option => option.value === selected)?.label ??
												"Status"
											}
										</SelectValue>
									</SelectTrigger>
									<SelectContent>
										{PARTY_STATUS_OPTIONS.map(option => (
											<SelectItem key={option.value} value={option.value}>
												{option.label}
											</SelectItem>
										))}
									</SelectContent>
								</Select>
							) : statusLabel && showStatusBadges ? (
								<Badge variant={party.signingStatus === "to_sign" ? "secondary" : "outline"}>
									{statusLabel}
								</Badge>
							) : null}
						</li>
					)
				})}
			</ul>
		</div>
	)
}
