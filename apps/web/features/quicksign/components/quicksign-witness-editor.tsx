"use client"

import { Delete02Icon, PlusSignIcon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { Button } from "@/core/components/ui/button"
import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"

import type { WitnessPayload } from "../lib/fixtures"

const EMPTY_WITNESS: WitnessPayload = { email: "", firstName: "", lastName: "" }

export function isWitnessFieldComplete(witness: WitnessPayload): boolean {
	return (
		witness.firstName.trim().length > 0 &&
		witness.lastName.trim().length > 0 &&
		/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(witness.email.trim())
	)
}

export function witnessesFormValid(witnesses: WitnessPayload[]): boolean {
	return witnesses.every(w => {
		const anyFilled =
			w.email.trim().length > 0 || w.firstName.trim().length > 0 || w.lastName.trim().length > 0
		return !anyFilled || isWitnessFieldComplete(w)
	})
}

export function normalizedWitnessPayloads(witnesses: WitnessPayload[]): WitnessPayload[] {
	return witnesses.filter(isWitnessFieldComplete)
}

interface QuicksignWitnessEditorProps {
	witnesses: WitnessPayload[]
	disabled?: boolean
	compact?: boolean
	onChange: (next: WitnessPayload[]) => void
}

export function QuicksignWitnessEditor({
	witnesses,
	disabled = false,
	compact = false,
	onChange,
}: QuicksignWitnessEditorProps) {
	function addWitness() {
		if (witnesses.length >= 2) return
		onChange([...witnesses, { ...EMPTY_WITNESS }])
	}

	function updateWitness(index: number, patch: Partial<WitnessPayload>) {
		onChange(witnesses.map((w, i) => (i === index ? { ...w, ...patch } : w)))
	}

	function removeWitness(index: number) {
		onChange(witnesses.filter((_, i) => i !== index))
	}

	return (
		<div className={compact ? "space-y-2" : "space-y-3"}>
			<div className="flex items-center justify-between gap-2">
				<div>
					<p className="text-xs font-medium">Witnesses</p>
					<p className="text-muted-foreground text-[0.6875rem] leading-snug">
						Optional per document. Each witness needs a registered client account.
					</p>
				</div>
				{witnesses.length < 2 ? (
					<Button
						type="button"
						variant="outline"
						size="sm"
						className="h-8 text-xs"
						disabled={disabled}
						onClick={addWitness}
					>
						<HugeiconsIcon icon={PlusSignIcon} className="size-3.5" strokeWidth={2} />
						Add witness
					</Button>
				) : null}
			</div>

			{witnesses.length === 0 ? (
				<p className="text-muted-foreground text-[0.6875rem]">No witnesses added.</p>
			) : null}

			{witnesses.map((witness, index) => (
				<div key={`witness-${index}`} className="bg-muted/30 space-y-2 rounded-md border p-2.5">
					<div className="flex items-center justify-between gap-2">
						<p className="text-[0.6875rem] font-medium">Witness {index + 1}</p>
						<Button
							type="button"
							variant="ghost"
							size="icon-sm"
							disabled={disabled}
							onClick={() => removeWitness(index)}
							aria-label={`Remove witness ${index + 1}`}
						>
							<HugeiconsIcon icon={Delete02Icon} className="size-3.5" strokeWidth={2} />
						</Button>
					</div>
					<div className="space-y-1">
						<Label htmlFor={`qs-card-witness-email-${index}`} className="text-[0.6875rem]">
							Email
						</Label>
						<Input
							id={`qs-card-witness-email-${index}`}
							type="email"
							className="h-8 text-xs"
							placeholder="witness@example.com"
							value={witness.email}
							disabled={disabled}
							onChange={e => updateWitness(index, { email: e.target.value })}
						/>
					</div>
					<div className="grid grid-cols-2 gap-2">
						<div className="space-y-1">
							<Label htmlFor={`qs-card-witness-first-${index}`} className="text-[0.6875rem]">
								First name
							</Label>
							<Input
								id={`qs-card-witness-first-${index}`}
								className="h-8 text-xs"
								value={witness.firstName}
								disabled={disabled}
								onChange={e => updateWitness(index, { firstName: e.target.value })}
							/>
						</div>
						<div className="space-y-1">
							<Label htmlFor={`qs-card-witness-last-${index}`} className="text-[0.6875rem]">
								Last name
							</Label>
							<Input
								id={`qs-card-witness-last-${index}`}
								className="h-8 text-xs"
								value={witness.lastName}
								disabled={disabled}
								onChange={e => updateWitness(index, { lastName: e.target.value })}
							/>
						</div>
					</div>
				</div>
			))}
		</div>
	)
}
