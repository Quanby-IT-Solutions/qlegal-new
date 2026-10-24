"use client"

import * as React from "react"
import { Upload04Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { toast } from "sonner"

import { Alert, AlertDescription, AlertTitle } from "@/core/components/ui/alert"
import { Badge } from "@/core/components/ui/badge"
import { Button, buttonVariants } from "@/core/components/ui/button"
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/core/components/ui/card"
import {
	Collapsible,
	CollapsibleContent,
	CollapsibleTrigger,
} from "@/core/components/ui/collapsible"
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
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@/core/components/ui/table"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/core/components/ui/tabs"
import { Textarea } from "@/core/components/ui/textarea"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { cn } from "@/core/lib/utils"
import { MeetingPaymentQrCanvas } from "@/features/appointments/components/meeting/meeting-payment-qr"
import { NOTARIZATION_TYPE_OPTIONS } from "@/features/document-review/lib/constants"
import {
	DEFAULT_MOTORCYCLE_INTAKE_FIELDS,
	fieldsFromTemplateKeys,
	INTAKE_FIELD_PREFILL_OPTIONS,
	normalizeIntakeFields,
	uploadIntakeTemplateFile,
	useCreateEnterpriseIntakeTokenMutation,
	useEnterpriseIntakeEnpsQuery,
	useEnterpriseIntakeEnpTemplatesQuery,
	useEnterpriseIntakeSubmissionsQuery,
	useEnterpriseIntakeTokensQuery,
	useEnterpriseIntakeWorkflowQuery,
	useRegisterEnterpriseIntakeTemplateMutation,
	useRevokeEnterpriseIntakeTokenMutation,
	useUpsertEnterpriseIntakeWorkflowMutation,
	type EnterpriseIntakeToken,
	type IntakeFieldDefinition,
	type IntakeFieldPrefill,
	type NotarizationType,
} from "@/features/enterprise-intake/api/enterprise-intake.hooks"
import { DocxPlaceholderPrepDialog } from "@/features/legal-templates/components/docx-placeholder-prep-dialog"

function formatDate(value: string | null | undefined): string {
	if (!value) return "—"
	const date = new Date(value)
	if (Number.isNaN(date.getTime())) return value
	return date.toLocaleString("en-PH", {
		dateStyle: "medium",
		timeStyle: "short",
	})
}

function statusBadgeVariant(status: string): "default" | "secondary" | "destructive" | "outline" {
	switch (status) {
		case "assigned":
		case "completed":
			return "default"
		case "failed":
			return "destructive"
		default:
			return "secondary"
	}
}

const INTAKE_DOCX_ACCEPT =
	".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document"

const FIELD_TYPE_OPTIONS: Array<{ value: IntakeFieldDefinition["type"]; label: string }> = [
	{ value: "text", label: "Text" },
	{ value: "textarea", label: "Long text" },
	{ value: "number", label: "Number" },
	{ value: "date", label: "Date" },
	{ value: "phone", label: "Phone" },
	{ value: "select", label: "Dropdown" },
]

function prefillBadgeLabel(prefill: IntakeFieldPrefill | undefined): string | null {
	if (!prefill) return null
	return INTAKE_FIELD_PREFILL_OPTIONS.find(option => option.value === prefill)?.label ?? prefill
}

function IntakeFieldsEditor({
	fields,
	onChange,
	templateKeys,
}: {
	fields: IntakeFieldDefinition[]
	onChange: (fields: IntakeFieldDefinition[]) => void
	templateKeys: string[]
}) {
	const [advancedOpen, setAdvancedOpen] = React.useState(false)

	function updateField(index: number, patch: Partial<IntakeFieldDefinition>) {
		onChange(
			fields.map((field, fieldIndex) =>
				fieldIndex === index ? normalizeIntakeFields([{ ...field, ...patch }])[0]! : field
			)
		)
	}

	function syncFromTemplate() {
		if (templateKeys.length === 0) {
			toast.error("Select a template with placeholders first")
			return
		}
		onChange(fieldsFromTemplateKeys(templateKeys))
		toast.success("Fields synced from template placeholders")
	}

	return (
		<div className="space-y-3">
			<div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
				<div>
					<p className="text-sm font-medium">Intake form fields</p>
					<p className="text-muted-foreground text-xs leading-relaxed">
						Map each template placeholder to a buyer question. Use auto-fill for name, email, and
						employee — filled when the buyer scans and signs in.
					</p>
				</div>
				<Button type="button" variant="outline" size="sm" onClick={syncFromTemplate}>
					Sync from template
				</Button>
			</div>

			{fields.length === 0 ? (
				<p className="text-muted-foreground rounded-lg border border-dashed px-4 py-6 text-center text-sm">
					No fields yet. Upload a template or click Sync from template.
				</p>
			) : (
				<div className="divide-border overflow-hidden rounded-lg border">
					{fields.map((field, index) => {
						const prefillLabel = prefillBadgeLabel(field.prefillFrom)
						return (
							<div
								key={`${field.key}-${index}`}
								className="grid gap-3 border-b p-4 last:border-b-0 sm:grid-cols-[minmax(0,1.1fr)_minmax(0,1.2fr)_minmax(0,1fr)_auto]"
							>
								<div className="space-y-1">
									<p className="text-muted-foreground text-[0.6875rem] font-medium tracking-wide uppercase">
										Placeholder
									</p>
									<p className="font-mono text-sm">{field.key}</p>
									{prefillLabel ? (
										<Badge variant="secondary" className="mt-1 max-w-full whitespace-normal">
											{prefillLabel}
										</Badge>
									) : null}
								</div>
								<div className="space-y-2">
									<Label htmlFor={`intake-field-label-${index}`}>Buyer sees</Label>
									<Input
										id={`intake-field-label-${index}`}
										value={field.label}
										onChange={e => updateField(index, { label: e.target.value })}
									/>
								</div>
								<div className="space-y-2">
									<Label htmlFor={`intake-field-prefill-${index}`}>Auto-fill</Label>
									<Select
										value={field.prefillFrom ?? "none"}
										onValueChange={value => {
											if (typeof value !== "string") return
											if (value === "none") {
												updateField(index, { prefillFrom: undefined, required: true })
												return
											}
											updateField(index, {
												prefillFrom: value as IntakeFieldPrefill,
												required: true,
											})
										}}
									>
										<SelectTrigger id={`intake-field-prefill-${index}`} className="w-full">
											<SelectValue>
												{field.prefillFrom
													? (INTAKE_FIELD_PREFILL_OPTIONS.find(o => o.value === field.prefillFrom)
															?.label ?? field.prefillFrom)
													: "Ask buyer on form"}
											</SelectValue>
										</SelectTrigger>
										<SelectContent>
											<SelectItem value="none">Ask buyer on form</SelectItem>
											{INTAKE_FIELD_PREFILL_OPTIONS.map(option => (
												<SelectItem key={option.value} value={option.value}>
													{option.label}
												</SelectItem>
											))}
										</SelectContent>
									</Select>
								</div>
								<div className="space-y-2">
									<Label htmlFor={`intake-field-type-${index}`}>Type</Label>
									<Select
										value={field.type}
										disabled={Boolean(field.prefillFrom)}
										onValueChange={value => {
											if (typeof value === "string") {
												updateField(index, { type: value as IntakeFieldDefinition["type"] })
											}
										}}
									>
										<SelectTrigger id={`intake-field-type-${index}`} className="w-full">
											<SelectValue />
										</SelectTrigger>
										<SelectContent>
											{FIELD_TYPE_OPTIONS.map(option => (
												<SelectItem key={option.value} value={option.value}>
													{option.label}
												</SelectItem>
											))}
										</SelectContent>
									</Select>
								</div>
							</div>
						)
					})}
				</div>
			)}

			<Collapsible open={advancedOpen} onOpenChange={setAdvancedOpen}>
				<CollapsibleTrigger
					type="button"
					className={cn(
						buttonVariants({ variant: "ghost", size: "sm" }),
						"text-muted-foreground px-0"
					)}
				>
					{advancedOpen ? "Hide" : "Show"} advanced JSON
				</CollapsibleTrigger>
				<CollapsibleContent className="pt-2">
					<Textarea
						value={JSON.stringify(fields, null, 2)}
						onChange={e => {
							try {
								const parsed = JSON.parse(e.target.value) as unknown
								if (!Array.isArray(parsed)) {
									toast.error("Fields JSON must be an array")
									return
								}
								onChange(normalizeIntakeFields(parsed as IntakeFieldDefinition[]))
							} catch {
								toast.error("Invalid fields JSON")
							}
						}}
						className="min-h-48 font-mono text-xs"
						spellCheck={false}
					/>
				</CollapsibleContent>
			</Collapsible>
		</div>
	)
}

function FirmIntakeTemplateUpload({
	defaultEnpUserId,
	onTemplateRegistered,
}: {
	defaultEnpUserId: string
	onTemplateRegistered: (template: { id: string; fieldKeys: string[]; title: string }) => void
}) {
	const registerM = useRegisterEnterpriseIntakeTemplateMutation()
	const [uploadTitle, setUploadTitle] = React.useState("")
	const [sourceFile, setSourceFile] = React.useState<File | null>(null)
	const [preparedFile, setPreparedFile] = React.useState<File | null>(null)
	const [prepOpen, setPrepOpen] = React.useState(false)
	const fileInputRef = React.useRef<HTMLInputElement | null>(null)
	const isUploading = registerM.isPending

	function resetFilePicker() {
		setSourceFile(null)
		setPreparedFile(null)
		if (fileInputRef.current) fileInputRef.current.value = ""
	}

	async function handleUpload() {
		const title = uploadTitle.trim()
		if (!title) {
			toast.error("Enter a template name")
			return
		}
		if (!preparedFile) {
			toast.error("Choose a DOCX file and prepare placeholders first")
			return
		}

		try {
			const { fileObjectId } = await uploadIntakeTemplateFile(preparedFile)
			const template = await registerM.mutateAsync({
				enpUserId: defaultEnpUserId,
				title,
				description: null,
				fileObjectId,
				fileName: preparedFile.name,
				contentType:
					preparedFile.type ||
					"application/vnd.openxmlformats-officedocument.wordprocessingml.document",
				sizeBytes: preparedFile.size,
			})
			onTemplateRegistered(template)
			toast.success(`Template "${template.title}" is ready for intake`)
			setUploadTitle("")
			resetFilePicker()
		} catch (err) {
			toast.error(getOrpcMutationErrorMessage(err, "Could not upload intake template"))
		}
	}

	return (
		<div className="space-y-3 rounded-lg border border-dashed p-4">
			<div className="flex items-start gap-3">
				<div className="bg-primary/10 text-primary flex size-10 shrink-0 items-center justify-center rounded-md">
					<HugeiconsIcon icon={Upload04Icon} className="size-5" />
				</div>
				<div className="min-w-0 space-y-1">
					<p className="text-sm font-semibold">Upload your firm template</p>
					<p className="text-muted-foreground text-xs leading-relaxed">
						DOCX only — Word templates with {"{{placeholders}}"} auto-fill when buyers submit. PDF
						uploads are not supported for intake auto-fill.
					</p>
				</div>
			</div>
			<div className="grid gap-3 sm:grid-cols-2">
				<div className="space-y-2">
					<Label htmlFor="intake-upload-template-name">Template name</Label>
					<Input
						id="intake-upload-template-name"
						value={uploadTitle}
						onChange={e => setUploadTitle(e.target.value)}
						placeholder="e.g. Honda Security Agreement"
						disabled={isUploading}
					/>
				</div>
				<div className="space-y-2">
					<Label htmlFor="intake-upload-template-file">DOCX file</Label>
					<Input
						ref={fileInputRef}
						id="intake-upload-template-file"
						type="file"
						accept={INTAKE_DOCX_ACCEPT}
						disabled={isUploading}
						onChange={e => {
							const file = e.target.files?.[0] ?? null
							setPreparedFile(null)
							setSourceFile(file)
							if (file) setPrepOpen(true)
						}}
					/>
					<p className="text-muted-foreground text-xs">
						{preparedFile?.name ?? "No file selected"}
					</p>
				</div>
			</div>
			<Button
				type="button"
				variant="secondary"
				disabled={isUploading || !defaultEnpUserId || !preparedFile || !uploadTitle.trim()}
				onClick={() => void handleUpload()}
			>
				{isUploading ? "Uploading…" : "Upload & use template"}
			</Button>
			<DocxPlaceholderPrepDialog
				open={prepOpen}
				file={sourceFile}
				onPrepared={file => {
					setPreparedFile(file)
					setPrepOpen(false)
				}}
				onCancel={() => {
					setPrepOpen(false)
					resetFilePicker()
				}}
			/>
		</div>
	)
}

function WorkflowConfigTab() {
	const workflowQ = useEnterpriseIntakeWorkflowQuery()
	const enpsQ = useEnterpriseIntakeEnpsQuery()
	const saveM = useUpsertEnterpriseIntakeWorkflowMutation()

	const [documentTitle, setDocumentTitle] = React.useState("Deed of Absolute Sale")
	const [defaultEnpUserId, setDefaultEnpUserId] = React.useState("")
	const [legalTemplateFormId, setLegalTemplateFormId] = React.useState("")
	const [notarizationType, setNotarizationType] = React.useState<NotarizationType>("acknowledgment")
	const [signerAdmissionMode, setSignerAdmissionMode] = React.useState<
		"shared_room" | "queued_1to1"
	>("shared_room")
	const [fields, setFields] = React.useState<IntakeFieldDefinition[]>(
		DEFAULT_MOTORCYCLE_INTAKE_FIELDS
	)
	const [initialized, setInitialized] = React.useState(false)

	const templatesQ = useEnterpriseIntakeEnpTemplatesQuery(defaultEnpUserId || null)

	React.useEffect(() => {
		if (initialized || workflowQ.isPending) return
		const workflow = workflowQ.data
		if (workflow) {
			setDocumentTitle(workflow.documentTitle)
			setDefaultEnpUserId(workflow.defaultEnpUserId ?? "")
			setLegalTemplateFormId(workflow.legalTemplateFormId ?? "")
			setNotarizationType(workflow.notarizationType ?? "acknowledgment")
			setSignerAdmissionMode(workflow.signerAdmissionMode ?? "shared_room")
			setFields(normalizeIntakeFields(workflow.fields))
		}
		setInitialized(true)
	}, [initialized, workflowQ.data, workflowQ.isPending])

	React.useEffect(() => {
		if (!defaultEnpUserId || templatesQ.isPending) return
		const templates = templatesQ.data?.items ?? []
		if (templates.length === 0) {
			setLegalTemplateFormId("")
			return
		}
		if (!templates.some(template => template.id === legalTemplateFormId)) {
			setLegalTemplateFormId(templates[0]?.id ?? "")
		}
	}, [defaultEnpUserId, legalTemplateFormId, templatesQ.data?.items, templatesQ.isPending])

	const enps = enpsQ.data?.items ?? []
	const templates = templatesQ.data?.items ?? []
	const selectedTemplate = templates.find(template => template.id === legalTemplateFormId)

	function handleSave(e: React.FormEvent) {
		e.preventDefault()
		const normalizedFields = normalizeIntakeFields(fields)
		if (normalizedFields.length === 0) {
			toast.error("Add at least one intake field")
			return
		}
		if (!documentTitle.trim()) {
			toast.error("Document title is required")
			return
		}
		if (!defaultEnpUserId) {
			toast.error("Default ENP is required")
			return
		}
		if (!legalTemplateFormId) {
			toast.error("Select a legal template for the designated ENP")
			return
		}
		saveM.mutate(
			{
				documentTitle: documentTitle.trim(),
				fields: normalizedFields,
				defaultEnpUserId,
				legalTemplateFormId,
				notarizationType,
				signerAdmissionMode,
			},
			{
				onSuccess: () => toast.success("Workflow saved"),
				onError: err => toast.error(getOrpcMutationErrorMessage(err, "Could not save workflow")),
			}
		)
	}

	if (workflowQ.isPending) {
		return <p className="text-muted-foreground text-sm">Loading workflow…</p>
	}

	return (
		<div className="space-y-6">
			<Alert>
				<AlertTitle>How buyer name works</AlertTitle>
				<AlertDescription>
					You do not type the client name when generating a QR. Set a field like{" "}
					<span className="font-mono text-xs">{`{{buyer_name}}`}</span> to{" "}
					<strong>Buyer name (from account after QR scan)</strong>. When someone scans the QR and
					signs in, their profile name fills the document automatically.
				</AlertDescription>
			</Alert>

			<Card>
				<CardHeader>
					<CardTitle>1. Notary & template</CardTitle>
					<CardDescription>
						Choose the ENP and DOCX template that will be auto-filled when buyers submit.
					</CardDescription>
				</CardHeader>
				<CardContent className="space-y-4">
					<div className="space-y-2">
						<Label htmlFor="intake-default-enp">Default ENP</Label>
						<Select
							value={defaultEnpUserId}
							onValueChange={value => {
								if (typeof value === "string") {
									setDefaultEnpUserId(value)
									setLegalTemplateFormId("")
								}
							}}
						>
							<SelectTrigger id="intake-default-enp" className="w-full">
								<SelectValue>
									{enps.find(enp => enp.userId === defaultEnpUserId)?.name ?? "Select ENP"}
								</SelectValue>
							</SelectTrigger>
							<SelectContent>
								{enps.map(enp => (
									<SelectItem key={enp.userId} value={enp.userId}>
										{enp.name}
									</SelectItem>
								))}
							</SelectContent>
						</Select>
					</div>
					{defaultEnpUserId ? (
						<FirmIntakeTemplateUpload
							defaultEnpUserId={defaultEnpUserId}
							onTemplateRegistered={template => {
								setLegalTemplateFormId(template.id)
								if (template.fieldKeys.length > 0) {
									setFields(fieldsFromTemplateKeys(template.fieldKeys))
								}
								if (!documentTitle.trim() || documentTitle === "Deed of Absolute Sale") {
									setDocumentTitle(template.title)
								}
								void templatesQ.refetch()
							}}
						/>
					) : (
						<p className="text-muted-foreground text-xs">
							Select a default ENP before uploading a firm template.
						</p>
					)}
					<div className="space-y-2">
						<Label htmlFor="intake-legal-template">Legal template (DOCX)</Label>
						<Select
							value={legalTemplateFormId || null}
							disabled={!defaultEnpUserId || templatesQ.isPending || templates.length === 0}
							onValueChange={value => {
								if (typeof value === "string") setLegalTemplateFormId(value)
							}}
						>
							<SelectTrigger id="intake-legal-template" className="w-full">
								<SelectValue>
									{templatesQ.isPending
										? "Loading templates…"
										: templates.length === 0
											? "No templates available"
											: (selectedTemplate?.title ?? "Select template")}
								</SelectValue>
							</SelectTrigger>
							<SelectContent>
								{templates.map(template => (
									<SelectItem key={template.id} value={template.id}>
										{template.title}
									</SelectItem>
								))}
							</SelectContent>
						</Select>
						{templatesQ.isError ? (
							<p className="text-destructive text-xs">
								{templatesQ.error instanceof Error
									? templatesQ.error.message
									: "Could not load templates"}
							</p>
						) : defaultEnpUserId && !templatesQ.isPending && templates.length === 0 ? (
							<Alert>
								<AlertTitle>No validated templates yet</AlertTitle>
								<AlertDescription className="space-y-2 text-xs leading-relaxed">
									<p>
										The dropdown stays empty until a DOCX template is validated with{" "}
										<span className="font-mono">{`{{placeholders}}`}</span>.
									</p>
									<p>
										<strong>Fastest path:</strong> use <strong>Upload your firm template</strong>{" "}
										above — it validates and selects the template for you.
									</p>
									<p>
										If you already uploaded in Legal Templates, the file may still be pending
										validation (no placeholders detected). Re-upload here with placeholders, or add{" "}
										{"{{field_key}}"} tags in Word first.
									</p>
								</AlertDescription>
							</Alert>
						) : selectedTemplate && selectedTemplate.fieldKeys.length > 0 ? (
							<p className="text-muted-foreground text-xs">
								Detected placeholders:{" "}
								<span className="font-mono">{selectedTemplate.fieldKeys.join(", ")}</span>
							</p>
						) : null}
					</div>
				</CardContent>
			</Card>

			<form className="space-y-6" onSubmit={e => void handleSave(e)}>
				<Card>
					<CardHeader>
						<CardTitle>2. Document settings</CardTitle>
						<CardDescription>
							Title shown to buyers and notarial act for the generated review.
						</CardDescription>
					</CardHeader>
					<CardContent className="grid gap-4 sm:grid-cols-2">
						<div className="space-y-2 sm:col-span-2">
							<Label htmlFor="intake-document-title">Document title</Label>
							<Input
								id="intake-document-title"
								value={documentTitle}
								onChange={e => setDocumentTitle(e.target.value)}
								placeholder="Security Agreement"
							/>
						</div>
						<div className="space-y-2">
							<Label htmlFor="intake-notarization-type">Notarial act</Label>
							<Select
								value={notarizationType}
								onValueChange={value => {
									if (typeof value === "string") setNotarizationType(value as NotarizationType)
								}}
							>
								<SelectTrigger id="intake-notarization-type" className="w-full">
									<SelectValue />
								</SelectTrigger>
								<SelectContent>
									{NOTARIZATION_TYPE_OPTIONS.map(option => (
										<SelectItem key={option.value} value={option.value}>
											{option.label}
										</SelectItem>
									))}
								</SelectContent>
							</Select>
						</div>
						<div className="space-y-2 sm:col-span-2">
							<Label htmlFor="intake-signer-admission">Signer admission (REN)</Label>
							<Select
								value={signerAdmissionMode}
								onValueChange={value => {
									if (value === "shared_room" || value === "queued_1to1") {
										setSignerAdmissionMode(value)
									}
								}}
							>
								<SelectTrigger id="intake-signer-admission" className="w-full">
									<SelectValue />
								</SelectTrigger>
								<SelectContent>
									<SelectItem value="shared_room">Shared room (all signers together)</SelectItem>
									<SelectItem value="queued_1to1">
										Queued one-at-a-time (one ENP, many signers)
									</SelectItem>
								</SelectContent>
							</Select>
							<p className="text-muted-foreground text-xs">
								Queued mode keeps waiting signers out of LiveKit until the ENP calls them. Use when
								one ENP notarizes many signers across dynamic documents.
							</p>
						</div>
					</CardContent>
				</Card>

				<Card>
					<CardHeader>
						<CardTitle>3. Buyer form fields</CardTitle>
						<CardDescription>
							Match your DOCX placeholders. Auto-fill fields are skipped on the buyer form and
							filled from their account at submit.
						</CardDescription>
					</CardHeader>
					<CardContent>
						<IntakeFieldsEditor
							fields={fields}
							onChange={setFields}
							templateKeys={selectedTemplate?.fieldKeys ?? []}
						/>
					</CardContent>
				</Card>

				<div className="flex justify-end">
					<Button type="submit" disabled={saveM.isPending} size="lg">
						{saveM.isPending ? "Saving…" : "Save workflow"}
					</Button>
				</div>
			</form>
		</div>
	)
}

function EmployeeQrTab() {
	const workflowQ = useEnterpriseIntakeWorkflowQuery()
	const tokensQ = useEnterpriseIntakeTokensQuery(true)
	const createM = useCreateEnterpriseIntakeTokenMutation()
	const revokeM = useRevokeEnterpriseIntakeTokenMutation()

	const [employeeLabel, setEmployeeLabel] = React.useState("")
	const [qrToken, setQrToken] = React.useState<EnterpriseIntakeToken | null>(null)

	const workflowReady = Boolean(workflowQ.data?.id)
	const tokens = tokensQ.data?.items ?? []

	async function copyInviteLink(url: string) {
		try {
			await navigator.clipboard.writeText(url)
			toast.success("Invite link copied")
		} catch {
			toast.error("Failed to copy link")
		}
	}

	function handleGenerate(e: React.FormEvent) {
		e.preventDefault()
		if (!employeeLabel.trim()) {
			toast.error("Employee label is required")
			return
		}
		createM.mutate(
			{ employeeLabel: employeeLabel.trim() },
			{
				onSuccess: token => {
					toast.success("Employee QR generated")
					setEmployeeLabel("")
					setQrToken(token)
				},
				onError: err => toast.error(getOrpcMutationErrorMessage(err, "Could not generate QR")),
			}
		)
	}

	if (workflowQ.isPending) {
		return <p className="text-muted-foreground text-sm">Loading…</p>
	}

	if (!workflowReady) {
		return (
			<Card>
				<CardHeader>
					<CardTitle>Employee QR codes</CardTitle>
					<CardDescription>
						Configure the workflow first, then generate QR codes for staff.
					</CardDescription>
				</CardHeader>
				<CardContent>
					<p className="text-muted-foreground text-sm">
						Save a workflow in the Workflow tab to continue.
					</p>
				</CardContent>
			</Card>
		)
	}

	return (
		<div className="space-y-6">
			<Card>
				<CardHeader>
					<CardTitle>Generate employee QR</CardTitle>
					<CardDescription>
						Each QR links buyers to your intake form and attributes submissions to the employee
						label.
					</CardDescription>
				</CardHeader>
				<CardContent>
					<form
						className="flex flex-col gap-3 sm:flex-row sm:items-end"
						onSubmit={e => void handleGenerate(e)}
					>
						<div className="min-w-0 flex-1 space-y-2">
							<Label htmlFor="employee-label">Employee label</Label>
							<Input
								id="employee-label"
								value={employeeLabel}
								onChange={e => setEmployeeLabel(e.target.value)}
								placeholder="Juan — Showroom A"
							/>
						</div>
						<Button type="submit" disabled={createM.isPending}>
							{createM.isPending ? "Generating…" : "Generate QR"}
						</Button>
					</form>
				</CardContent>
			</Card>

			<Card>
				<CardHeader>
					<CardTitle>Employee tokens</CardTitle>
					<CardDescription>Active and revoked QR codes for your organization.</CardDescription>
				</CardHeader>
				<CardContent>
					{tokensQ.isPending ? (
						<p className="text-muted-foreground text-sm">Loading tokens…</p>
					) : tokens.length === 0 ? (
						<p className="text-muted-foreground text-sm">No employee QR codes yet.</p>
					) : (
						<Table>
							<TableHeader>
								<TableRow>
									<TableHead>Label</TableHead>
									<TableHead>Status</TableHead>
									<TableHead className="text-right">Uses</TableHead>
									<TableHead>Last used</TableHead>
									<TableHead className="text-right">Actions</TableHead>
								</TableRow>
							</TableHeader>
							<TableBody>
								{tokens.map(row => {
									const revoked = Boolean(row.revokedAt)
									return (
										<TableRow key={row.id}>
											<TableCell>{row.employeeLabel}</TableCell>
											<TableCell>
												<Badge variant={revoked ? "outline" : "default"}>
													{revoked ? "Revoked" : "Active"}
												</Badge>
											</TableCell>
											<TableCell className="text-right tabular-nums">{row.useCount}</TableCell>
											<TableCell>{formatDate(row.lastUsedAt)}</TableCell>
											<TableCell className="space-x-2 text-right">
												<Button
													size="sm"
													variant="outline"
													disabled={!row.inviteUrl}
													onClick={() => setQrToken(row)}
												>
													Show QR
												</Button>
												<Button
													size="sm"
													variant="outline"
													disabled={!row.inviteUrl}
													onClick={() => void copyInviteLink(row.inviteUrl)}
												>
													Copy link
												</Button>
												<Button
													size="sm"
													variant="outline"
													disabled={revoked || revokeM.isPending}
													onClick={() =>
														revokeM.mutate(
															{ id: row.id },
															{
																onSuccess: () => toast.success("Token revoked"),
																onError: err => toast.error(getOrpcMutationErrorMessage(err)),
															}
														)
													}
												>
													Revoke
												</Button>
											</TableCell>
										</TableRow>
									)
								})}
							</TableBody>
						</Table>
					)}
				</CardContent>
			</Card>

			<Dialog open={Boolean(qrToken)} onOpenChange={open => !open && setQrToken(null)}>
				<DialogContent className="sm:max-w-md">
					<DialogHeader>
						<DialogTitle>{qrToken?.employeeLabel ?? "Employee QR"}</DialogTitle>
						<DialogDescription>Buyers scan this code to start the intake form.</DialogDescription>
					</DialogHeader>
					{qrToken?.inviteUrl ? (
						<div className="flex flex-col items-center gap-4">
							<MeetingPaymentQrCanvas
								payload={qrToken.inviteUrl}
								label={`Intake QR for ${qrToken.employeeLabel}`}
								width={220}
							/>
							<div className="w-full space-y-2">
								<Label htmlFor="intake-token-url">Invite link</Label>
								<div className="flex gap-2">
									<Input
										id="intake-token-url"
										readOnly
										value={qrToken.inviteUrl}
										className="font-mono text-xs"
									/>
									<Button
										type="button"
										variant="outline"
										size="sm"
										onClick={() => void copyInviteLink(qrToken.inviteUrl)}
									>
										Copy
									</Button>
								</div>
							</div>
						</div>
					) : null}
					<DialogFooter>
						<Button type="button" variant="outline" onClick={() => setQrToken(null)}>
							Close
						</Button>
					</DialogFooter>
				</DialogContent>
			</Dialog>
		</div>
	)
}

function SubmissionsTab() {
	const submissionsQ = useEnterpriseIntakeSubmissionsQuery()
	const submissions = submissionsQ.data?.items ?? []

	if (submissionsQ.isPending) {
		return <p className="text-muted-foreground text-sm">Loading submissions…</p>
	}

	if (submissionsQ.isError) {
		return (
			<p className="text-destructive text-sm">
				{submissionsQ.error instanceof Error
					? submissionsQ.error.message
					: "Could not load submissions"}
			</p>
		)
	}

	return (
		<Card>
			<CardHeader>
				<CardTitle>Submissions</CardTitle>
				<CardDescription>Buyer intake submissions from employee QR codes.</CardDescription>
			</CardHeader>
			<CardContent>
				{submissions.length === 0 ? (
					<p className="text-muted-foreground text-sm">No submissions yet.</p>
				) : (
					<Table>
						<TableHeader>
							<TableRow>
								<TableHead>Date</TableHead>
								<TableHead>Employee</TableHead>
								<TableHead>Buyer</TableHead>
								<TableHead>ENP</TableHead>
								<TableHead>Status</TableHead>
							</TableRow>
						</TableHeader>
						<TableBody>
							{submissions.map(row => (
								<TableRow key={row.id}>
									<TableCell>{formatDate(row.createdAt)}</TableCell>
									<TableCell>{row.employeeLabel}</TableCell>
									<TableCell>
										<div>{row.clientName}</div>
										<div className="text-muted-foreground text-xs">{row.clientEmail}</div>
									</TableCell>
									<TableCell>{row.assignedEnpName ?? "—"}</TableCell>
									<TableCell>
										<Badge variant={statusBadgeVariant(row.status)}>{row.status}</Badge>
									</TableCell>
								</TableRow>
							))}
						</TableBody>
					</Table>
				)}
			</CardContent>
		</Card>
	)
}

export function AdminIntakeContent() {
	return (
		<Tabs defaultValue="workflow" className="space-y-6">
			<TabsList>
				<TabsTrigger value="workflow">Workflow</TabsTrigger>
				<TabsTrigger value="qr">Employee QR</TabsTrigger>
				<TabsTrigger value="submissions">Submissions</TabsTrigger>
			</TabsList>
			<TabsContent value="workflow">
				<WorkflowConfigTab />
			</TabsContent>
			<TabsContent value="qr">
				<EmployeeQrTab />
			</TabsContent>
			<TabsContent value="submissions">
				<SubmissionsTab />
			</TabsContent>
		</Tabs>
	)
}
