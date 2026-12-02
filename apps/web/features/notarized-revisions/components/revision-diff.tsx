"use client"

import type { RevisionDiff } from "@repo/contracts"

import { actLabel, CERTIFICATE_SECTIONS, displayCertificateValue } from "../lib/certificate"
import { AFFIANT_FIELD_LABELS, SYSTEM_FIELD_LABELS } from "../lib/revision-labels"

/** System row values: act types by label; ENB numbers never appear here. */
const systemValue = (field: string, value: string | null | undefined) => {
	if (!value) return "—"
	if (field === "certificate.title" || field === "certificate.clauseTemplate") {
		return value === "custom" ? "Custom wording" : actLabel(value)
	}
	if (field === "certificate.pageCountLine") return value === "present" ? "Printed" : "Not printed"
	return value
}

const point = (value: { x: number; y: number } | null) =>
	value ? `${value.x.toFixed(1)}, ${value.y.toFixed(1)} pt` : "default"

/** Structured before → after for the publish dialog. System rows are separate and not edits. */
export function RevisionDiffTable({ diff }: { diff: RevisionDiff }) {
	const overlays = diff.textOverlays
	const overlayRows = [
		overlays.added ? `${overlays.added} text box${overlays.added === 1 ? "" : "es"} added` : null,
		overlays.removed
			? `${overlays.removed} text box${overlays.removed === 1 ? "" : "es"} removed`
			: null,
		overlays.changed
			? `${overlays.changed} text box${overlays.changed === 1 ? "" : "es"} changed`
			: null,
	].filter(Boolean) as string[]
	const certificate = diff.certificate ?? []
	const edits =
		diff.affiants.length + diff.sealCards.length + overlayRows.length + certificate.length
	const system = diff.system.filter(entry => entry.field !== "includeTextFields")
	const includeText = diff.system.find(entry => entry.field === "includeTextFields")

	return (
		<div className="space-y-3 text-sm">
			{certificate.length ? (
				<div className="space-y-2">
					<p className="font-medium">Certificate details</p>
					{CERTIFICATE_SECTIONS.map(section => {
						const rows = certificate.filter(entry => entry.section === section.key)
						if (!rows.length) return null
						return (
							<div key={section.key} className="space-y-1">
								<p className="text-muted-foreground text-xs">{section.title}</p>
								<ul className="divide-y rounded-md border">
									{rows.map(entry => (
										<li key={entry.key} className="grid gap-1 p-2 sm:grid-cols-[10rem_1fr]">
											<span className="text-muted-foreground">{entry.label}</span>
											<span className="break-words">
												<span className="line-through decoration-1">
													{displayCertificateValue(entry.key, entry.before)}
												</span>
												{" → "}
												<span className="font-medium">
													{displayCertificateValue(entry.key, entry.after)}
												</span>
												{entry.acknowledged ? (
													<span className="text-muted-foreground ml-1 text-xs">(confirmed)</span>
												) : null}
											</span>
										</li>
									))}
								</ul>
							</div>
						)
					})}
				</div>
			) : null}
			{edits === 0 && !includeText ? (
				<p className="text-muted-foreground">No changes yet.</p>
			) : edits === certificate.length && !includeText ? null : (
				<ul className="divide-y rounded-md border">
					{diff.affiants.map(entry => (
						<li
							key={`${entry.index}-${entry.field}`}
							className="grid gap-1 p-2 sm:grid-cols-[10rem_1fr]"
						>
							<span className="text-muted-foreground">
								Signer {entry.index + 1} · {AFFIANT_FIELD_LABELS[entry.field] ?? entry.field}
							</span>
							<span>
								<span className="line-through decoration-1">{entry.before || "—"}</span>
								{" → "}
								<span className="font-medium">{entry.after || "—"}</span>
							</span>
						</li>
					))}
					{diff.sealCards.map(entry => (
						<li key={`seal-${entry.page}`} className="grid gap-1 p-2 sm:grid-cols-[10rem_1fr]">
							<span className="text-muted-foreground">Page {entry.page} seal</span>
							<span>
								{point(entry.before)} → <span className="font-medium">{point(entry.after)}</span>
							</span>
						</li>
					))}
					{overlayRows.map(row => (
						<li key={row} className="p-2">
							{row}
						</li>
					))}
					{(overlays.items ?? []).map(item => (
						<li key={`overlay-${item.id}`} className="grid gap-1 p-2 sm:grid-cols-[10rem_1fr]">
							<span className="text-muted-foreground">
								Page {(item.after ?? item.before)?.page} text ({item.change})
							</span>
							<span className="break-words">
								{item.before ? (
									<span className="line-through decoration-1">{item.before.text}</span>
								) : null}
								{item.before && item.after ? " → " : null}
								{item.after ? <span className="font-medium">{item.after.text}</span> : null}
							</span>
						</li>
					))}
					{includeText ? <li className="p-2">{SYSTEM_FIELD_LABELS.includeTextFields}</li> : null}
				</ul>
			)}
			{system.length ? (
				<div className="space-y-1">
					<p className="text-muted-foreground text-xs">Updated automatically (not an edit):</p>
					<ul className="text-muted-foreground space-y-0.5 text-xs italic">
						{system.map(entry => (
							<li key={entry.field}>
								{SYSTEM_FIELD_LABELS[entry.field] ?? entry.field}:{" "}
								{systemValue(entry.field, entry.before)} → {systemValue(entry.field, entry.after)}
							</li>
						))}
					</ul>
				</div>
			) : null}
		</div>
	)
}
