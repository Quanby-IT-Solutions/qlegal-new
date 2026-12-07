"use client"

import * as React from "react"
import { toast } from "sonner"

import {
	NOTARIAL_CTC_COMMISSION_RESULT_LABELS,
	NOTARIAL_CTC_COMMISSION_RESULTS,
	NOTARIAL_CTC_DENIAL_REASON_LABELS,
	NOTARIAL_CTC_DENIAL_REASONS,
	NOTARIAL_CTC_RECORD_RESULT_LABELS,
	NOTARIAL_CTC_RECORD_RESULTS,
	NOTARIAL_CTC_RELEASE_ITEM_LABELS,
	NOTARIAL_CTC_RELEASE_ITEMS,
	NotarialRequestEnpDecisionInputSchema,
	notarialRequestFieldMatch,
	type NotarialCtcCommissionResult,
	type NotarialCtcDenialReason,
	type NotarialCtcRecordResult,
	type NotarialCtcReleaseItem,
	type NotarialRequestDetail,
} from "@repo/contracts"

import { Button } from "@/core/components/ui/button"
import { Checkbox } from "@/core/components/ui/checkbox"
import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
import { Textarea } from "@/core/components/ui/textarea"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { cn } from "@/core/lib/utils"

import { useSavedSignatureDefault } from "../api/enp-saved-signature"
import { useEnpDecideNotarialRequestMutation } from "../api/notarial-requests.hooks"
import { NotarialSignatureField, type NotarialSignatureValue } from "./notarial-signature-field"

const MATCH_STYLE = {
	match: "border-green-600/40 bg-green-50 dark:bg-green-950/30",
	mismatch: "border-destructive/50 bg-destructive/5",
	not_given: "border-border",
} as const
const MATCH_LABEL = { match: "Match", mismatch: "Mismatch", not_given: "Not given" } as const

/**
 * Client details next to the ENB entry, field by field, with match / mismatch highlights. On
 * phones each field is its own card (client value above the ENB value), so nothing scrolls.
 */
export function NotarialRequestComparison({ request }: { request: NotarialRequestDetail }) {
	const enb = request.enbEntry
	if (!enb) return null
	const l = request.letter
	const rows: Array<{ label: string; client: string; enb: string }> = [
		{ label: "ENB entry number", client: request.entryNumber, enb: enb.entryNumber },
		{ label: "ENP", client: l.enpName, enb: enb.enpName },
		{ label: "Commission No.", client: l.commissionNo, enb: enb.commissionNo },
		{ label: "Date of notarization", client: l.dateOfNotarization, enb: enb.dateOfNotarization },
		{ label: "Type of document", client: l.documentType, enb: enb.title },
		{ label: "Principal(s)", client: l.principals, enb: enb.principals },
		{ label: "Requesting party", client: l.requestingPartyName, enb: enb.principals },
	]
	return (
		<section className="space-y-2 rounded-lg border p-4">
			<p className="text-sm font-semibold">Request vs. your ENB entry</p>
			<p className="text-muted-foreground text-xs">
				Book {enb.bookNo ?? "—"}, page {enb.pageNo ?? "—"}, act no. {enb.actNumber}
				{enb.completionStatus !== "completed" ? ` (${enb.completionStatus})` : ""}
			</p>
			<ul className="grid grid-cols-1 gap-2" data-testid="notarial-request-comparison">
				{rows.map(row => {
					const result = notarialRequestFieldMatch(row.client, row.enb)
					return (
						<li
							key={row.label}
							data-match={result}
							className={cn("rounded-md border p-2 text-xs", MATCH_STYLE[result])}
						>
							<div className="flex flex-wrap items-center justify-between gap-2">
								<span className="font-medium">{row.label}</span>
								<span
									className={cn(
										"font-semibold",
										result === "match" && "text-green-700 dark:text-green-400",
										result === "mismatch" && "text-destructive",
										result === "not_given" && "text-muted-foreground"
									)}
								>
									{MATCH_LABEL[result]}
								</span>
							</div>
							<dl className="mt-1 grid grid-cols-1 gap-1 sm:grid-cols-2">
								<div className="min-w-0">
									<dt className="text-muted-foreground">Client</dt>
									<dd className="break-words">{row.client || "—"}</dd>
								</div>
								<div className="min-w-0">
									<dt className="text-muted-foreground">ENB</dt>
									<dd className="break-words">{row.enb || "—"}</dd>
								</div>
							</dl>
						</li>
					)
				})}
			</ul>
		</section>
	)
}

