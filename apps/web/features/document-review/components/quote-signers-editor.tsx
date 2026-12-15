"use client"

import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
import { NativeSelect, NativeSelectOption } from "@/core/components/ui/native-select"
import { cn } from "@/core/lib/utils"

import {
	createQuoteSignerDraft,
	quoteSignerCount,
	quoteSignerDisplayNumber,
	quoteSignersAwaitNotary,
	type QuoteSignerDraft,
} from "../lib/quote-signer-drafts"

/**
 * Send quote page: the signers for one document. The client entered them at upload; the
 * ENP confirms, corrects, adds or removes them here. Stacked rows, no horizontal scroll.
 */
export function QuoteSignersEditor({
	fileObjectId,
	signers,
	onChange,
	clientSignerCount,
	editable,
	readOnlyReason,
	disabled = false,
	error,
	maxSigners,
	uploadedOnBehalf = false,
}: {
	fileObjectId: string
	signers: readonly QuoteSignerDraft[]
	onChange: (next: QuoteSignerDraft[]) => void
	/** How many signers the client listed; null when they listed none (older uploads). */
	clientSignerCount: number | null
	/** False on hybrid documents (their own setup) and consultations. */
	editable: boolean
	readOnlyReason?: string
	disabled?: boolean
	error?: string
	maxSigners: number
	/**
	 * A secretary or the ENP uploaded the document for the client: the client is labelled
	 * "Client" instead of "Uploader", and the help text says it was uploaded for them.
	 */
	uploadedOnBehalf?: boolean
}) {
	const count = quoteSignerCount(signers)
	const idBase = `rq-quote-signers-${fileObjectId}`
	const patch = (index: number, value: Partial<QuoteSignerDraft>) =>
		onChange(signers.map((signer, i) => (i === index ? { ...signer, ...value } : signer)))
	const countChanged = clientSignerCount !== null && clientSignerCount !== count
	/** The client gave only the number of signers: the ENP fills in each name and email. */
	const awaitingDetails = editable && quoteSignersAwaitNotary(signers)
	return (
		<section
			id={idBase}
			tabIndex={-1}
			aria-labelledby={`${idBase}-title`}
			aria-describedby={error ? `${idBase}-error` : undefined}
			className="min-w-0 space-y-3 outline-none"
		>
			<div className="space-y-1">
				<h4 id={`${idBase}-title`} className="text-sm font-semibold">
					Signers ({count})
				</h4>
				<p className="text-muted-foreground text-xs leading-relaxed">
					{awaitingDetails
						? `The client said ${clientSignerCount ?? count} signer${(clientSignerCount ?? count) === 1 ? "" : "s"} but did not enter their details. Ask the client in the chat for each signer's full legal name and email, then fill them in here. Invitations go out only after the client accepts and pays this quote.`
						: editable
							? uploadedOnBehalf
								? "Uploaded for the client. Check each name and email; add or remove signers if needed. Invitations go out only after the client accepts and pays this quote."
								: "From the client's upload. Check each name and email; add or remove signers if needed. Invitations go out only after the client accepts and pays this quote."
							: (readOnlyReason ??
								(uploadedOnBehalf
									? "Signers from the upload made for the client."
									: "Signers from the client's upload."))}
				</p>
			</div>
			<ol className="space-y-3">
				{signers.map((signer, index) => {
					const rowId = `${idBase}-${signer.key}`
					const lockedRow = !editable || signer.isUploader
					const displayNumber = quoteSignerDisplayNumber(signers, index)
					const rowLabel = displayNumber === null ? "Requester" : `Signer ${displayNumber}`
					return (
						<li
							key={signer.key}
							className={cn(
								"bg-card min-w-0 space-y-3 rounded-xl border p-3",
								signer.requesterOnly && "bg-muted/40"
							)}
						>
							<div className="flex flex-wrap items-center justify-between gap-2">
								<div className="flex min-w-0 flex-wrap items-center gap-2">
									<span className="text-sm font-medium">{rowLabel}</span>
									{signer.isUploader ? (
										<Badge variant="secondary">
											{uploadedOnBehalf
												? signer.requesterOnly
													? "Client · not signing"
													: "Client"
												: signer.requesterOnly
													? "Uploader · not signing"
													: "Uploader"}
										</Badge>
									) : signer.fromClientCount ? (
										<Badge variant="outline">From client&apos;s count</Badge>
									) : signer.sourcePartyIndex === null ? (
										<Badge variant="outline">Added by you</Badge>
									) : null}
								</div>
								{editable && !signer.isUploader ? (
									<Button
										type="button"
										variant="ghost"
										size="sm"
										className="text-destructive h-8"
										disabled={disabled}
										onClick={() => onChange(signers.filter((_, i) => i !== index))}
										aria-label={`Remove ${rowLabel.toLowerCase()}`}
									>
										Remove
									</Button>
								) : null}
							</div>
							{lockedRow ? (
								<div className="min-w-0 space-y-0.5 text-sm">
									<p className="font-medium break-words">{signer.name || "—"}</p>
									{signer.email ? (
										<p className="text-muted-foreground text-xs break-all">{signer.email}</p>
									) : null}
									{!signer.isUploader ? (
										<p className="text-muted-foreground text-xs">
											{signer.role === "client" ? "Client" : "Witness"}
										</p>
									) : null}
								</div>
							) : (
								<div className="grid min-w-0 gap-3 sm:grid-cols-2">
									<div className="min-w-0 space-y-1.5 sm:col-span-2">
										<Label htmlFor={`${rowId}-name`}>Full legal name</Label>
										<Input
											id={`${rowId}-name`}
											value={signer.name}
											disabled={disabled}
											autoComplete="off"
											placeholder="As it appears on their ID"
											onChange={event => patch(index, { name: event.target.value })}
										/>
									</div>
									<div className="min-w-0 space-y-1.5">
										<Label htmlFor={`${rowId}-email`}>Email</Label>
										<Input
											id={`${rowId}-email`}
											type="email"
											inputMode="email"
											autoComplete="off"
											value={signer.email}
											disabled={disabled}
											placeholder="name@example.com"
											onChange={event => patch(index, { email: event.target.value })}
										/>
									</div>
									<div className="min-w-0 space-y-1.5">
										<Label htmlFor={`${rowId}-role`}>Role</Label>
										<NativeSelect
											id={`${rowId}-role`}
											className="w-full"
											value={signer.role}
											disabled={disabled}
											onChange={event =>
												patch(index, {
													role: event.target.value === "witness" ? "witness" : "client",
												})
											}
										>
											<NativeSelectOption value="client">Client</NativeSelectOption>
											<NativeSelectOption value="witness">Witness</NativeSelectOption>
										</NativeSelect>
									</div>
								</div>
							)}
						</li>
					)
				})}
			</ol>
			{editable ? (
				<Button
					type="button"
					variant="outline"
					size="sm"
					disabled={disabled || signers.length >= maxSigners}
					onClick={() => onChange([...signers, createQuoteSignerDraft()])}
				>
					Add signer
				</Button>
			) : null}
			{countChanged ? (
				<p className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs leading-relaxed text-amber-950 dark:text-amber-50">
					The client listed {clientSignerCount} signer{clientSignerCount === 1 ? "" : "s"}. This
					quote has {count}. The client sees the change on the quote before paying.
				</p>
			) : null}
			{error ? (
				<p id={`${idBase}-error`} role="alert" className="text-destructive text-xs font-medium">
					{error}
				</p>
			) : null}
		</section>
	)
}
