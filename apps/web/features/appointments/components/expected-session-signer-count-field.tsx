"use client"

import {
	EXPECTED_SESSION_SIGNER_COUNT_DEFAULT,
	EXPECTED_SESSION_SIGNER_COUNT_MAX,
	EXPECTED_SESSION_SIGNER_COUNT_MIN,
} from "@repo/contracts"

import { Label } from "@/core/components/ui/label"
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/core/components/ui/select"

const SIGNER_COUNT_OPTIONS = Array.from(
	{ length: EXPECTED_SESSION_SIGNER_COUNT_MAX - EXPECTED_SESSION_SIGNER_COUNT_MIN + 1 },
	(_, index) => EXPECTED_SESSION_SIGNER_COUNT_MIN + index
)

function clampSignerCount(value: number): number {
	return Math.max(
		EXPECTED_SESSION_SIGNER_COUNT_MIN,
		Math.floor(value) || EXPECTED_SESSION_SIGNER_COUNT_DEFAULT
	)
}

function signerCountOptionsFor(value: number): number[] {
	if (value <= EXPECTED_SESSION_SIGNER_COUNT_MAX) return SIGNER_COUNT_OPTIONS
	return [...SIGNER_COUNT_OPTIONS, value]
}

function signerOptionLabel(count: number, audience: "client" | "enp"): string {
	if (count === 2) {
		return audience === "enp" ? "2 — you and the principal only" : "2 — you and the notary only"
	}
	return `${count} signers`
}

export function ExpectedSessionSignerCountField({
	id = "expected-session-signer-count",
	value,
	onChange,
	disabled,
	audience = "client",
}: {
	id?: string
	value: number
	onChange: (next: number) => void
	disabled?: boolean
	/** Client upload vs ENP quote wording. */
	audience?: "client" | "enp"
}) {
	const selected = clampSignerCount(value)

	const helperText =
		audience === "enp"
			? "Count everyone who will sign this document (e.g. 2 = you and the principal only)."
			: "Count everyone who will sign the document in this session (e.g. 2 = you and the notary only)."

	const labelText =
		audience === "enp"
			? "How many people will sign this document, including you and the principal?"
			: "How many people will sign, including you and the notary?"

	return (
		<div className="space-y-2">
			<Label htmlFor={id}>{labelText}</Label>
			<Select
				value={String(selected)}
				disabled={disabled}
				onValueChange={next => {
					if (!next) return
					onChange(Number.parseInt(next, 10))
				}}
			>
				<SelectTrigger id={id} className="w-full max-w-xs">
					<SelectValue>{signerOptionLabel(selected, audience)}</SelectValue>
				</SelectTrigger>
				<SelectContent>
					{signerCountOptionsFor(selected).map(count => (
						<SelectItem key={count} value={String(count)}>
							{signerOptionLabel(count, audience)}
						</SelectItem>
					))}
				</SelectContent>
			</Select>
			<p className="text-muted-foreground text-xs leading-relaxed">{helperText}</p>
		</div>
	)
}
