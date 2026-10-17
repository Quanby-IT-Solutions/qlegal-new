"use client"

import * as React from "react"
import { ArrowRight01Icon, CloudUploadIcon } from "@hugeicons/core-free-icons"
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
import { MyDocumentsSection } from "@/features/legal-templates/components/my-documents-section"
import { OmnibusSwornStatementEditor } from "@/features/legal-templates/components/omnibus-sworn-statement-editor"
import { PersonalTemplateEditor } from "@/features/legal-templates/components/personal-template-editor"
import { PetitionForVoluntaryConfinementTreatmentEditor } from "@/features/legal-templates/components/petition-for-voluntary-confinement-treatment-editor"
import { RealEstateMortgageEditor } from "@/features/legal-templates/components/real-estate-mortgage-editor"
import { SavedDocumentProvider } from "@/features/legal-templates/components/saved-document"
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
				"group bg-card flex items-start gap-3 rounded-lg border p-4 text-left transition-colors",
				"hover:border-primary/40 hover:bg-accent/5",
				"focus-visible:ring-primary focus-visible:ring-2 focus-visible:outline-none"
			)}
		>
			<span className="bg-primary/10 text-primary flex size-9 shrink-0 items-center justify-center rounded-md">
				<TemplateIcon className="size-4.5" />
			</span>
			<span className="min-w-0 flex-1">
				<span className="flex items-center gap-2">
					<span className="text-sm leading-snug font-medium">{title}</span>
					{sourceLabel === "My template" ? (
						<span className="bg-primary/10 text-primary shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-medium">
							My template
						</span>
					) : null}
				</span>
				<span className="text-muted-foreground mt-1 line-clamp-2 text-xs leading-relaxed">
					{description}
				</span>
			</span>
			<HugeiconsIcon
				icon={ArrowRight01Icon}
				className="text-muted-foreground group-hover:text-primary mt-0.5 size-4 shrink-0 transition-colors"
			/>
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
		<div className="mx-auto max-w-6xl space-y-8">
			<header className="flex flex-wrap items-start justify-between gap-3">
				<div>
					<h1 className="text-xl font-semibold tracking-tight">Legal Document Templates</h1>
					<p className="text-muted-foreground mt-1 text-sm">
						Fill in a template, preview it, and export it as PDF.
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
			</header>

			{isEnp ? (
				<MyDocumentsSection
					onOpenSaved={openSavedDocument}
					onOpenPersonal={setActivePersonalTemplateId}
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

			<section className="space-y-4" aria-labelledby="templates-heading">
				<div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2 border-b">
					<h2 id="templates-heading" className="pb-2 text-base font-semibold">
						Templates
					</h2>
					<div className="-mb-px flex flex-wrap" role="group" aria-label="Filter by notarial act">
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
										"flex items-center gap-1.5 border-b-2 px-3 pb-2 text-sm transition-colors",
										"focus-visible:ring-primary rounded-t focus-visible:ring-2 focus-visible:outline-none",
										isActive
											? "border-primary text-foreground font-medium"
											: "text-muted-foreground hover:text-foreground border-transparent"
									)}
								>
									{category.label}
									<span className="text-muted-foreground text-xs tabular-nums">{count}</span>
								</button>
							)
						})}
					</div>
				</div>

				{shownCategories.map(category => {
					const templates = templatesByCategory.get(category.id) ?? []
					return (
						<div key={category.id} className="space-y-2">
							<div>
								<h3 className="text-sm font-medium">{category.label}</h3>
								<p className="text-muted-foreground text-xs">{category.description}</p>
							</div>
							{templates.length > 0 ? (
								<div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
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
								<p className="text-muted-foreground rounded-lg border border-dashed px-4 py-3 text-xs">
									No {category.label.toLowerCase()} templates yet.
								</p>
							)}
						</div>
					)
				})}
			</section>

			{isEnp && uploadedTemplates.length > 0 ? (
				<section className="space-y-2" aria-labelledby="uploaded-forms-heading">
					<h2 id="uploaded-forms-heading" className="text-base font-semibold">
						Uploaded forms
					</h2>
					<div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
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
				</section>
			) : null}
		</div>
	)
}
