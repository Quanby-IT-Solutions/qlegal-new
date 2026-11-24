"use client"

import * as React from "react"
import { ArrowLeft01Icon, FloppyDiskIcon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { toast } from "sonner"

import { Button } from "@/core/components/ui/button"
import { Checkbox } from "@/core/components/ui/checkbox"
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
import {
	exportCustomLegalTemplate,
	useLegalTemplateFieldsQuery,
	useLegalTemplateFormDraftQuery,
	useLegalTemplateFormPreviewQuery,
	useUpsertLegalTemplateFormDraftMutation,
	useValidateLegalTemplateUploadMutation,
} from "@/features/legal-templates/api/legal-templates.hooks"
import { ExportTemplateDialog } from "@/features/legal-templates/components/export-template-dialog"
import { LegalTemplateReplaceButton } from "@/features/legal-templates/components/legal-template-replace-button"
import type { TemplateId } from "@/features/legal-templates/types"

type FormValues = Record<string, unknown>

type LegalTemplateField = {
	id: string
	key: string
	label: string
	type: "text" | "textarea" | "date" | "number" | "checkbox" | "select"
	required: boolean
	options: string[]
	helpText: string | null
	inputMode: "default" | "middle_name" | "phone_number" | null
}

type LegalTemplateFormDraft = {
	formId: string
	draftData: FormValues
}

type LegalTemplateFormPreview = {
	formId: string
	templateText: string
}

const LOCAL_DRAFT_PREFIX = "qlegal:legal-template-form-draft:"

function localDraftKey(formId: string) {
	return `${LOCAL_DRAFT_PREFIX}${formId}`
}

function readLocalDraft(formId: string): FormValues | null {
	try {
		const saved = localStorage.getItem(localDraftKey(formId))
		if (!saved) return null

		const parsed: unknown = JSON.parse(saved)
		return parsed && typeof parsed === "object" && !Array.isArray(parsed)
			? (parsed as FormValues)
			: null
	} catch {
		return null
	}
}

function writeLocalDraft(formId: string, values: FormValues) {
	try {
		localStorage.setItem(localDraftKey(formId), JSON.stringify(values))
	} catch {
		/* storage full or unavailable */
	}
}

function isMissingRequiredValue(field: LegalTemplateField, value: unknown) {
	if (field.type === "checkbox") return value !== true
	if (typeof value === "string") return !value.trim()
	return value === null || value === undefined
}

function valueForInput(value: unknown) {
	return typeof value === "string" || typeof value === "number" ? String(value) : ""
}

function sanitizeFieldValue(field: LegalTemplateField, value: unknown) {
	if (typeof value !== "string") return value

	if (field.type === "number") {
		const digitsAndDots = value.replace(/[^\d.]/g, "")
		const [integerPart = "", ...decimalParts] = digitsAndDots.split(".")
		const normalizedInteger = integerPart.replace(/\D+/g, "")
		const normalizedDecimal = decimalParts.join("").replace(/\D+/g, "")

		return normalizedDecimal.length > 0
			? `${normalizedInteger || "0"}.${normalizedDecimal}`
			: normalizedInteger
	}

	if (field.inputMode === "phone_number") {
		return value.replace(/\D+/g, "")
	}

	if (field.inputMode === "middle_name") {
		return value.replace(/[^\p{L} .'-]/gu, "")
	}

	return value
}

function sanitizeDraftValues(fields: LegalTemplateField[], draftData: FormValues) {
	const nextValues: FormValues = {}
	for (const field of fields) {
		nextValues[field.key] = sanitizeFieldValue(field, draftData[field.key])
	}
	return nextValues
}

function previewValue(field: LegalTemplateField, value: unknown) {
	if (field.type === "checkbox") return value === true ? "Yes" : "No"
	const inputValue = valueForInput(value)
	return inputValue.trim() || `{{${field.key}}}`
}

function renderPreviewText({
	templateText,
	fields,
	values,
}: {
	templateText: string
	fields: LegalTemplateField[]
	values: FormValues
}) {
	const fieldsByKey = new Map(fields.map(field => [field.key, field]))
	return templateText.replaceAll(/{{\s*([a-zA-Z][a-zA-Z0-9_]*)\s*}}/g, (match, key: string) => {
		const field = fieldsByKey.get(key)
		if (!field) return match
		return previewValue(field, values[key])
	})
}

function DocumentPreview({
	formName,
	fields,
	values,
	templateText,
	isPreviewLoading,
}: {
	formName: string
	fields: LegalTemplateField[]
	values: FormValues
	templateText?: string
	isPreviewLoading: boolean
}) {
	const renderedText = templateText?.trim()
		? renderPreviewText({ templateText, fields, values })
		: null
	const previewLines = renderedText?.split(/\r?\n/) ?? []

	return (
		<div
			id="legal-template-print-area"
			className="min-h-264 w-204 shrink-0 bg-white px-20 py-20 font-serif text-[10pt] leading-relaxed text-black shadow-lg"
			style={{ fontFamily: "Times New Roman, Times, serif" }}
		>
			{isPreviewLoading ? (
				<p className="text-gray-500">Loading document preview...</p>
			) : renderedText ? (
				<div className="space-y-3 whitespace-pre-wrap">
					{previewLines.map((line, index) => (
						<p key={index} className="min-h-5 text-justify break-words">
							{line || "\u00a0"}
						</p>
					))}
				</div>
			) : fields.length > 0 ? (
				<div>
					<div className="mb-6 text-center text-[12pt] font-bold underline">{formName}</div>
					<div className="space-y-4">
						{fields.map(field => (
							<p key={field.id} className="text-justify">
								<span className="font-bold">{field.label}: </span>
								<span className="underline">{previewValue(field, values[field.key])}</span>
							</p>
						))}
					</div>
				</div>
			) : (
				<p className="text-gray-500">
					No configured placeholders yet. Upload a DOCX with placeholders such as{" "}
					<span className="font-mono">{"{{client_name}}"}</span>, then configure its fields.
				</p>
			)}
		</div>
	)
}

export function CustomDocxTemplateEditor({
	formId,
	formName,
	builtInTemplateId,
	uploadId,
	validationStatus,
	onBack,
}: {
	formId: string
	formName: string
	builtInTemplateId?: TemplateId
	uploadId?: string
	validationStatus?: "pending" | "valid" | "invalid"
	onBack?: () => void
}) {
	const validateUpload = useValidateLegalTemplateUploadMutation() as unknown as {
		mutateAsync: (input: { uploadId: string }) => Promise<unknown>
	}
	const [validatedUploadId, setValidatedUploadId] = React.useState<string | null>(null)
	const needsValidation =
		validationStatus === "pending" && Boolean(uploadId) && validatedUploadId !== uploadId
	const fieldsQuery = useLegalTemplateFieldsQuery(needsValidation ? null : formId)
	const draftQuery = useLegalTemplateFormDraftQuery(needsValidation ? null : formId)
	const previewQuery = useLegalTemplateFormPreviewQuery(needsValidation ? null : formId)

	const validationStartedForRef = React.useRef<string | null>(null)
	const validateUploadAsync = validateUpload.mutateAsync

	React.useEffect(() => {
		if (!needsValidation || !uploadId || validationStartedForRef.current === uploadId) return
		validationStartedForRef.current = uploadId
		void validateUploadAsync({ uploadId })
			.catch(error => {
				toast.error(error instanceof Error ? error.message : "Unable to read uploaded template.")
			})
			.finally(() => setValidatedUploadId(uploadId))
	}, [needsValidation, uploadId, validateUploadAsync])
	const saveDraftMutation = useUpsertLegalTemplateFormDraftMutation() as unknown as {
		isPending: boolean
		mutateAsync: (input: { formId: string; draftData: FormValues }) => Promise<unknown>
	}
	const [values, setValues] = React.useState<FormValues>({})
	const valuesRef = React.useRef(values)
	React.useLayoutEffect(() => {
		valuesRef.current = values
	}, [values])
	const [exportDialogOpen, setExportDialogOpen] = React.useState(false)
	const [hydratedDraftFormId, setHydratedDraftFormId] = React.useState<string | null>(null)
	const fields = React.useMemo(
		() => (fieldsQuery.data ?? []) as LegalTemplateField[],
		[fieldsQuery.data]
	)
	const draft = draftQuery.data as LegalTemplateFormDraft | undefined
	const preview = previewQuery.data as LegalTemplateFormPreview | undefined

	React.useEffect(() => {
		setValues({})
		setExportDialogOpen(false)
		setHydratedDraftFormId(null)
	}, [formId])

	React.useEffect(() => {
		if (draftQuery.isSuccess && hydratedDraftFormId !== formId) {
			const localDraft = readLocalDraft(formId)
			setValues(
				sanitizeDraftValues(fields, {
					...(draft?.formId === formId ? draft.draftData : {}),
					...localDraft,
				})
			)
			setHydratedDraftFormId(formId)
		}
	}, [draft, draftQuery.isSuccess, fields, formId, hydratedDraftFormId])

	const isFormReady =
		fieldsQuery.isSuccess && draftQuery.isSuccess && hydratedDraftFormId === formId

	React.useEffect(() => {
		if (!isFormReady) return
		writeLocalDraft(formId, values)
	}, [formId, isFormReady, values])

	React.useEffect(() => {
		if (!isFormReady) return
		const persist = () => writeLocalDraft(formId, valuesRef.current)
		window.addEventListener("pagehide", persist)
		return () => {
			window.removeEventListener("pagehide", persist)
			persist()
		}
	}, [formId, isFormReady])

	function setValue(field: LegalTemplateField, value: unknown) {
		setValues(current => ({ ...current, [field.key]: sanitizeFieldValue(field, value) }))
	}

	async function handleSaveDraft() {
		try {
			await saveDraftMutation.mutateAsync({ formId, draftData: values })
			toast.success("Draft saved.")
		} catch (error) {
			toast.error(error instanceof Error ? error.message : "Unable to save draft.")
		}
	}

	async function handleExport(format: "docx" | "pdf") {
		const missingField = fields.find(
			field => field.required && isMissingRequiredValue(field, values[field.key])
		)
		if (missingField) {
			toast.error(`Complete required field: ${missingField.label}`)
			throw new Error("Required fields are incomplete")
		}

		try {
			await exportCustomLegalTemplate({ formId, format, values })
			toast.success("Template exported.")
		} catch (error) {
			toast.error(error instanceof Error ? error.message : "Unable to export template.")
			throw error
		}
	}

	return (
		<div className="flex flex-col gap-4">
			<div className="flex flex-wrap items-center gap-3">
				{onBack ? (
					<Button type="button" variant="outline" size="sm" onClick={onBack}>
						<HugeiconsIcon icon={ArrowLeft01Icon} className="size-4" />
						Templates
					</Button>
				) : null}
				<div className="min-w-0 flex-1">
					<h1 className="truncate text-sm font-medium">{formName}</h1>
				</div>
				<span className="text-muted-foreground text-xs">Auto-saved in this browser</span>
				<Button
					type="button"
					variant="outline"
					size="sm"
					onClick={() => void handleSaveDraft()}
					disabled={!isFormReady || saveDraftMutation.isPending}
				>
					<HugeiconsIcon icon={FloppyDiskIcon} className="size-4" />
					{saveDraftMutation.isPending ? "Saving..." : "Save Draft"}
				</Button>
				{builtInTemplateId ? (
					<LegalTemplateReplaceButton
						builtInTemplateId={builtInTemplateId}
						templateName={formName}
					/>
				) : null}
				<Button
					type="button"
					size="sm"
					onClick={() => setExportDialogOpen(true)}
					disabled={!isFormReady}
				>
					Export
				</Button>
			</div>

			<div className="flex min-w-0 flex-col gap-4 lg:h-[calc(100vh-140px)] lg:flex-row lg:gap-6">
				<div className="w-full shrink-0 space-y-4 lg:w-80 lg:overflow-y-auto lg:pr-2">
					{needsValidation ? (
						<p className="text-muted-foreground text-sm">Reading uploaded template...</p>
					) : !isFormReady ? (
						<p className="text-muted-foreground text-sm">Loading form...</p>
					) : fields.length === 0 ? (
						<p className="text-muted-foreground rounded-lg border border-dashed p-4 text-sm">
							No fillable fields were found in this DOCX. Re-upload it from the Template Manager and
							mark the blanks with {"{{placeholders}}"} so they can be filled in here.
						</p>
					) : (
						<div>
							<p className="text-muted-foreground mb-3 text-xs font-semibold tracking-wide uppercase">
								Template Fields
							</p>
							<div className="space-y-3">
								{fields.map(field => {
									const id = `legal-template-${formId}-${field.key}`
									const value = values[field.key]

									if (field.type === "checkbox") {
										return (
											<div key={field.id} className="space-y-1.5">
												<div className="flex items-center gap-2">
													<Checkbox
														id={id}
														aria-label={field.label}
														checked={value === true}
														onCheckedChange={checked => setValue(field, checked === true)}
													/>
													<Label htmlFor={id}>
														{field.label}
														{field.required ? " (required)" : ""}
													</Label>
												</div>
												{field.helpText ? (
													<p className="text-muted-foreground text-xs">{field.helpText}</p>
												) : null}
											</div>
										)
									}

									return (
										<div key={field.id} className="space-y-1.5">
											<Label htmlFor={id}>
												{field.label}
												{field.required ? " (required)" : ""}
											</Label>
											{field.type === "textarea" ? (
												<Textarea
													id={id}
													value={valueForInput(value)}
													onChange={event => setValue(field, event.target.value)}
													className="min-h-18 text-sm"
												/>
											) : field.type === "select" ? (
												<Select
													value={valueForInput(value) || null}
													onValueChange={nextValue => setValue(field, nextValue)}
												>
													<SelectTrigger id={id} aria-label={field.label} className="w-full">
														<SelectValue>{valueForInput(value) || "Select an option"}</SelectValue>
													</SelectTrigger>
													<SelectContent>
														{field.options.map(option => (
															<SelectItem key={option} value={option}>
																{option}
															</SelectItem>
														))}
													</SelectContent>
												</Select>
											) : (
												<Input
													id={id}
													type={
														field.inputMode === "phone_number"
															? "tel"
															: field.type === "date" || field.type === "number"
																? field.type
																: "text"
													}
													value={valueForInput(value)}
													onChange={event => setValue(field, event.target.value)}
													inputMode={
														field.inputMode === "phone_number"
															? "numeric"
															: field.type === "number"
																? "decimal"
																: undefined
													}
													pattern={
														field.inputMode === "phone_number"
															? "[0-9]*"
															: field.type === "number"
																? "[0-9]*[.]?[0-9]*"
																: undefined
													}
													maxLength={field.inputMode === "phone_number" ? 15 : undefined}
													className="h-8 text-sm"
												/>
											)}
											{field.helpText ? (
												<p className="text-muted-foreground text-xs">{field.helpText}</p>
											) : null}
										</div>
									)
								})}
							</div>
						</div>
					)}
				</div>

				<div className="min-w-0 flex-1 overflow-x-auto lg:overflow-auto">
					<div className="mb-3 flex items-center gap-2">
						<span className="text-muted-foreground text-xs">Document Preview</span>
						<span className="bg-muted rounded px-1.5 py-0.5 text-xs">Live</span>
					</div>
					<div className="overflow-auto rounded-lg border bg-gray-100 p-4">
						<div
							className="origin-top-left"
							style={{
								transform: "scale(0.75)",
								transformOrigin: "top left",
								width: "612pt",
								marginBottom: "-25%",
							}}
						>
							<DocumentPreview
								formName={formName}
								fields={isFormReady ? fields : []}
								values={values}
								templateText={preview?.templateText}
								isPreviewLoading={needsValidation || previewQuery.isLoading}
							/>
						</div>
					</div>
				</div>
			</div>

			<ExportTemplateDialog
				open={exportDialogOpen}
				onOpenChange={setExportDialogOpen}
				onExport={handleExport}
			/>
		</div>
	)
}
