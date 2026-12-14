"use client"

import {
	documentNotarizationModeLabel,
	partySigningStatusLabel,
	signingPartyDisplayName,
	signingPartyRoleLabel,
	type PartySigningStatus,
	type SessionSigningMode,
} from "@repo/contracts"

import { Badge } from "@/core/components/ui/badge"
import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/core/components/ui/select"
import { FUTURE_DATE_ERROR, isFutureDateKey, manilaTodayKey } from "@/core/lib/manila-date-bounds"
import { cn } from "@/core/lib/utils"

import {
	signingPartiesForDisplay,
	signingPartyStatusLine,
	type SigningPartyStatusInput,
} from "../lib/signing-party-status"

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
	onPartySignedFactsChange,
	layout = "list",
	hideModeLine = false,
	bareRows = false,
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
	/** When a party is Pre-signed, ENP can enter date and place of signing. */
	onPartySignedFactsChange?: (
		partyIndex: number,
		patch: { signedAt?: string; signedLocation?: string }
	) => void
	/** `rows`: read-only tappable-size rows with initials and status pills (mobile detail page). */
	layout?: "list" | "rows"
	/** `rows` only: skip the "Notarization mode" line when the page already shows it above. */
	hideModeLine?: boolean
	/** `rows` only: drop the row border so rows sit flat on a sheet section. */
	bareRows?: boolean
}) {
	const signingRows = signingPartiesForDisplay(parties)
	if (signingRows.length === 0) return null
	const modeLabel = documentNotarizationModeLabel(notarizationMode)
	const hybrid = notarizationMode === "hybrid"
	const canEdit = editable && typeof onPartySigningStatusChange === "function"
	const canEditFacts = canEdit && typeof onPartySignedFactsChange === "function"

	if (layout === "rows") {
		return (
			<div className="space-y-3">
				{heading || (modeLabel && !hideModeLine) ? (
					<div className="space-y-0.5">
						{heading ? <p className="text-base font-semibold">{heading}</p> : null}
						{modeLabel && !hideModeLine ? (
							<p className="text-muted-foreground text-sm">
								Notarization mode:{" "}
								<span className="text-foreground font-semibold">{modeLabel}</span>
							</p>
						) : null}
					</div>
				) : null}
				<ul className="space-y-2">
					{signingRows.map(({ party, originalIndex, displayIndex }) => {
						const name = signingPartyDisplayName(party)
						const role = signingPartyRoleLabel(party.role, displayIndex)
						const statusLabel = partySigningStatusLabel(party.signingStatus)
						const signerMode = hybrid ? documentNotarizationModeLabel(party.appearanceMode) : null
						const initials =
							name
								.split(/\s+/)
								.filter(Boolean)
								.slice(0, 2)
								.map(part => part[0]?.toUpperCase() ?? "")
								.join("") || "?"
						return (
							<li
								key={`${party.name ?? "party"}-${originalIndex}`}
								className={cn(
									"flex min-h-14 items-center gap-3 rounded-xl border px-3 py-2.5",
									bareRows && "rounded-none border-0 px-0"
								)}
							>
								<span
									aria-hidden
									className="bg-primary/10 text-primary flex size-10 shrink-0 items-center justify-center rounded-full text-sm font-semibold"
								>
									{initials}
								</span>
								<span className="min-w-0 flex-1">
									<span className="block truncate font-semibold">{name}</span>
									<span className="text-muted-foreground block truncate text-sm">{role}</span>
								</span>
								{signerMode ? <Badge variant="outline">{signerMode}</Badge> : null}
								{statusLabel && showStatusBadges ? (
									<Badge
										variant={party.signingStatus === "to_sign" ? "secondary" : "outline"}
										className="rounded-full px-2.5"
									>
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
			<ul className="text-muted-foreground space-y-2 text-xs leading-relaxed">
				{signingRows.map(({ party, originalIndex, displayIndex }) => {
					const statusLabel = partySigningStatusLabel(party.signingStatus)
					const signerMode = hybrid ? documentNotarizationModeLabel(party.appearanceMode) : null
					const statusValue =
						party.signingStatus === "pre_signed" || party.signingStatus === "to_sign"
							? party.signingStatus
							: null
					const showEditor = canEdit && statusValue !== null
					const showFacts =
						canEditFacts && statusValue === "pre_signed" && onPartySignedFactsChange
					const dateId = `party-signed-at-${originalIndex}`
					const placeId = `party-signed-location-${originalIndex}`
					const signedAt = party.signedAt?.trim() ?? ""
					const signedLocation = party.signedLocation?.trim() ?? ""
					const futureDate = Boolean(signedAt && isFutureDateKey(signedAt))
					return (
						<li
							key={`${party.name ?? "party"}-${originalIndex}`}
							className="space-y-2"
						>
							<div className="flex flex-wrap items-center gap-2">
								<span className="min-w-0 flex-1">
									{signingPartyStatusLine(party, displayIndex, signingMode)}
								</span>
								{signerMode ? <Badge variant="outline">{signerMode}</Badge> : null}
								{showEditor ? (
									<Select
										value={statusValue}
										disabled={disabled}
										onValueChange={next => {
											if (next === "pre_signed" || next === "to_sign") {
												onPartySigningStatusChange(originalIndex, next)
											}
										}}
									>
										<SelectTrigger
											size="sm"
											className="h-7 w-[8.5rem] shrink-0 text-xs"
											aria-label={`Signing status for ${party.name ?? `signatory ${displayIndex + 1}`}`}
										>
											<SelectValue>
												{(selected: string | null) =>
													PARTY_STATUS_OPTIONS.find(option => option.value === selected)
														?.label ?? "Status"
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
							</div>
							{showFacts ? (
								<div className="grid gap-3 sm:grid-cols-2">
									<div className="space-y-1.5">
										<Label htmlFor={dateId}>Date signed</Label>
										<Input
											id={dateId}
											type="date"
											max={manilaTodayKey()}
											value={signedAt}
											disabled={disabled}
											aria-invalid={futureDate}
											aria-label={`Date signed for ${party.name ?? `signatory ${displayIndex + 1}`}`}
											onChange={event =>
												onPartySignedFactsChange(originalIndex, {
													signedAt: event.target.value,
												})
											}
										/>
										{futureDate ? (
											<p role="alert" className="text-destructive text-xs font-medium">
												{FUTURE_DATE_ERROR}
											</p>
										) : null}
									</div>
									<div className="space-y-1.5">
										<Label htmlFor={placeId}>Place signed</Label>
										<Input
											id={placeId}
											value={signedLocation}
											disabled={disabled}
											aria-label={`Place signed for ${party.name ?? `signatory ${displayIndex + 1}`}`}
											onChange={event =>
												onPartySignedFactsChange(originalIndex, {
													signedLocation: event.target.value,
												})
											}
										/>
									</div>
								</div>
							) : null}
						</li>
					)
				})}
			</ul>
		</div>
	)
}
