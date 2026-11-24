"use client"

import * as React from "react"
import {
	Agreement01Icon,
	CloudUploadIcon,
	Copy01Icon,
	Files01Icon,
	FilterHorizontalIcon,
	JusticeScale01Icon,
	QuillWrite01Icon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon, type IconSvgElement } from "@hugeicons/react"

import { allowedDefaultTemplateIds, PERSONAL_TEMPLATE_LIMIT } from "@repo/contracts"

import { PageNoticeButton } from "@/core/components/enotarization-ph-notice"
import { Button } from "@/core/components/ui/button"
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@/core/components/ui/dialog"
import { NativeSelect, NativeSelectOption } from "@/core/components/ui/native-select"
import { cn } from "@/core/lib/utils"
import { useAuthProfileMeQuery } from "@/features/dashboard/api/dashboard.hooks"
import { DocumentReviewPagination } from "@/features/document-review/components/document-review-pagination"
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
import { CopyRequestVerificationLanding } from "@/features/legal-templates/components/copy-request-verification-landing"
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
import {
	MyDocumentsSection,
	SearchField,
} from "@/features/legal-templates/components/my-documents-section"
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

const CATEGORY_ICONS: Record<NotarialAct | "all", IconSvgElement> = {
	"all": Files01Icon,
	"jurat": QuillWrite01Icon,
	"acknowledgment": Agreement01Icon,
	"oath-affirmation": JusticeScale01Icon,
	"copy-certification": Copy01Icon,
}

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
	"copy-request-verification": CopyRequestVerificationLanding,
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
		<article className="bg-card hover:border-primary/40 flex flex-col gap-3 rounded-xl border p-4 transition-colors">
			<div className="flex items-start gap-3">
				<span className="bg-primary/10 text-primary flex size-10 shrink-0 items-center justify-center rounded-lg">
					<TemplateIcon className="size-5" />
				</span>
				<div className="min-w-0">
					<h3 className="text-sm leading-snug font-semibold">{title}</h3>
					{sourceLabel === "My template" ? (
						<span className="bg-primary/10 text-primary mt-1 inline-block rounded-full px-1.5 py-0.5 text-[0.625rem] font-medium">
							My template
						</span>
					) : null}
				</div>
			</div>
			<p className="text-muted-foreground line-clamp-3 flex-1 text-xs leading-relaxed">
				{description}
			</p>
			<Button size="sm" className="w-full" onClick={onClick} aria-label={`Use template: ${title}`}>
				Use template
			</Button>
		</article>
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
	const [filtersOpen, setFiltersOpen] = React.useState(false)
	const [templatePage, setTemplatePage] = React.useState(1)
	const templatesRef = React.useRef<HTMLElement>(null)
	const [categoryFilter, setCategoryFilter] = React.useState<CategoryFilter>("all")
	const [templateQuery, setTemplateQuery] = React.useState("")
	const [templateSort, setTemplateSort] = React.useState<"default" | "name">("default")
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
	const activeCategoryLabel =
		offeredCategories.find(category => category.id === categoryFilter)?.label ?? ""
	const templateNeedle = templateQuery.trim().toLowerCase()
	const filteredTemplates = shownCategories
		.flatMap(category => templatesByCategory.get(category.id) ?? [])
		.filter(
			template =>
				!templateNeedle ||
				`${template.title} ${template.description}`.toLowerCase().includes(templateNeedle)
		)
		.sort((a, b) => (templateSort === "name" ? a.title.localeCompare(b.title) : 0))
	const pageSize = 8
	const currentPage = Math.min(
		templatePage,
		Math.max(1, Math.ceil(filteredTemplates.length / pageSize))
	)
	const pagedTemplates = filteredTemplates.slice(
		(currentPage - 1) * pageSize,
		currentPage * pageSize
	)
	React.useEffect(() => {
		setTemplatePage(1)
	}, [categoryFilter, templateQuery, templateSort])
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

	if (activeTemplate === "copy-request-verification") {
		return <CopyRequestVerificationLanding onBack={handleBack} />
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
		<div className="space-y-5">
			<header className="flex w-full flex-wrap items-start justify-between gap-3">
				<div className="min-w-0 flex-1 space-y-1">
					<h1 className="text-xl font-semibold tracking-tight">Legal Document Templates</h1>
					<p className="text-muted-foreground text-sm">
						Create, manage, and use templates for your notarial documents.
					</p>
				</div>
				<div className="order-2 shrink-0 sm:order-last">
					<PageNoticeButton />
				</div>

				{isEnp ? (
					<Button
						className="order-3 w-full sm:order-none sm:w-auto"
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
					uploadDisabled={personalTemplatesFull}
				/>
			) : null}

			{isEnp ? (
				<UploadPersonalTemplateDialog
					open={uploadOpen}
					onOpenChange={setUploadOpen}
					onCreated={template => setActivePersonalTemplateId(template.id)}
				/>
			) : null}

			<section
				ref={templatesRef}
				aria-labelledby="templates-heading"
				className="space-y-4 rounded-2xl border p-4 sm:p-5"
			>
				<div className="flex flex-wrap items-center justify-between gap-3">
					<div className="flex items-center gap-3">
						<span className="bg-primary/10 text-primary flex size-10 items-center justify-center rounded-lg">
							<TemplateIcon className="size-5" />
						</span>
						<div>
							<h2 id="templates-heading" className="text-base font-semibold">
								Templates
							</h2>
							<p className="text-muted-foreground text-xs">
								Ready-to-use legal document templates.
							</p>
						</div>
					</div>
				</div>

				<div className="flex w-full items-center gap-3">
					<Button
						type="button"
						variant="outline"
						className="h-10 shrink-0 rounded-xl"
						onClick={() => setFiltersOpen(true)}
						aria-haspopup="dialog"
					>
						<HugeiconsIcon icon={FilterHorizontalIcon} className="size-4" />
						Filters
						{categoryFilter !== "all" || templateSort !== "default" ? (
							<span className="bg-primary/10 text-primary rounded-full px-1.5 text-xs">
								{Number(categoryFilter !== "all") + Number(templateSort !== "default")}
							</span>
						) : null}
					</Button>
					<SearchField
						value={templateQuery}
						onChange={setTemplateQuery}
						placeholder="Search templates…"
						label="Search templates"
						className="min-w-0 flex-1"
					/>
				</div>
				<Dialog open={filtersOpen} onOpenChange={setFiltersOpen}>
					<DialogContent className="max-h-[85dvh] overflow-y-auto sm:max-w-lg">
						<DialogHeader>
							<DialogTitle>Filter templates</DialogTitle>
							<DialogDescription>
								Choose a notarial act and sort order. Changes apply immediately.
							</DialogDescription>
						</DialogHeader>
						<div className="space-y-2">
							<p className="text-sm font-medium">Sort order</p>
							<NativeSelect
								size="sm"
								value={templateSort}
								onChange={event => setTemplateSort(event.target.value as "default" | "name")}
								aria-label="Sort templates"
								className="w-full rounded-lg"
							>
								<NativeSelectOption value="default">Default order</NativeSelectOption>
								<NativeSelectOption value="name">Name A–Z</NativeSelectOption>
							</NativeSelect>
						</div>
						<div className="space-y-2">
							<p className="text-sm font-medium">Notarial act</p>
							<div
								className="grid grid-cols-1 gap-2 sm:grid-cols-2"
								role="group"
								aria-label="Filter by notarial act"
							>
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
												"flex items-center gap-2 rounded-lg border px-3 py-1.5 text-sm transition-colors",
												"focus-visible:ring-primary focus-visible:ring-2 focus-visible:outline-none",
												isActive
													? "border-primary bg-primary text-primary-foreground"
													: "bg-card text-muted-foreground hover:border-primary/40 hover:text-foreground"
											)}
										>
											<HugeiconsIcon icon={CATEGORY_ICONS[category.id]} className="size-4" />
											{category.label}
											<span
												className={cn(
													"text-xs tabular-nums",
													isActive ? "text-primary-foreground/80" : "text-muted-foreground"
												)}
											>
												{count}
											</span>
										</button>
									)
								})}
							</div>
						</div>
						<div className="flex justify-between gap-3 border-t pt-4">
							<Button
								type="button"
								variant="outline"
								onClick={() => {
									setCategoryFilter("all")
									setTemplateSort("default")
									setTemplatePage(1)
								}}
							>
								Reset filters
							</Button>
							<Button type="button" onClick={() => setFiltersOpen(false)}>
								Done
							</Button>
						</div>
					</DialogContent>
				</Dialog>

				{filteredTemplates.length === 0 ? (
					<p className="text-muted-foreground rounded-lg border border-dashed px-4 py-6 text-center text-sm">
						{templateQuery.trim()
							? `No templates match “${templateQuery.trim()}”.`
							: `No ${activeCategoryLabel.toLowerCase()} templates yet.`}
					</p>
				) : (
					<div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
						{pagedTemplates.map(template => (
							<TemplateCard
								key={template.id}
								title={template.title}
								description={template.description}
								sourceLabel={getBuiltInSourceLabel(template.id)}
								onClick={() => openBuiltInTemplate(template.id)}
							/>
						))}
					</div>
				)}
				{filteredTemplates.length > 0 && (
					<DocumentReviewPagination
						ariaLabel="Template pages"
						page={currentPage}
						pageSize={pageSize}
						total={filteredTemplates.length}
						onPageChange={page => {
							setTemplatePage(page)
							templatesRef.current?.scrollIntoView({ block: "start", behavior: "smooth" })
						}}
					/>
				)}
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
