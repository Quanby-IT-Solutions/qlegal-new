import type { VerificationTrailEntry } from "@repo/contracts"

import { cn } from "@/core/lib/utils"

import { formatManilaDateTime } from "../lib/format"

function deviceLine(entry: VerificationTrailEntry): string | null {
	const parts = [entry.deviceType, entry.browser, entry.os].filter(Boolean)
	return parts.length ? parts.join(" · ") : null
}

/** The trail rows, shared by the dashboard view and the print export. */
export function QsignVerificationTrailTable({
	entries,
	className,
}: {
	entries: VerificationTrailEntry[]
	className?: string
}) {
	return (
		<div className={cn("overflow-x-auto rounded-lg border print:overflow-visible", className)}>
			<table className="w-full min-w-[56rem] text-left text-xs print:min-w-0 print:text-[9px]">
				<thead className="bg-muted/50 text-muted-foreground">
					<tr>
						<th className="px-2 py-2 font-medium">Time (PHT)</th>
						<th className="px-2 py-2 font-medium">Activity / result</th>
						<th className="px-2 py-2 font-medium">Session ID</th>
						<th className="px-2 py-2 font-medium">Verifier / by</th>
						<th className="px-2 py-2 font-medium">IP address</th>
						<th className="px-2 py-2 font-medium">Device / browser</th>
						<th className="px-2 py-2 font-medium">Location</th>
					</tr>
				</thead>
				<tbody>
					{entries.map(entry => (
						<tr key={entry.id} className="border-t align-top print:break-inside-avoid">
							<td className="whitespace-nowrap px-2 py-2">{formatManilaDateTime(entry.at)}</td>
							<td className="px-2 py-2">
								<div className="font-medium">{entry.activityLabel}</div>
								<div className="text-muted-foreground">{entry.result}</div>
								{entry.channel ? (
									<div className="text-muted-foreground">via {entry.channel}</div>
								) : null}
							</td>
							<td className="whitespace-nowrap px-2 py-2 font-mono">
								{entry.verificationSessionId ?? "—"}
							</td>
							<td className="break-all px-2 py-2">
								{entry.verifierEmail || entry.verifierName ? (
									<>
										<div className="font-medium">{entry.verifierName ?? "—"}</div>
										<div>{entry.verifierEmail}</div>
										{entry.verifierType ? (
											<div className="text-muted-foreground">
												{entry.verifierType}
												{entry.verifierOrganization ? ` · ${entry.verifierOrganization}` : ""}
											</div>
										) : null}
										{entry.identityConfirmedAt ? (
											<div className="text-muted-foreground">
												Confirmed accurate {formatManilaDateTime(entry.identityConfirmedAt)}
											</div>
										) : null}
									</>
								) : (
									(entry.actor ?? "—")
								)}
							</td>
							<td className="px-2 py-2 font-mono">{entry.ipAddress ?? "—"}</td>
							<td className="px-2 py-2">{deviceLine(entry) ?? "—"}</td>
							<td className="px-2 py-2">{entry.location ?? "—"}</td>
						</tr>
					))}
				</tbody>
			</table>
		</div>
	)
}
