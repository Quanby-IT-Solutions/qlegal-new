"use client"

import {
	EXPECTED_SESSION_SIGNER_COUNT_DEFAULT,
	EXPECTED_SESSION_SIGNER_COUNT_MAX,
	EXPECTED_SESSION_SIGNER_COUNT_MIN,
} from "@repo/contracts"

import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"

export function ExpectedSessionSignerCountField({
	id = "expected-session-signer-count",
	value,
	onChange,
	disabled,
}: {
	id?: string
	value: number
	onChange: (next: number) => void
	disabled?: boolean
}) {
	return (
		<div className="space-y-2">
			<Label htmlFor={id}>How many people will sign, including you and the notary?</Label>
			<Input
				id={id}
				type="number"
				min={EXPECTED_SESSION_SIGNER_COUNT_MIN}
				max={EXPECTED_SESSION_SIGNER_COUNT_MAX}
				step={1}
				value={value}
				disabled={disabled}
				onChange={e => {
					const parsed = Number.parseInt(e.target.value, 10)
					if (Number.isNaN(parsed)) {
						onChange(EXPECTED_SESSION_SIGNER_COUNT_DEFAULT)
						return
					}
					onChange(
						Math.min(
							EXPECTED_SESSION_SIGNER_COUNT_MAX,
							Math.max(EXPECTED_SESSION_SIGNER_COUNT_MIN, parsed)
						)
					)
				}}
			/>
			<p className="text-muted-foreground text-xs leading-relaxed">
				Count everyone who will sign the document in this session (e.g. 2 = you and the notary
				only).
			</p>
		</div>
	)
}
