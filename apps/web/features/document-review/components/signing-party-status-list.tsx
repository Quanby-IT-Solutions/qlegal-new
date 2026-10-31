"use client"

import { partySigningStatusLabel, type SessionSigningMode } from "@repo/contracts"

import { Badge } from "@/core/components/ui/badge"

import { signingPartyStatusLine, type SigningPartyStatusInput } from "../lib/signing-party-status"

export function SigningPartyStatusList({
	parties,
	signingMode,
	heading = "Signing parties",
}: {
	parties: readonly SigningPartyStatusInput[]
	signingMode: SessionSigningMode
	heading?: string | null
}) {
	if (parties.length === 0) return null

	return (
		<div className="space-y-2">
			{heading ? <p className="text-sm font-medium">{heading}</p> : null}
			<ul className="text-muted-foreground space-y-1 text-xs leading-relaxed">
				{parties.map((party, index) => {
					const statusLabel = partySigningStatusLabel(party.signingStatus)
					return (
						<li
							key={`${party.name ?? "party"}-${index}`}
							className="flex flex-wrap items-center gap-2"
						>
							<span>{signingPartyStatusLine(party, index, signingMode)}</span>
							{statusLabel ? (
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
