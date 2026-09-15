"use client"

import { useRef, useState } from "react"

import {
	type ContractCopilotIntent,
	type ContractCopilotTone,
	type CreateContractCopilotInput,
} from "@repo/contracts"

import { Button } from "@/core/components/ui/button"
import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/core/components/ui/select"
import { Spinner } from "@/core/components/ui/spinner"
import { Textarea } from "@/core/components/ui/textarea"
import { cn } from "@/core/lib/utils"
import {
	CONTRACT_TYPE_OPTIONS,
	CONTRACT_TYPE_OTHER_VALUE,
} from "@/features/contract-copilot/lib/contract-type-options"
import {
	ACCEPTED_UPLOAD_ACCEPT,
	DocumentExtractionError,
	extractDocumentText,
} from "@/features/contract-copilot/lib/extract-document-text"

export type CopilotMode = "create" | "suggest" | "review"

const MODES: { value: CopilotMode; label: string; hint: string }[] = [
	{ value: "create", label: "Create", hint: "Draft a new contract" },
	{ value: "suggest", label: "Suggest", hint: "Improve a clause" },
	{ value: "review", label: "Review", hint: "Find risks" },
]

export function ModeSelector({
	mode,
	onModeChange,
	disabled,
}: {
	mode: CopilotMode
	onModeChange: (mode: CopilotMode) => void
	disabled?: boolean
}) {
	return (
		<div className="flex flex-wrap gap-2" role="tablist" aria-label="Copilot mode">
			{MODES.map(item => (
				<button
					key={item.value}
					type="button"
					role="tab"
					aria-selected={mode === item.value}
					disabled={disabled}
					onClick={() => onModeChange(item.value)}
					className={cn(
						"rounded-full border px-4 py-1.5 text-sm font-medium transition-colors disabled:opacity-50",
						mode === item.value
							? "bg-primary text-primary-foreground border-primary"
							: "bg-background hover:bg-muted"
					)}
				>
					{item.label}
					<span className="sr-only"> — {item.hint}</span>
				</button>
			))}
		</div>
	)
}

export function CreateForm({
	value,
	onChange,
}: {
	value: CreateContractCopilotInput
	onChange: (value: CreateContractCopilotInput) => void
}) {
	function update(patch: Partial<CreateContractCopilotInput>) {
		onChange({ ...value, ...patch })
	}
	function updateKeyTerm(key: keyof CreateContractCopilotInput["keyTerms"], term: string) {
		update({ keyTerms: { ...value.keyTerms, [key]: term } })
	}

	return (
		<div className="grid gap-3 sm:grid-cols-2">
			<div className="sm:col-span-2">
				<Field label="Contract type">
					<ContractTypeField
						value={value.contractType}
						onChange={contractType => update({ contractType })}
					/>
				</Field>
			</div>
			<Field label="Jurisdiction">
				<Input
					value={value.jurisdiction}
					onChange={event => update({ jurisdiction: event.target.value })}
					placeholder="e.g. Philippines"
				/>
			</Field>
			<Field label="Party A">
				<Input
					value={value.partyNames[0] ?? ""}
					onChange={event =>
						update({ partyNames: [event.target.value, value.partyNames[1] ?? ""] })
					}
				/>
			</Field>
			<Field label="Party B">
				<Input
					value={value.partyNames[1] ?? ""}
					onChange={event =>
						update({ partyNames: [value.partyNames[0] ?? "", event.target.value] })
					}
				/>
			</Field>
			<Field label="Payment">
				<Input
					value={value.keyTerms.payment}
					onChange={event => updateKeyTerm("payment", event.target.value)}
				/>
			</Field>
			<Field label="Term">
				<Input
					value={value.keyTerms.term}
					onChange={event => updateKeyTerm("term", event.target.value)}
				/>
			</Field>
			<Field label="Termination notice">
				<Input
					value={value.keyTerms.terminationNotice}
					onChange={event => updateKeyTerm("terminationNotice", event.target.value)}
				/>
			</Field>
			<Field label="Liability cap">
				<Input
					value={value.keyTerms.liabilityCap}
					onChange={event => updateKeyTerm("liabilityCap", event.target.value)}
				/>
			</Field>
			<Field label="Tone">
				<Select
					value={value.tone}
					onValueChange={tone => update({ tone: tone as ContractCopilotTone })}
				>
					<SelectTrigger className="w-full">
						<SelectValue />
					</SelectTrigger>
					<SelectContent>
						<SelectItem value="strict">Strict</SelectItem>
						<SelectItem value="balanced">Balanced</SelectItem>
						<SelectItem value="friendly">Friendly</SelectItem>
					</SelectContent>
				</Select>
			</Field>
		</div>
	)
}

