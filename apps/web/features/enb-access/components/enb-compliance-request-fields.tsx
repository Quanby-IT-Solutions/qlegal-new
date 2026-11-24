"use client"

import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/core/components/ui/select"
import { Textarea } from "@/core/components/ui/textarea"
import { manilaTodayKey } from "@/core/lib/manila-date-bounds"
import type { EnbComplianceFormState } from "@/features/enb-access/lib/enb-compliance-form"

interface EnbComplianceRequestFieldsProps {
	idPrefix: string
	values: EnbComplianceFormState
	onChange: (patch: Partial<EnbComplianceFormState>) => void
	disabled?: boolean
	/** When true, payment is locked to cash (physical ENB requests). */
	lockPaymentToCash?: boolean
	entryPlaceholder?: string
	/** When set, entry requested cannot be edited (document-scoped CTC requests). */
	lockEntryRequested?: boolean
}

export function EnbComplianceRequestFields({
	idPrefix,
	values,
	onChange,
	disabled = false,
	lockPaymentToCash = false,
	entryPlaceholder = "e.g. Book 6 / Entry 103",
	lockEntryRequested = false,
}: EnbComplianceRequestFieldsProps) {
	return (
		<div className="grid gap-4 sm:grid-cols-2">
			<div className="space-y-2">
				<Label htmlFor={`${idPrefix}-name`}>Requesting party</Label>
				<Input
					id={`${idPrefix}-name`}
					value={values.requesterName}
					onChange={e => onChange({ requesterName: e.target.value })}
					disabled={disabled}
				/>
			</div>
			<div className="space-y-2">
				<Label htmlFor={`${idPrefix}-identity-check`}>Requesting party identity check</Label>
				<Input
					id={`${idPrefix}-identity-check`}
					value={values.requestingPartyIdentityCheck}
					onChange={e => onChange({ requestingPartyIdentityCheck: e.target.value })}
					disabled={disabled}
				/>
			</div>
			<div className="space-y-2">
				<Label htmlFor={`${idPrefix}-act-date`}>Date of the notarial act performed</Label>
				<Input
					id={`${idPrefix}-act-date`}
					type="date"
					max={manilaTodayKey()}
					value={values.notarialActDate}
					onChange={e => onChange({ notarialActDate: e.target.value })}
					disabled={disabled}
					className="max-w-xs"
				/>
			</div>
			<div className="space-y-2 sm:col-span-2">
				<Label htmlFor={`${idPrefix}-doc-type`}>Type of notarial document</Label>
				<Input
					id={`${idPrefix}-doc-type`}
					value={values.documentType}
					onChange={e => onChange({ documentType: e.target.value })}
					disabled={disabled}
				/>
			</div>
			<div className="space-y-2 sm:col-span-2">
				<Label htmlFor={`${idPrefix}-principals`}>Name of principals</Label>
				<Textarea
					id={`${idPrefix}-principals`}
					value={values.principalNames}
					onChange={e => onChange({ principalNames: e.target.value })}
					disabled={disabled}
					rows={2}
				/>
			</div>
			<div className="space-y-2 sm:col-span-2">
				<Label htmlFor={`${idPrefix}-witnesses`}>Name of witnesses (if any)</Label>
				<Textarea
					id={`${idPrefix}-witnesses`}
					value={values.witnessNames}
					onChange={e => onChange({ witnessNames: e.target.value })}
					disabled={disabled}
					rows={2}
				/>
			</div>
			<div className="space-y-2 sm:col-span-2">
				<Label htmlFor={`${idPrefix}-purpose`}>Purpose of the request</Label>
				<Textarea
					id={`${idPrefix}-purpose`}
					value={values.purposeOfRequest}
					onChange={e => onChange({ purposeOfRequest: e.target.value })}
					disabled={disabled}
					rows={2}
				/>
			</div>
			<div className="space-y-2 sm:col-span-2">
				<Label htmlFor={`${idPrefix}-entry-requested`}>
					Entry requested by the requesting party
				</Label>
				<Input
					id={`${idPrefix}-entry-requested`}
					value={values.entryRequested}
					onChange={e => onChange({ entryRequested: e.target.value })}
					disabled={disabled || lockEntryRequested}
					placeholder={entryPlaceholder}
				/>
				{lockEntryRequested ? (
					<p className="text-muted-foreground text-[0.6875rem]">
						Prefilled from the signed document&apos;s registry entry.
					</p>
				) : (
					<p className="text-muted-foreground text-[0.6875rem]">
						Enter book no. only to request access to the whole book.
					</p>
				)}
			</div>
			<div className="space-y-2 sm:col-span-2">
				<Label htmlFor={`${idPrefix}-payment-method`}>Payment (cash or online)</Label>
				<Select
					value={values.paymentMethod}
					onValueChange={v => onChange({ paymentMethod: v as "cash" | "online" })}
					disabled={disabled || lockPaymentToCash}
				>
					<SelectTrigger id={`${idPrefix}-payment-method`}>
						<SelectValue />
					</SelectTrigger>
					<SelectContent>
						<SelectItem value="cash">Cash</SelectItem>
						{!lockPaymentToCash ? <SelectItem value="online">Online (AltPayNet)</SelectItem> : null}
					</SelectContent>
				</Select>
				{lockPaymentToCash ? (
					<p className="text-muted-foreground text-[0.6875rem]">
						Physical requests are recorded as cash payment per ENB guidelines.
					</p>
				) : null}
			</div>
			<div className="space-y-2 sm:col-span-2">
				<Label htmlFor={`${idPrefix}-law-enforcement`}>
					If requesting party is law enforcement, court order must be attached
				</Label>
				<div className="flex items-center gap-2">
					<input
						id={`${idPrefix}-law-enforcement`}
						type="checkbox"
						checked={values.lawEnforcementCourtOrderAttached}
						onChange={e => onChange({ lawEnforcementCourtOrderAttached: e.target.checked })}
						disabled={disabled}
					/>
					<span className="text-muted-foreground text-xs">Court order attached</span>
				</div>
			</div>
			{values.lawEnforcementCourtOrderAttached ? (
				<div className="space-y-2 sm:col-span-2">
					<Label htmlFor={`${idPrefix}-law-enforcement-notes`}>Court order description</Label>
					<Textarea
						id={`${idPrefix}-law-enforcement-notes`}
						value={values.lawEnforcementNotes}
						onChange={e => onChange({ lawEnforcementNotes: e.target.value })}
						disabled={disabled}
						rows={2}
						required
					/>
				</div>
			) : null}
		</div>
	)
}
