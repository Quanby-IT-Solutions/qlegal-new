import type { VerificationTrailEntry } from "@repo/contracts"

import { cn } from "@/core/lib/utils"

import { formatManilaDateTime } from "../lib/format"

function deviceLine(entry: VerificationTrailEntry): string | null {
	const parts = [entry.deviceType, entry.browser, entry.os].filter(Boolean)
	return parts.length ? parts.join(" · ") : null
}

function resultBadge(result: string): { label: string; tone: "ok" | "bad" | "neutral" } {
	const normalized = result.trim().toLowerCase()
	if (
		normalized.includes("denied") ||
		normalized.includes("invalid") ||
		normalized.includes("failed") ||
		normalized.includes("wrong") ||
		normalized.includes("expired") ||
		normalized.includes("void")
	) {
		const label =
			normalized === "invalid" || normalized === "denied" || normalized === "failed"
				? "Invalid – Access Denied"
				: result
		return { label, tone: "bad" }
	}
	if (
		normalized.includes("granted") ||
		normalized.includes("valid") ||
		normalized.includes("verified") ||
		normalized.includes("opened") ||
		normalized.includes("unlocked")
	) {
		const label =
			normalized === "valid" || normalized === "granted" ? "Valid – Access Granted" : result
		return { label, tone: "ok" }
	}
	return { label: result, tone: "neutral" }
}

function ResultChip({ result }: { result: string }) {
	const { label, tone } = resultBadge(result)
	return (
		<span
			className={cn(
				"inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-bold whitespace-nowrap",
				tone === "ok"
					? "border-[#9FD3B0] bg-[#E9F6EE] text-[#1B7A3A]"
					: tone === "bad"
						? "border-[#F2B2B4] bg-[#FDECEC] text-[#B3141A]"
						: "border-[#D6DCE8] bg-[#EEF1F6] text-[#3A3F4B]"
			)}
		>
			{label}
		</span>
	)
}

function IdentificationBlock({ entry }: { entry: VerificationTrailEntry }) {
	const device = deviceLine(entry)
	const networkParts = [
		entry.ipAddress ? `IP ${entry.ipAddress}` : null,
		device,
		entry.location,
	].filter(Boolean)

	return (
		<div className="space-y-0.5 text-xs leading-relaxed text-[#3A3F4B] break-words">
			{entry.verifierEmail || entry.verifierName ? (
				<>
					<div>
						{entry.verifierName ? (
							<strong className="font-semibold text-[#0B2A68]">{entry.verifierName}</strong>
						) : null}
						{entry.verifierEmail ? (
							<span>
								{entry.verifierName ? " · " : ""}
								<span className="break-all">{entry.verifierEmail}</span>
							</span>
						) : null}
					</div>
					{entry.verifierType ? (
						<div className="text-[#5B6170]">
							{entry.verifierType}
							{entry.verifierOrganization ? ` · ${entry.verifierOrganization}` : ""}
						</div>
					) : null}
					{entry.identityConfirmedAt ? (
						<div className="text-[#5B6170]">
							Confirmed accurate {formatManilaDateTime(entry.identityConfirmedAt)}
						</div>
					) : null}
				</>
			) : (
				<div className="font-medium text-[#0B2A68]">{entry.actor ?? "Anonymous user"}</div>
			)}

			{entry.verificationSessionId || entry.channel ? (
				<div className="text-[#5B6170]">
					{entry.verificationSessionId ? (
						<>
							Session{" "}
							<span className="font-mono font-semibold text-[#0B2A68]">
								{entry.verificationSessionId}
							</span>
						</>
					) : null}
					{entry.channel ? (
						<span>
							{entry.verificationSessionId ? " · " : ""}
							via {entry.channel}
						</span>
					) : null}
				</div>
			) : null}

			{networkParts.length ? (
				<div className="font-mono text-[11px] text-[#5B6170]">{networkParts.join(" · ")}</div>
			) : null}
		</div>
	)
}

/**
 * Screen 7b: SC 4-column Verification Trail table (TIMESTAMP | ACTIVITY | RESULT |
 * USER SESSION / IDENTIFICATION METHOD) on desktop & print, and stacked cards on mobile (<640px).
 */
export function QsignVerificationTrailTable({
	entries,
	className,
}: {
	entries: VerificationTrailEntry[]
	className?: string
}) {
	return (
		<div className={cn("min-w-0", className)}>
			{/* Mobile stacked cards (<640px, hidden on print) */}
			<ul className="flex flex-col gap-3 sm:hidden print:hidden">
				{entries.map(entry => (
					<li
						key={entry.id}
						className="rounded-xl border border-[#D6DCE8] bg-white p-3.5 text-xs shadow-[0_1px_2px_rgba(11,42,104,0.04)]"
					>
						<div className="flex flex-wrap items-center justify-between gap-2">
							<span className="font-semibold text-[#5B6170]">
								{formatManilaDateTime(entry.at)}
							</span>
							<ResultChip result={entry.result} />
						</div>
						<div className="mt-1.5 text-sm font-bold text-[#0B2A68]">{entry.activityLabel}</div>
						<div className="mt-2 border-t border-[#E7EBF2] pt-2">
							<IdentificationBlock entry={entry} />
						</div>
					</li>
				))}
			</ul>

			{/* Desktop & Print SC 4-column table */}
			<div className="hidden overflow-x-auto rounded-xl border border-[#D6DCE8] sm:block print:block print:overflow-visible print:rounded-none">
				<table className="w-full border-collapse text-left text-[13px] print:text-[10px]">
					<thead>
						<tr className="bg-[#0B2A68] text-white">
							<th className="px-3 py-2.5 text-xs font-bold tracking-[0.04em] whitespace-nowrap">
								TIMESTAMP
							</th>
							<th className="px-3 py-2.5 text-xs font-bold tracking-[0.04em]">ACTIVITY</th>
							<th className="px-3 py-2.5 text-xs font-bold tracking-[0.04em]">RESULT</th>
							<th className="px-3 py-2.5 text-xs font-bold tracking-[0.04em]">
								USER SESSION / IDENTIFICATION METHOD
							</th>
						</tr>
					</thead>
					<tbody>
						{entries.map(entry => (
							<tr
								key={entry.id}
								className="border-t border-[#D6DCE8] align-top print:break-inside-avoid"
							>
								<td className="px-3 py-2.5 text-xs whitespace-nowrap text-[#3A3F4B]">
									{formatManilaDateTime(entry.at)}
								</td>
								<td className="px-3 py-2.5 font-semibold text-[#0B2A68]">
									{entry.activityLabel}
								</td>
								<td className="px-3 py-2.5">
									<ResultChip result={entry.result} />
								</td>
								<td className="px-3 py-2.5">
									<IdentificationBlock entry={entry} />
								</td>
							</tr>
						))}
					</tbody>
				</table>
			</div>
		</div>
	)
}