export function SuggestIntentSelect({
	intent,
	onIntentChange,
}: {
	intent: ContractCopilotIntent
	onIntentChange: (intent: ContractCopilotIntent) => void
}) {
	return (
		<Select value={intent} onValueChange={value => onIntentChange(value as ContractCopilotIntent)}>
			<SelectTrigger className="w-44">
				<SelectValue />
			</SelectTrigger>
			<SelectContent>
				<SelectItem value="safer">Safer for me</SelectItem>
				<SelectItem value="mutual">Mutual</SelectItem>
				<SelectItem value="shorter">Shorter</SelectItem>
				<SelectItem value="stronger">Stronger</SelectItem>
				<SelectItem value="negotiation-friendly">Negotiation-friendly</SelectItem>
			</SelectContent>
		</Select>
	)
}

export function PromptTextarea({
	value,
	onChange,
	placeholder,
	invalid,
}: {
	value: string
	onChange: (value: string) => void
	placeholder: string
	invalid?: boolean
}) {
	return (
		<Textarea
			className="max-h-48 min-h-20 resize-none"
			value={value}
			onChange={event => onChange(event.target.value)}
			placeholder={placeholder}
			aria-invalid={invalid}
		/>
	)
}

export function SendButton({ pending, label }: { pending: boolean; label: string }) {
	return (
		<Button type="submit" disabled={pending} className="shrink-0">
			{pending ? (
				<>
					<Spinner /> Working...
				</>
			) : (
				label
			)}
		</Button>
	)
}

export function PromptShell({
	children,
	onSubmit,
	error,
	disclaimer,
}: {
	children: React.ReactNode
	onSubmit: () => void
	error?: string
	disclaimer: string
}) {
	return (
		<form
			className="bg-background space-y-3 rounded-lg border p-4 shadow-sm"
			onSubmit={event => {
				event.preventDefault()
				onSubmit()
			}}
		>
			{children}
			{error ? <p className="text-destructive text-sm">{error}</p> : null}
			<p className="text-muted-foreground text-xs">{disclaimer}</p>
		</form>
	)
}

function ContractTypeField({
	value,
	onChange,
}: {
	value: string
	onChange: (value: string) => void
}) {
	const optionValues = new Set(CONTRACT_TYPE_OPTIONS.map(o => o.value))
	const [selectValue, setSelectValue] = useState(() => {
		if (!value) return ""
		if (optionValues.has(value)) return value
		return CONTRACT_TYPE_OTHER_VALUE
	})

	function handleSelectChange(next: string | null) {
		if (!next) return
		setSelectValue(next)
		if (next !== CONTRACT_TYPE_OTHER_VALUE) onChange(next)
	}

	return (
		<div className="space-y-1.5">
			<Select value={selectValue} onValueChange={handleSelectChange}>
				<SelectTrigger className="w-full">
					<SelectValue />
				</SelectTrigger>
				<SelectContent>
					{CONTRACT_TYPE_OPTIONS.map(opt => (
						<SelectItem key={opt.value} value={opt.value}>
							{opt.label}
						</SelectItem>
					))}
				</SelectContent>
			</Select>
			{selectValue === CONTRACT_TYPE_OTHER_VALUE && (
				<Input
					value={value}
					onChange={event => onChange(event.target.value)}
					placeholder="Describe the contract type"
				/>
			)}
		</div>
	)
}

export function FileUploadButton({
	onExtracted,
	onError,
	disabled,
}: {
	onExtracted: (text: string, fileName: string) => void
	onError: (message: string) => void
	disabled?: boolean
}) {
	const inputRef = useRef<HTMLInputElement>(null)
	const [extracting, setExtracting] = useState(false)

	async function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
		const file = event.target.files?.[0]
		if (!file) return
		setExtracting(true)
		try {
			const text = await extractDocumentText(file)
			onExtracted(text, file.name)
		} catch (caught) {
			onError(caught instanceof DocumentExtractionError ? caught.message : "Could not read file.")
		} finally {
			setExtracting(false)
			if (inputRef.current) inputRef.current.value = ""
		}
	}

	return (
		<>
			<input
				ref={inputRef}
				type="file"
				accept={ACCEPTED_UPLOAD_ACCEPT}
				className="sr-only"
				disabled={disabled || extracting}
				onChange={handleFileChange}
			/>
			<Button
				type="button"
				variant="outline"
				size="sm"
				disabled={disabled || extracting}
				onClick={() => inputRef.current?.click()}
			>
				{extracting ? (
					<>
						<Spinner /> Extracting...
					</>
				) : (
					"Upload file"
				)}
			</Button>
		</>
	)
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
	return (
		<div className="space-y-1.5">
			<Label className="text-xs">{label}</Label>
			{children}
		</div>
	)
}
