"use client"

import { Badge } from "@/core/components/ui/badge"
import { buttonVariants } from "@/core/components/ui/button"
import { cn } from "@/core/lib/utils"

import { notarizedPdfDownloadFilename, type RegistryAct } from "../lib/fixtures"
import { RegistryVaultFetchButton } from "./registry-vault-fetch-button"

interface RegistryExpandPanelProps {
	act: RegistryAct
	onRefetchList: () => void
}

export function RegistryExpandPanel({ act, onRefetchList }: RegistryExpandPanelProps) {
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
					<h4 className="mb-1 text-xs font-semibold tracking-wide uppercase">Notarized document</h4>
					{act.dcVaultLink.trim() ? (
						<div className="flex flex-wrap gap-2">
							<a
								href={act.dcVaultLink}
								target="_blank"
								rel="noopener noreferrer"
								className={cn(buttonVariants({ variant: "default", size: "sm" }), "inline-flex")}
							>
								View notarized PDF
							</a>
							<a
								href={act.dcVaultLink}
								download={notarizedPdfDownloadFilename(act)}
								target="_blank"
								rel="noopener noreferrer"
								className={cn(buttonVariants({ variant: "secondary", size: "sm" }), "inline-flex")}
							>
								Download notarized PDF
							</a>
						</div>
					) : (
						<div className="flex flex-wrap items-center gap-2">
							<span className="text-muted-foreground text-sm">
								{act.doconchainProjectUuid
									? "Not linked yet — fetch when DocOnChain shows completed."
									: "Not available"}
							</span>
							<RegistryVaultFetchButton act={act} onAfterSuccess={onRefetchList} />
						</div>
					)}
				</div>

				<div>
					<h4 className="mb-1 text-xs font-semibold tracking-wide uppercase">
						Supreme Court ref (NRID)
					</h4>
					<p className="text-sm">
						{act.nrid} · Registry entry {act.nrn}
					</p>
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
