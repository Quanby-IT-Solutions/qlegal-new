"use client"

import { Badge } from "@/core/components/ui/badge"

import type { RegistryAct } from "../lib/fixtures"
import { RegistryNotarizedPdfCell } from "./registry-notarized-pdf-cell"

interface RegistryExpandPanelProps {
	act: RegistryAct
}

export function RegistryExpandPanel({ act }: RegistryExpandPanelProps) {
	return (
		<div className="space-y-3 px-6 py-4">
			<div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
				<div>
					<h4 className="mb-1 text-xs font-semibold tracking-wide uppercase">Principals</h4>
					{act.principals.length > 0 ? (
						<ul className="space-y-0.5 text-sm">
							{act.principals.map((p, i) => (
								<li key={i}>
									{p.name} <span className="text-muted-foreground text-xs">({p.role})</span>
								</li>
							))}
						</ul>
					) : (
						<p className="text-muted-foreground text-sm">None</p>
					)}
				</div>

				<div>
					<h4 className="mb-1 text-xs font-semibold tracking-wide uppercase">Witnesses</h4>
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

				<div>
					<h4 className="mb-1 text-xs font-semibold tracking-wide uppercase">Fee</h4>
					<p className="text-sm tabular-nums">₱{act.fee.toLocaleString()}</p>
				</div>
				<div>
					<h4 className="mb-1 text-xs font-semibold tracking-wide uppercase">Book / Page</h4>
					<p className="text-sm">{act.location}</p>
				</div>

				<div>
					<h4 className="mb-1 text-xs font-semibold tracking-wide uppercase">Notarized PDF</h4>
					<RegistryNotarizedPdfCell act={act} />
				</div>

				<div>
					<h4 className="mb-1 text-xs font-semibold tracking-wide uppercase">
						Supreme Court ref (NRID)
					</h4>
					<p className="text-sm">
						{act.nrid} · Registry entry {act.nrn}
					</p>
				</div>

				<div>
					<h4 className="mb-1 text-xs font-semibold tracking-wide uppercase">Project UUID</h4>
					<p className="font-mono text-sm break-all">{act.projectUuid ?? "—"}</p>
				</div>
			</div>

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
