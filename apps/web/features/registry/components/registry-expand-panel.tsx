"use client"

import * as React from "react"

import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import { Spinner } from "@/core/components/ui/spinner"

import type { RegistryAct } from "../lib/fixtures"

interface RegistryExpandPanelProps {
	act: RegistryAct
	onRefetchDC: (id: string) => void
}

export function RegistryExpandPanel({ act, onRefetchDC }: RegistryExpandPanelProps) {
	const [refetching, setRefetching] = React.useState(false)

	function handleRefetch() {
		setRefetching(true)
		setTimeout(() => {
			setRefetching(false)
			onRefetchDC(act.id)
		}, 800)
	}

	const showRefetch = act.dcStatus === "failed" || (!act.dcVaultLink && act.dcStatus !== "pending")

	return (
		<div className="space-y-3 px-6 py-4">
			<div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
				{/* Principals */}
				<div>
					<h4 className="mb-1 text-xs font-semibold uppercase tracking-wide">Principals</h4>
					{act.principals.length > 0 ? (
						<ul className="space-y-0.5 text-sm">
							{act.principals.map((p, i) => (
								<li key={i}>
									{p.name}{" "}
									<span className="text-muted-foreground text-xs">({p.role})</span>
								</li>
							))}
						</ul>
					) : (
						<p className="text-muted-foreground text-sm">None</p>
					)}
				</div>

				{/* Witnesses */}
				<div>
					<h4 className="mb-1 text-xs font-semibold uppercase tracking-wide">Witnesses</h4>
					{act.witnesses.length > 0 ? (
						<ul className="space-y-0.5 text-sm">
							{act.witnesses.map((w, i) => (
								<li key={i}>{w}</li>
							))}
						</ul>
					) : (
						<p className="text-muted-foreground text-sm">None</p>
					)}
				</div>

				{/* Fee & Location */}
				<div>
					<h4 className="mb-1 text-xs font-semibold uppercase tracking-wide">Fee</h4>
					<p className="text-sm tabular-nums">₱{act.fee.toLocaleString()}</p>
				</div>
				<div>
					<h4 className="mb-1 text-xs font-semibold uppercase tracking-wide">Location</h4>
					<p className="text-sm">{act.location}</p>
				</div>

				{/* DC Vault Link */}
				<div>
					<h4 className="mb-1 text-xs font-semibold uppercase tracking-wide">
						DOCONCHAIN Vault
					</h4>
					{act.dcVaultLink ? (
						<a
							href={act.dcVaultLink}
							target="_blank"
							rel="noopener noreferrer"
							className="text-primary text-sm underline"
						>
							View in Vault
						</a>
					) : (
						<div className="flex items-center gap-2">
							<span className="text-muted-foreground text-sm">Not available</span>
							{showRefetch && (
								<Button size="sm" variant="outline" onClick={handleRefetch} disabled={refetching}>
									{refetching && <Spinner className="mr-1" />}
									Re-fetch
								</Button>
							)}
						</div>
					)}
				</div>

				{/* NRID / NRN */}
				<div>
					<h4 className="mb-1 text-xs font-semibold uppercase tracking-wide">NRID / NRN</h4>
					<p className="text-sm">
						{act.nrid} · {act.nrn}
					</p>
				</div>
			</div>

			{/* SC Sync failure details */}
			{act.scSync === "failed" && act.scFailureReason && (
				<div className="bg-destructive/10 rounded-md p-3">
					<div className="flex items-center gap-2">
						<Badge variant="destructive" className="text-[10px]">
							SC Sync Failed
						</Badge>
						{act.scFailureTimestamp && (
							<span className="text-muted-foreground text-xs">
								{new Date(act.scFailureTimestamp).toLocaleString()}
							</span>
						)}
					</div>
					<p className="text-destructive mt-1 text-sm">{act.scFailureReason}</p>
				</div>
			)}
		</div>
	)
}
