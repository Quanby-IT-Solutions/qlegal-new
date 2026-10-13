"use client"

import * as React from "react"
import { FloppyDiskIcon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { toast } from "sonner"

import { Button } from "@/core/components/ui/button"
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/core/components/ui/dialog"
import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/core/components/ui/select"
import { Switch } from "@/core/components/ui/switch"
import { Textarea } from "@/core/components/ui/textarea"
import { useUpsertLegalTemplateFieldsMutation } from "@/features/legal-templates/api/legal-templates.hooks"

type LegalTemplateFieldType = "text" | "textarea" | "date" | "number" | "checkbox" | "select"
type LegalTemplateFieldInputMode = "default" | "middle_name" | "phone_number"

type FieldDraft = {
	key: string
	label: string
	type: LegalTemplateFieldType
	required: boolean
	helpText: string
	inputMode: LegalTemplateFieldInputMode
	options: string
}

const FIELD_TYPES: Array<{ value: LegalTemplateFieldType; label: string }> = [
	{ value: "text", label: "Text" },
	{ value: "textarea", label: "Long text" },
	{ value: "date", label: "Date" },
	{ value: "number", label: "Number" },
	{ value: "checkbox", label: "Checkbox" },
	{ value: "select", label: "Select" },
]

const FIELD_INPUT_MODES: Array<{ value: LegalTemplateFieldInputMode; label: string }> = [
	{ value: "default", label: "Default" },
	{ value: "middle_name", label: "Middle name" },
	{ value: "phone_number", label: "Phone number" },
]

type FieldUpsertInput = {
	formId: string
	fields: Array<{
		key: string
		label: string
		type: LegalTemplateFieldType
		required: boolean
		options: string[]
		defaultValue: null
		helpText: string | null
		inputMode: LegalTemplateFieldInputMode | null
		sortOrder: number
	}>
}

function defaultFieldLabel(key: string) {
	return key.replaceAll("_", " ").replace(/^./, character => character.toUpperCase())
}

function createFieldDrafts(placeholderKeys: string[]): FieldDraft[] {
	return placeholderKeys.map(key => ({
		key,
		label: defaultFieldLabel(key),
		type: "text",
		required: false,
		helpText: "",
		inputMode: "default",
		options: "",
	}))
}

function parseOptions(options: string) {
	return options
		.split("\n")
		.map(option => option.trim())
		.filter(Boolean)
}

export function LegalTemplateFieldConfigDialog({
	open,
	onOpenChange,
	formId,
	placeholderKeys,
}: {
	open: boolean
	onOpenChange: (open: boolean) => void
	formId: string | null
	placeholderKeys: string[]
}) {
	const [fields, setFields] = React.useState<FieldDraft[]>(() => createFieldDrafts(placeholderKeys))
	const upsertFields = useUpsertLegalTemplateFieldsMutation() as unknown as {
		isPending: boolean
		mutateAsync: (input: FieldUpsertInput) => Promise<unknown>
	}

	React.useEffect(() => {
		if (open) setFields(createFieldDrafts(placeholderKeys))
	}, [open, placeholderKeys])

	const hasInvalidSelect = fields.some(
		field => field.type === "select" && parseOptions(field.options).length === 0
	)
	const hasEmptyLabel = fields.some(field => !field.label.trim())

	function updateField(index: number, updates: Partial<FieldDraft>) {
		setFields(current =>
			current.map((field, currentIndex) =>
				currentIndex === index ? { ...field, ...updates } : field
			)
		)
	}

	async function handleSave() {
		if (!formId || hasInvalidSelect || hasEmptyLabel) return
		try {
			await upsertFields.mutateAsync({
				formId,
				fields: fields.map((field, sortOrder) => ({
					key: field.key,
					label: field.label.trim(),
					type: field.type,
					required: field.required,
					options: field.type === "select" ? parseOptions(field.options) : [],
					defaultValue: null,
					helpText: field.helpText.trim() || null,
					inputMode: field.inputMode === "default" ? null : field.inputMode,
					sortOrder,
				})),
			})
			toast.success("Legal form fields saved.")
			onOpenChange(false)
		} catch (error) {
			toast.error(error instanceof Error ? error.message : "Unable to save legal form fields.")
		}
	}

	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent
				className="max-h-[calc(100vh-2rem)] gap-0 overflow-hidden p-0 sm:max-w-3xl"
				showCloseButton={!upsertFields.isPending}
			>
				<DialogHeader className="gap-2 p-5 pr-12">
					<DialogTitle>Configure Form Fields</DialogTitle>
					<DialogDescription>
						Set how each detected DOCX placeholder appears in the legal form.
					</DialogDescription>
				</DialogHeader>

				<div className="min-h-0 overflow-y-auto border-y px-5 py-4">
					<div className="grid gap-4">
						{fields.map((field, index) => (
							<div
								key={field.key}
								className="grid gap-4 border-b pb-4 last:border-b-0 last:pb-0 sm:grid-cols-[minmax(0,1fr)_11rem]"
							>
								<div className="grid gap-4">
									<div className="grid gap-2">
										<Label htmlFor={`legal-field-label-${field.key}`}>Label</Label>
										<Input
											id={`legal-field-label-${field.key}`}
											value={field.label}
											disabled={upsertFields.isPending}
											onChange={event => updateField(index, { label: event.target.value })}
										/>
									</div>

									<div className="grid gap-2">
										<Label htmlFor={`legal-field-help-${field.key}`}>Help text</Label>
										<Input
											id={`legal-field-help-${field.key}`}
											value={field.helpText}
											disabled={upsertFields.isPending}
											onChange={event => updateField(index, { helpText: event.target.value })}
											placeholder="Optional guidance for the person completing this form"
										/>
									</div>

									{field.type === "select" ? (
										<div className="grid gap-2">
											<Label htmlFor={`legal-field-options-${field.key}`}>Options</Label>
											<Textarea
												id={`legal-field-options-${field.key}`}
												value={field.options}
												disabled={upsertFields.isPending}
												onChange={event => updateField(index, { options: event.target.value })}
												placeholder={"One option per line\nSingle\nMarried"}
												rows={3}
											/>
											{parseOptions(field.options).length === 0 ? (
												<p className="text-destructive text-xs">Enter at least one option.</p>
											) : null}
										</div>
									) : null}
								</div>

								<div className="grid content-start gap-4">
									<div className="grid gap-2">
										<Label htmlFor={`legal-field-type-${field.key}`}>Type</Label>
										<Select
											value={field.type}
											disabled={upsertFields.isPending}
											onValueChange={value =>
												updateField(index, { type: value as LegalTemplateFieldType })
											}
										>
											<SelectTrigger id={`legal-field-type-${field.key}`} className="w-full">
												<SelectValue />
											</SelectTrigger>
											<SelectContent>
												{FIELD_TYPES.map(type => (
													<SelectItem key={type.value} value={type.value}>
														{type.label}
													</SelectItem>
												))}
											</SelectContent>
										</Select>
									</div>

									<div className="grid gap-2">
										<Label htmlFor={`legal-field-input-mode-${field.key}`}>Input rule</Label>
										<Select
											value={field.inputMode}
											disabled={upsertFields.isPending || field.type !== "text"}
											onValueChange={value =>
												updateField(index, { inputMode: value as LegalTemplateFieldInputMode })
											}
										>
											<SelectTrigger id={`legal-field-input-mode-${field.key}`} className="w-full">
												<SelectValue />
											</SelectTrigger>
											<SelectContent>
												{FIELD_INPUT_MODES.map(mode => (
													<SelectItem key={mode.value} value={mode.value}>
														{mode.label}
													</SelectItem>
												))}
											</SelectContent>
										</Select>
									</div>

									<div className="flex items-center justify-between gap-3">
										<Label htmlFor={`legal-field-required-${field.key}`}>Required</Label>
										<Switch
											id={`legal-field-required-${field.key}`}
											checked={field.required}
											disabled={upsertFields.isPending}
											onCheckedChange={required => updateField(index, { required })}
										/>
									</div>
									<p className="text-muted-foreground font-mono text-xs">
										{"{{"}
										{field.key}
										{"}}"}
									</p>
								</div>
							</div>
						))}
					</div>
				</div>

				<DialogFooter className="mx-0 mb-0 w-full rounded-none p-4 sm:px-5">
					<Button
						type="button"
						variant="outline"
						disabled={upsertFields.isPending}
						onClick={() => onOpenChange(false)}
					>
						Cancel
					</Button>
					<Button
						type="button"
						disabled={upsertFields.isPending || hasInvalidSelect || hasEmptyLabel || !formId}
						onClick={handleSave}
					>
						<HugeiconsIcon icon={FloppyDiskIcon} className="size-4" />
						{upsertFields.isPending ? "Saving..." : "Save fields"}
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	)
}
