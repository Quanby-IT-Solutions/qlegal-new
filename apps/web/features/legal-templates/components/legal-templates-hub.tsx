"use client"

import * as React from "react"
import { CloudUploadIcon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { allowedDefaultTemplateIds, PERSONAL_TEMPLATE_LIMIT } from "@repo/contracts"

import { Button } from "@/core/components/ui/button"
import { cn } from "@/core/lib/utils"
import { useAuthProfileMeQuery } from "@/features/dashboard/api/dashboard.hooks"
import {
	useLegalTemplateFormsQuery,
	type LegalTemplateSavedDocument,
} from "@/features/legal-templates/api/legal-templates.hooks"
import { usePersonalTemplatesQuery } from "@/features/legal-templates/api/personal-templates.hooks"
import { AffidavitOfDesistanceEditor } from "@/features/legal-templates/components/affidavit-of-desistance-editor"
import { AffidavitOfDiscrepancyEditor } from "@/features/legal-templates/components/affidavit-of-discrepancy-editor"
import { AffidavitOfLossEditor } from "@/features/legal-templates/components/affidavit-of-loss-editor"
import { AffidavitOfUndertakingEditor } from "@/features/legal-templates/components/affidavit-of-undertaking-editor"
import { AffidavitOfUndertakingPsaBirthMarriageCertificateEditor } from "@/features/legal-templates/components/affidavit-of-undertaking-psa-birth-marriage-certificate-editor"
import { AffidavitOfUndertakingWithMinorEditor } from "@/features/legal-templates/components/affidavit-of-undertaking-with-minor-editor"
import { ContractOfLeaseEditor } from "@/features/legal-templates/components/contract-of-lease-editor"
import { ContractOfServicesEditor } from "@/features/legal-templates/components/contract-of-services-editor"
import { CopyCertificationEditor } from "@/features/legal-templates/components/copy-certification-editor"
import { CustomDocxTemplateEditor } from "@/features/legal-templates/components/custom-docx-template-editor"
import { CustomTemplateCard } from "@/features/legal-templates/components/custom-template-card"
import {
	DeedOfAbsoluteSaleEditor,
	DeedOfAbsoluteSaleLandEditor,
} from "@/features/legal-templates/components/deed-of-absolute-sale-editor"
import { DeedOfAbsoluteSaleMotorVehicleEditor } from "@/features/legal-templates/components/deed-of-absolute-sale-motor-vehicle-editor"
import { DeedOfDonationEditor } from "@/features/legal-templates/components/deed-of-donation-editor"
import { GsisBoardOfTrusteesPetitionEditor } from "@/features/legal-templates/components/gsis-board-of-trustees-petition-editor"
import { JudicialAffidavitEditor } from "@/features/legal-templates/components/judicial-affidavit-editor"
import { OmnibusSwornStatementEditor } from "@/features/legal-templates/components/omnibus-sworn-statement-editor"
import { PersonalTemplateEditor } from "@/features/legal-templates/components/personal-template-editor"
import { PersonalTemplatesSection } from "@/features/legal-templates/components/personal-templates-section"
import { PetitionForVoluntaryConfinementTreatmentEditor } from "@/features/legal-templates/components/petition-for-voluntary-confinement-treatment-editor"
import { RealEstateMortgageEditor } from "@/features/legal-templates/components/real-estate-mortgage-editor"
import { SavedDocumentProvider } from "@/features/legal-templates/components/saved-document"
import { SavedDocumentsSection } from "@/features/legal-templates/components/saved-documents-section"
import { SpecialPowerOfAttorneyEditor } from "@/features/legal-templates/components/special-power-of-attorney-editor"
import { SwornAffidavitNameDiscrepancyEditor } from "@/features/legal-templates/components/sworn-affidavit-name-discrepancy-editor"
import { SwornStatementAssetsLiabilitiesNetWorthEditor } from "@/features/legal-templates/components/sworn-statement-assets-liabilities-net-worth-editor"
import { UploadPersonalTemplateDialog } from "@/features/legal-templates/components/upload-personal-template-dialog"
import { VerificationAndCertificationAgainstForumShoppingEditor } from "@/features/legal-templates/components/verification-and-certification-against-forum-shopping-editor"
import {
	LEGAL_TEMPLATES,
	type NotarialAct,
	type TemplateId,
	type TemplateInfo,
} from "@/features/legal-templates/types"

const NOTARIAL_ACT_CATEGORIES: Array<{ id: NotarialAct; label: string; description: string }> = [
	{
		id: "jurat",
		label: "Jurat",
		description: "Affiant signs and swears to the truth of the contents before the notary.",
	},
	{
		id: "acknowledgment",
		label: "Acknowledgment",
		description: "Signatory declares the instrument is their free and voluntary act and deed.",
	},
	{
		id: "oath-affirmation",
		label: "Oath and Affirmation",
		description: "Signatory avows under oath or affirmation that the statement is true.",
	},
	{
		id: "copy-certification",
		label: "Copy Certification",
		description: "Notary certifies that a copy is a true and complete reproduction.",
	},
]

/** Jurat, Acknowledgment and Oath and Affirmation are always offered, even when empty. */
const ALWAYS_SHOWN_CATEGORIES = new Set<NotarialAct>([
	"jurat",
	"acknowledgment",
	"oath-affirmation",
])

type CategoryFilter = NotarialAct | "all"

const BUILT_IN_EDITORS: Record<TemplateId, React.ComponentType<{ onBack: () => void }>> = {
	"affidavit-of-loss": AffidavitOfLossEditor,
	"affidavit-of-discrepancy": AffidavitOfDiscrepancyEditor,
	"sworn-affidavit-name-discrepancy": SwornAffidavitNameDiscrepancyEditor,
	"judicial-affidavit": JudicialAffidavitEditor,
	"affidavit-of-undertaking": AffidavitOfUndertakingEditor,
	"affidavit-of-undertaking-with-minor": AffidavitOfUndertakingWithMinorEditor,
	"affidavit-of-undertaking-psa-birth-marriage-certificate":
		AffidavitOfUndertakingPsaBirthMarriageCertificateEditor,
	"verification-and-certification-against-forum-shopping":
		VerificationAndCertificationAgainstForumShoppingEditor,
	"petition-for-voluntary-confinement-treatment": PetitionForVoluntaryConfinementTreatmentEditor,
	"gsis-board-of-trustees-petition": GsisBoardOfTrusteesPetitionEditor,
	"omnibus-sworn-statement": OmnibusSwornStatementEditor,
	"copy-certification": CopyCertificationEditor,
	"sworn-statement-assets-liabilities-net-worth": SwornStatementAssetsLiabilitiesNetWorthEditor,
	"affidavit-of-desistance": AffidavitOfDesistanceEditor,
	"deed-of-absolute-sale": DeedOfAbsoluteSaleEditor,
	"deed-of-absolute-sale-land": DeedOfAbsoluteSaleLandEditor,
	"deed-of-absolute-sale-motor-vehicle": DeedOfAbsoluteSaleMotorVehicleEditor,
	"special-power-of-attorney": SpecialPowerOfAttorneyEditor,
	"deed-of-donation": DeedOfDonationEditor,
	"contract-of-lease": ContractOfLeaseEditor,
	"real-estate-mortgage": RealEstateMortgageEditor,
	"contract-of-services": ContractOfServicesEditor,
}

type LegalTemplateForm = {
	id: string
	templateId?: TemplateId
	source: "default" | "enp_upload" | "custom"
	title: string
	description?: string | null
	fileName: string
	contentType: string
	sizeBytes: number
	upload?: {
		id: string
		validationStatus?: "pending" | "valid" | "invalid"
	}
	updatedAt: string
}

const DOCX_CONTENT_TYPE = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"

function isFillableUpload(form: LegalTemplateForm) {
	if (!form.upload?.id) return false
	if (form.upload.validationStatus === "invalid") return false
	return form.contentType === DOCX_CONTENT_TYPE || form.fileName.toLowerCase().endsWith(".docx")
}

// ── SVG icon for document templates ──────────────────────────────────────────
function TemplateIcon({ className }: { className?: string }) {
	return (
		<svg
			className={cn("size-8", className)}
			fill="none"
			viewBox="0 0 24 24"
			stroke="currentColor"
			strokeWidth={1.5}
		>
			<path
				strokeLinecap="round"
				strokeLinejoin="round"
				d="M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m0 12.75h7.5m-7.5 3H12M10.5 2.25H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z"
			/>
		</svg>
	)
}

// ── Template card ─────────────────────────────────────────────────────────────
function TemplateCard({
	title,
	description,
	sourceLabel,
	onClick,
}: {
	title: string
	description: string
	sourceLabel: "Default" | "My template"
	onClick: () => void
}) {
	return (
		<button
			type="button"
			onClick={onClick}
			className={cn(
				"group relative flex flex-col gap-4 rounded-xl border p-6 text-left transition-all duration-200",
				"bg-card hover:bg-accent/5 hover:border-primary/40 hover:shadow-primary/5 hover:shadow-md",
				"focus-visible:ring-primary focus-visible:ring-2 focus-visible:outline-none"
			)}
		>
			<div className="flex items-start justify-between gap-3">
				<div className="bg-primary/10 text-primary group-hover:bg-primary/15 flex size-12 items-center justify-center rounded-lg transition-colors">
					<TemplateIcon className="size-6" />
				</div>
				<span
					className={cn(
						"shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium",
						sourceLabel === "My template"
							? "bg-primary/10 text-primary"
							: "bg-muted text-muted-foreground"
					)}
				>
					{sourceLabel}
				</span>
			</div>
			<div>
				<div className="mb-1.5 text-sm leading-snug font-semibold">{title}</div>
				<p className="text-muted-foreground text-xs leading-relaxed">{description}</p>
			</div>
			<div className="text-primary flex items-center gap-1 text-xs font-medium opacity-0 transition-opacity group-hover:opacity-100">
				Open template
				<svg
					className="size-3.5"
					fill="none"
					viewBox="0 0 24 24"
					stroke="currentColor"
					strokeWidth={2.5}
				>
					<path
						strokeLinecap="round"
						strokeLinejoin="round"
						d="M13.5 4.5L21 12m0 0l-7.5 7.5M21 12H3"
					/>
				</svg>
			</div>
		</button>
	)
}

// ── Hub ───────────────────────────────────────────────────────────────────────
export function LegalTemplatesHub() {
	const [activeTemplate, setActiveTemplate] = React.useState<TemplateId | null>(null)
	const [activeUploadedFormId, setActiveUploadedFormId] = React.useState<string | null>(null)
	const [activePersonalTemplateId, setActivePersonalTemplateId] = React.useState<string | null>(
		null
	)
	const [uploadOpen, setUploadOpen] = React.useState(false)
	const [openedDocument, setOpenedDocument] = React.useState<LegalTemplateSavedDocument | null>(
		null
	)
	// Remounts the editor only when a different document is opened, not when the open one is saved.
	const [editorKey, setEditorKey] = React.useState("working-draft")
	const profileQuery = useAuthProfileMeQuery()
	const formsQuery = useLegalTemplateFormsQuery()
	const isFirmAccount = Boolean(profileQuery.data?.firmBranding)
	const allowedTemplateIds = React.useMemo(
		() => new Set<TemplateId>(allowedDefaultTemplateIds(isFirmAccount)),
		[isFirmAccount]
	)
	const visibleTemplates = React.useMemo(
		() => LEGAL_TEMPLATES.filter(template => allowedTemplateIds.has(template.id)),
		[allowedTemplateIds]
	)
	const [categoryFilter, setCategoryFilter] = React.useState<CategoryFilter>("all")
	const templatesByCategory = React.useMemo(() => {
		const grouped = new Map<NotarialAct, TemplateInfo[]>()
		for (const template of visibleTemplates) {
			grouped.set(template.notarialAct, [...(grouped.get(template.notarialAct) ?? []), template])
		}
		return grouped
	}, [visibleTemplates])
	const offeredCategories = NOTARIAL_ACT_CATEGORIES.filter(
		category => ALWAYS_SHOWN_CATEGORIES.has(category.id) || templatesByCategory.has(category.id)
	)
	const shownCategories =
		categoryFilter === "all"
			? offeredCategories.filter(category => templatesByCategory.has(category.id))
			: offeredCategories.filter(category => category.id === categoryFilter)
	const isEnp = profileQuery.data?.role === "enp"
	const personalTemplatesQuery = usePersonalTemplatesQuery({ enabled: isEnp })
	const personalTemplatesFull =
		(personalTemplatesQuery.data?.length ?? 0) >= PERSONAL_TEMPLATE_LIMIT
	const legalTemplateForms = (formsQuery.data ?? []) as LegalTemplateForm[]
	const enpUploadsByTemplateId = React.useMemo(
		() =>
			new Map(
				legalTemplateForms
					.filter(form => form.source === "enp_upload" && form.templateId)
					.map(form => [form.templateId!, form])
			),
		[legalTemplateForms]
	)
	const uploadedTemplates = React.useMemo(
		() =>
			legalTemplateForms.filter(
				form => (form.source === "custom" || form.source === "enp_upload") && form.upload?.id
			),
		[legalTemplateForms]
	)
	const activeUploadedForm = activeUploadedFormId
		? legalTemplateForms.find(form => form.id === activeUploadedFormId)
		: undefined

	const handleBack = () => {
		setActiveTemplate(null)
		setActiveUploadedFormId(null)
		setActivePersonalTemplateId(null)
		setOpenedDocument(null)
		setEditorKey("working-draft")
	}
	const openSavedDocument = (document: LegalTemplateSavedDocument) => {
		setOpenedDocument(document)
		setEditorKey(document.id)
		setActiveTemplate(document.templateId)
	}
	const getBuiltInSourceLabel = (templateId: TemplateId) =>
		enpUploadsByTemplateId.has(templateId) ? "My template" : "Default"
	const openBuiltInTemplate = (templateId: TemplateId) => {
		const uploaded = enpUploadsByTemplateId.get(templateId)
		if (isEnp && uploaded && isFillableUpload(uploaded)) {
			setActiveUploadedFormId(uploaded.id)
			return
		}
		setActiveTemplate(templateId)
	}

	if (activePersonalTemplateId) {
		return (
			<PersonalTemplateEditor
				key={activePersonalTemplateId}
				id={activePersonalTemplateId}
				onBack={handleBack}
			/>
		)
	}

	if (activeUploadedForm) {
		return (
			<CustomDocxTemplateEditor
				formId={activeUploadedForm.id}
				formName={activeUploadedForm.title}
				builtInTemplateId={
					activeUploadedForm.source === "enp_upload" ? activeUploadedForm.templateId : undefined
				}
				uploadId={activeUploadedForm.upload?.id}
				validationStatus={activeUploadedForm.upload?.validationStatus}
				onBack={handleBack}
			/>
		)
	}

	if (activeTemplate) {
		const Editor = BUILT_IN_EDITORS[activeTemplate]
		return (
			<SavedDocumentProvider
				templateId={activeTemplate}
				canSave={isEnp}
				templateTitle={
					LEGAL_TEMPLATES.find(template => template.id === activeTemplate)?.title ?? "Document"
				}
				document={openedDocument}
				onDocumentChange={setOpenedDocument}
			>
				<Editor key={editorKey} onBack={handleBack} />
			</SavedDocumentProvider>
		)
	}

	return (
		<div className="space-y-6">
			{/* Page header */}
			<div className="flex flex-wrap items-start justify-between gap-3">
				<div>
					<h1 className="text-xl font-semibold tracking-tight">Legal Document Templates</h1>
					<p className="text-muted-foreground mt-1 text-sm">
						Select a template to fill in, preview, and export as PDF.
					</p>
				</div>
				{isEnp ? (
					<Button
						onClick={() => setUploadOpen(true)}
						disabled={personalTemplatesFull}
						title={
							personalTemplatesFull
								? `You can keep up to ${PERSONAL_TEMPLATE_LIMIT} personal templates. Delete one to upload another.`
								: undefined
						}
					>
						<HugeiconsIcon icon={CloudUploadIcon} className="size-4" />
						Upload template
					</Button>
				) : null}
			</div>

			{isEnp ? <SavedDocumentsSection onOpen={openSavedDocument} /> : null}

			{isEnp ? (
				<PersonalTemplatesSection
					onOpen={setActivePersonalTemplateId}
					onUpload={() => setUploadOpen(true)}
				/>
			) : null}

			{isEnp ? (
				<UploadPersonalTemplateDialog
					open={uploadOpen}
					onOpenChange={setUploadOpen}
					onCreated={template => setActivePersonalTemplateId(template.id)}
				/>
			) : null}

			<div className="flex flex-wrap gap-2" role="group" aria-label="Filter by notarial act">
				{[{ id: "all" as const, label: "All" }, ...offeredCategories].map(category => {
					const count =
						category.id === "all"
							? visibleTemplates.length
							: (templatesByCategory.get(category.id)?.length ?? 0)
					const isActive = categoryFilter === category.id
					return (
						<button
							key={category.id}
							type="button"
							aria-pressed={isActive}
							onClick={() => setCategoryFilter(category.id)}
							className={cn(
								"flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors",
								"focus-visible:ring-primary focus-visible:ring-2 focus-visible:outline-none",
								isActive
									? "border-primary bg-primary text-primary-foreground"
									: "bg-card text-muted-foreground hover:border-primary/40 hover:text-foreground"
							)}
						>
							{category.label}
							<span
								className={cn(
									"rounded-full px-1.5 text-[10px]",
									isActive ? "bg-primary-foreground/20" : "bg-muted"
								)}
							>
								{count}
							</span>
						</button>
					)
				})}
			</div>

			{shownCategories.map(category => {
				const templates = templatesByCategory.get(category.id) ?? []
				return (
					<div key={category.id} className="space-y-3">
						<div>
							<div className="flex items-center gap-2">
								<h2 className="text-muted-foreground text-sm font-semibold tracking-wide uppercase">
									{category.label}
								</h2>
								<span className="bg-muted text-muted-foreground rounded-full px-2 py-0.5 text-[10px] font-medium">
									{templates.length}
								</span>
							</div>
							<p className="text-muted-foreground mt-0.5 text-xs">{category.description}</p>
						</div>
						{templates.length > 0 ? (
							<div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
								{templates.map(template => (
									<TemplateCard
										key={template.id}
										title={template.title}
										description={template.description}
										sourceLabel={getBuiltInSourceLabel(template.id)}
										onClick={() => openBuiltInTemplate(template.id)}
									/>
								))}
							</div>
						) : (
							<div className="text-muted-foreground rounded-xl border border-dashed p-6 text-center text-xs">
								No {category.label.toLowerCase()} templates available yet.
							</div>
						)}
					</div>
				)
			})}

			{isEnp && uploadedTemplates.length > 0 ? (
				<div className="space-y-3">
					<div className="flex items-center gap-2">
						<h2 className="text-muted-foreground text-sm font-semibold tracking-wide uppercase">
							My Uploaded Forms
						</h2>
						<span className="bg-muted text-muted-foreground rounded-full px-2 py-0.5 text-[10px] font-medium">
							{uploadedTemplates.length}
						</span>
					</div>
					<div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
						{uploadedTemplates.map(template => (
							<CustomTemplateCard
								key={template.id}
								uploadId={template.upload!.id}
								title={template.title}
								description={template.description}
								fileName={template.fileName}
								contentType={template.contentType}
								sizeBytes={template.sizeBytes}
								updatedAt={template.updatedAt}
								badgeLabel={template.source === "enp_upload" ? "My template" : "Custom"}
								onEdit={
									isFillableUpload(template)
										? () => setActiveUploadedFormId(template.id)
										: undefined
								}
							/>
						))}
					</div>
				</div>
			) : null}

			{/* Info note */}
			<div className="bg-muted/30 text-muted-foreground rounded-lg border border-dashed p-4 text-xs">
				<strong>Tip:</strong> Your draft is saved locally in your browser. Fill in the blanks, then
				click <strong>Export PDF</strong> to download a printable document.
			</div>
		</div>
	)
}