function toggle<T>(list: readonly T[], value: T, on: boolean): T[] {
	return on ? [...new Set([...list, value])] : list.filter(v => v !== value)
}

/**
 * The ENP's Agree / Disagree. Agree ticks the Notice of Approval verification results and is
 * e-signed (the saved signature preloads; clear and redraw any time). Disagree needs reasons.
 */
export function NotarialRequestEnpDecisionForm({ request }: { request: NotarialRequestDetail }) {
	const decide = useEnpDecideNotarialRequestMutation()
	const savedSignature = useSavedSignatureDefault(true)
	const [decision, setDecision] = React.useState<"agreed" | "disagreed">("agreed")
	const [note, setNote] = React.useState("")
	const [commissionResult, setCommissionResult] = React.useState<NotarialCtcCommissionResult | "">(
		""
	)
	const [validFrom, setValidFrom] = React.useState("")
	const [validTo, setValidTo] = React.useState("")
	const [recordResults, setRecordResults] = React.useState<NotarialCtcRecordResult[]>([])
	const [releaseItems, setReleaseItems] = React.useState<NotarialCtcReleaseItem[]>([
		"notarized_document",
	])
	const [releaseOther, setReleaseOther] = React.useState("")
	const [signature, setSignature] = React.useState<NotarialSignatureValue | null>(null)
	const [reasons, setReasons] = React.useState<NotarialCtcDenialReason[]>([])
	const [reasonOther, setReasonOther] = React.useState("")

	const input = {
		id: request.id,
		decision,
		note,
		...(decision === "agreed"
			? {
					verification: commissionResult
						? {
								commissionResult,
								commissionValidFrom: validFrom,
								commissionValidTo: validTo,
								recordResults,
								releaseItems,
								releaseOther,
							}
						: null,
					signature,
				}
			: { reasons, reasonOther }),
	}
	const parsed = NotarialRequestEnpDecisionInputSchema.safeParse(input)
	const error = parsed.success ? null : (parsed.error.issues[0]?.message ?? "Check the form")

	async function onSubmit() {
		if (!parsed.success) {
			toast.error(error)
			return
		}
		try {
			await decide.mutateAsync(parsed.data)
			toast.success(
				decision === "agreed" ? "You agreed. The client was notified." : "Sent to the super admin."
			)
		} catch (e) {
			toast.error(getOrpcMutationErrorMessage(e, "Could not save your decision."))
		}
	}

	const busy = decide.isPending
	return (
		<section className="space-y-4 rounded-lg border p-4">
			<p className="text-sm font-semibold">Your decision</p>
			<div className="grid grid-cols-2 gap-2">
				{(["agreed", "disagreed"] as const).map(value => (
					<Button
						key={value}
						type="button"
						variant={decision === value ? "default" : "outline"}
						onClick={() => setDecision(value)}
						disabled={busy}
					>
						{value === "agreed" ? "Agree" : "Disagree"}
					</Button>
				))}
			</div>

			{decision === "agreed" ? (
				<div className="space-y-4">
					<fieldset className="space-y-2">
						<legend className="text-xs font-semibold">
							1. Electronic Notarial Commission Verification
						</legend>
						{NOTARIAL_CTC_COMMISSION_RESULTS.map(value => (
							<label key={value} className="flex items-start gap-2 text-xs">
								<input
									type="radio"
									name="nr-commission-result"
									className="mt-0.5"
									checked={commissionResult === value}
									onChange={() => setCommissionResult(value)}
									disabled={busy}
								/>
								<span>{NOTARIAL_CTC_COMMISSION_RESULT_LABELS[value]}</span>
							</label>
						))}
						<div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
							<div className="space-y-1">
								<Label htmlFor="nr-valid-from" className="text-xs">
									Valid from
								</Label>
								<Input
									id="nr-valid-from"
									value={validFrom}
									onChange={e => setValidFrom(e.target.value)}
									className="h-8 text-sm"
								/>
							</div>
							<div className="space-y-1">
								<Label htmlFor="nr-valid-to" className="text-xs">
									Valid to
								</Label>
								<Input
									id="nr-valid-to"
									value={validTo}
									onChange={e => setValidTo(e.target.value)}
									className="h-8 text-sm"
								/>
							</div>
						</div>
					</fieldset>
					<fieldset className="space-y-2">
						<legend className="text-xs font-semibold">
							2. Electronic Notarial Record Verification
						</legend>
						{NOTARIAL_CTC_RECORD_RESULTS.map(value => (
							<label key={value} className="flex items-start gap-2 text-xs">
								<Checkbox
									checked={recordResults.includes(value)}
									onCheckedChange={c => setRecordResults(list => toggle(list, value, c === true))}
									disabled={busy}
								/>
								<span>{NOTARIAL_CTC_RECORD_RESULT_LABELS[value]}</span>
							</label>
						))}
					</fieldset>
					<fieldset className="space-y-2">
						<legend className="text-xs font-semibold">3. Documents and records to release</legend>
						{NOTARIAL_CTC_RELEASE_ITEMS.map(value => (
							<label key={value} className="flex items-start gap-2 text-xs">
								<Checkbox
									checked={releaseItems.includes(value)}
									onCheckedChange={c => setReleaseItems(list => toggle(list, value, c === true))}
									disabled={busy}
								/>
								<span>{NOTARIAL_CTC_RELEASE_ITEM_LABELS[value]}</span>
							</label>
						))}
						{releaseItems.includes("other") ? (
							<Input
								aria-label="Other record to release"
								value={releaseOther}
								onChange={e => setReleaseOther(e.target.value)}
								className="h-8 text-sm"
							/>
						) : null}
					</fieldset>
					<NotarialSignatureField
						value={signature}
						onChange={setSignature}
						disabled={busy}
						defaultSignature={savedSignature}
						label="Your e-signature (required to agree)"
						hint="It signs the Notice of Approval, above your name, address and email. Your saved signature is preloaded; clear it to draw a new one."
					/>
				</div>
			) : (
				<fieldset className="space-y-2">
					<legend className="text-xs font-semibold">Reasons (tick at least one)</legend>
					{NOTARIAL_CTC_DENIAL_REASONS.map(value => (
						<label key={value} className="flex items-start gap-2 text-xs">
							<Checkbox
								checked={reasons.includes(value)}
								onCheckedChange={c => setReasons(list => toggle(list, value, c === true))}
								disabled={busy}
							/>
							<span>{NOTARIAL_CTC_DENIAL_REASON_LABELS[value]}</span>
						</label>
					))}
					{reasons.includes("other") ? (
						<Input
							aria-label="Other reason"
							value={reasonOther}
							onChange={e => setReasonOther(e.target.value)}
							className="h-8 text-sm"
						/>
					) : null}
				</fieldset>
			)}

			<div className="space-y-1">
				<Label htmlFor="nr-enp-note" className="text-xs font-medium">
					Note (required)
				</Label>
				<Textarea
					id="nr-enp-note"
					value={note}
					onChange={e => setNote(e.target.value)}
					className="min-h-16 text-sm"
				/>
			</div>
			{error ? <p className="text-destructive text-xs">{error}</p> : null}
			<Button
				type="button"
				className="w-full sm:w-auto"
				disabled={busy || Boolean(error)}
				onClick={onSubmit}
			>
				{decision === "agreed" ? "Sign and agree" : "Disagree"}
			</Button>
		</section>
	)
}
