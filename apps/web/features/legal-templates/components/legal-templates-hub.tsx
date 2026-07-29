"use client"

import * as React from "react"
import { toast } from "sonner"

import {
	AlertDialog,
	AlertDialogAction,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
} from "@/core/components/ui/alert-dialog"
import { Button } from "@/core/components/ui/button"
import { cn } from "@/core/lib/utils"
import { useAuthProfileMeQuery } from "@/features/dashboard/api/dashboard.hooks"
import {
	useDeleteLegalTemplateUploadMutation,
	useLegalTemplateFormsQuery,
	useLegalTemplateUploadAccessMutation,
	useValidateLegalTemplateUploadMutation,
} from "@/features/legal-templates/api/legal-templates.hooks"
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
import { DeedOfAbsoluteSaleEditor } from "@/features/legal-templates/components/deed-of-absolute-sale-editor"
import { DeedOfDonationEditor } from "@/features/legal-templates/components/deed-of-donation-editor"
import { EnpTemplateManager } from "@/features/legal-templates/components/enp-template-manager"
import { GsisBoardOfTrusteesPetitionEditor } from "@/features/legal-templates/components/gsis-board-of-trustees-petition-editor"
import { JudicialAffidavitEditor } from "@/features/legal-templates/components/judicial-affidavit-editor"
import { OmnibusSwornStatementEditor } from "@/features/legal-templates/components/omnibus-sworn-statement-editor"
import { PetitionForVoluntaryConfinementTreatmentEditor } from "@/features/legal-templates/components/petition-for-voluntary-confinement-treatment-editor"
import { RealEstateMortgageEditor } from "@/features/legal-templates/components/real-estate-mortgage-editor"
import { SpecialPowerOfAttorneyEditor } from "@/features/legal-templates/components/special-power-of-attorney-editor"
import { SwornAffidavitNameDiscrepancyEditor } from "@/features/legal-templates/components/sworn-affidavit-name-discrepancy-editor"
import { SwornStatementAssetsLiabilitiesNetWorthEditor } from "@/features/legal-templates/components/sworn-statement-assets-liabilities-net-worth-editor"
import { VerificationAndCertificationAgainstForumShoppingEditor } from "@/features/legal-templates/components/verification-and-certification-against-forum-shopping-editor"
import { LEGAL_TEMPLATES, type TemplateId } from "@/features/legal-templates/types"

const AFFIDAVIT_TEMPLATE_IDS: TemplateId[] = [
	"affidavit-of-loss",
	"affidavit-of-discrepancy",
	"sworn-affidavit-name-discrepancy",
	"judicial-affidavit",
	"affidavit-of-undertaking",
	"affidavit-of-undertaking-with-minor",
	"affidavit-of-undertaking-psa-birth-marriage-certificate",
	"affidavit-of-desistance",
]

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
		templateFormat: "docx" | "pdf" | "unknown"
		validationStatus: "pending" | "valid" | "invalid"
		detectedPlaceholderKeys?: string[]
	}
	updatedAt: string
}

type UploadValidation = {
	validationStatus: "pending" | "valid" | "invalid"
	detectedPlaceholderKeys: string[]
	errors?: string[]
}

function isDocxTemplateUpload(form: LegalTemplateForm) {
	return (
		form.upload?.templateFormat === "docx" ||
		form.contentType ===
			"application/vnd.openxmlformats-officedocument.wordprocessingml.document" ||
		form.fileName.toLowerCase().endsWith(".docx")
	)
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
	onRestore,
	isRestoring,
}: {
	title: string
	description: string
	sourceLabel: "Default" | "My template"
	onClick: () => void
	onRestore?: () => void
	isRestoring?: boolean
}) {
	return (
		<div
			className={cn(
				"group relative flex flex-col gap-4 rounded-xl border p-6 text-left transition-all duration-200",
				"bg-card hover:bg-accent/5 hover:border-primary/40 hover:shadow-primary/5 hover:shadow-md",
				"focus-within:ring-primary focus-within:ring-2"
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
			<div className="mt-auto flex flex-wrap gap-2">
				<Button
					type="button"
					variant="outline"
					size="sm"
					onClick={onClick}
					aria-label={`Open ${title}`}
				>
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
				</Button>
				{onRestore ? (
					<Button
						type="button"
						variant="ghost"
						size="sm"
						onClick={onRestore}
						disabled={isRestoring}
						aria-label={`Restore default ${title}`}
					>
						{isRestoring ? "Restoring..." : "Restore default"}
					</Button>
				) : null}
			</div>
		</div>
	)
}

// ── Hub ───────────────────────────────────────────────────────────────────────
export function LegalTemplatesHub() {
	const [activeTemplate, setActiveTemplate] = React.useState<TemplateId | null>(null)
	const [activeCustomTemplate, setActiveCustomTemplate] = React.useState<{
		formId: string
		formName: string
		builtInTemplateId?: TemplateId
	} | null>(null)
	const [restoreCandidate, setRestoreCandidate] = React.useState<{
		formId: string
		title: string
	} | null>(null)
	const profileQuery = useAuthProfileMeQuery()
	const formsQuery = useLegalTemplateFormsQuery()
	const uploadAccessMutation = useLegalTemplateUploadAccessMutation()
	const deleteUploadMutation = useDeleteLegalTemplateUploadMutation()
	const validateUploadMutation = useValidateLegalTemplateUploadMutation() as unknown as {
		isPending: boolean
		mutateAsync: (input: { uploadId: string }) => Promise<UploadValidation>
	}
	const affidavitTemplates = LEGAL_TEMPLATES.filter(template =>
		AFFIDAVIT_TEMPLATE_IDS.includes(template.id)
	)
	const otherTemplates = LEGAL_TEMPLATES.filter(
		template => !AFFIDAVIT_TEMPLATE_IDS.includes(template.id)
	)
	const isEnp = profileQuery.data?.role === "enp"
	const legalTemplateForms = (formsQuery.data ?? []) as LegalTemplateForm[]
	const enpUploadedTemplateIds = React.useMemo(
		() =>
			new Set(
				legalTemplateForms
					.filter(form => form.source === "enp_upload" && form.templateId)
					.map(form => form.templateId!)
			),
		[legalTemplateForms]
	)
	const enpDocxOverridesByTemplateId = React.useMemo(
		() =>
			new Map(
				legalTemplateForms
					.filter(
						(form): form is LegalTemplateForm & { templateId: TemplateId } =>
							form.source === "enp_upload" && Boolean(form.templateId) && isDocxTemplateUpload(form)
					)
					.map(form => [form.templateId, form])
			),
		[legalTemplateForms]
	)
	const enpUploadedOverridesByTemplateId = React.useMemo(
		() =>
			new Map(
				legalTemplateForms
					.filter(
						(
							form
						): form is LegalTemplateForm & { templateId: TemplateId; upload: { id: string } } =>
							form.source === "enp_upload" && Boolean(form.templateId) && Boolean(form.upload?.id)
					)
					.map(form => [form.templateId, form])
			),
		[legalTemplateForms]
	)
	const customTemplates = React.useMemo(
		() => legalTemplateForms.filter(form => form.source === "custom" && form.upload?.id),
		[legalTemplateForms]
	)

	const handleBack = () => {
		setActiveTemplate(null)
		setActiveCustomTemplate(null)
	}
	const getBuiltInSourceLabel = (templateId: TemplateId) =>
		enpUploadedTemplateIds.has(templateId) ? "My template" : "Default"
	const openUploadedTemplateFile = async (uploadId: string) => {
		try {
			const access = await uploadAccessMutation.mutateAsync({ uploadId })
			const opened = window.open(access.accessUrl, "_blank", "noopener,noreferrer")
			if (!opened) toast.error("Pop-up blocked. Allow pop-ups for this site, then try again.")
		} catch (error) {
			toast.error(error instanceof Error ? error.message : "Could not open uploaded template.")
		}
	}
	const openDocxTemplateForm = async (form: LegalTemplateForm) => {
		const upload = form.upload
		if (!upload) {
			toast.error("Could not open uploaded template.")
			return
		}
		if (upload.validationStatus !== "valid") {
			try {
				const validation = await validateUploadMutation.mutateAsync({ uploadId: upload.id })
				if (
					validation.validationStatus !== "valid" ||
					validation.detectedPlaceholderKeys.length === 0
				) {
					await openUploadedTemplateFile(upload.id)
					return
				}
			} catch (error) {
				await openUploadedTemplateFile(upload.id)
				return
			}
		}
		setActiveCustomTemplate({
			formId: form.id,
			formName: form.title,
			builtInTemplateId: form.templateId,
		})
	}
	const handleBuiltInTemplateOpen = async (templateId: TemplateId) => {
		const enpDocxOverride = enpDocxOverridesByTemplateId.get(templateId)
		if (enpDocxOverride) {
			await openDocxTemplateForm(enpDocxOverride)
			return
		}
		const enpUploadedOverride = enpUploadedOverridesByTemplateId.get(templateId)
		if (enpUploadedOverride) {
			await openUploadedTemplateFile(enpUploadedOverride.upload.id)
			return
		}
		setActiveTemplate(templateId)
	}
	const handleConfirmRestoreBuiltInTemplate = async () => {
		if (!restoreCandidate) return
		try {
			await deleteUploadMutation.mutateAsync({ formId: restoreCandidate.formId })
			setRestoreCandidate(null)
			toast.success("Default template restored.")
		} catch (error) {
			toast.error(error instanceof Error ? error.message : "Could not restore default template.")
		}
	}

	if (activeCustomTemplate) {
		return (
			<CustomDocxTemplateEditor
				formId={activeCustomTemplate.formId}
				formName={activeCustomTemplate.formName}
				builtInTemplateId={activeCustomTemplate.builtInTemplateId}
				onBack={handleBack}
			/>
		)
	}

	if (activeTemplate === "affidavit-of-loss") {
		return <AffidavitOfLossEditor onBack={handleBack} />
	}

	if (activeTemplate === "affidavit-of-discrepancy") {
		return <AffidavitOfDiscrepancyEditor onBack={handleBack} />
	}

	if (activeTemplate === "sworn-affidavit-name-discrepancy") {
		return <SwornAffidavitNameDiscrepancyEditor onBack={handleBack} />
	}

	if (activeTemplate === "judicial-affidavit") {
		return <JudicialAffidavitEditor onBack={handleBack} />
	}

	if (activeTemplate === "affidavit-of-undertaking") {
		return <AffidavitOfUndertakingEditor onBack={handleBack} />
	}

	if (activeTemplate === "affidavit-of-undertaking-with-minor") {
		return <AffidavitOfUndertakingWithMinorEditor onBack={handleBack} />
	}

	if (activeTemplate === "affidavit-of-undertaking-psa-birth-marriage-certificate") {
		return <AffidavitOfUndertakingPsaBirthMarriageCertificateEditor onBack={handleBack} />
	}

	if (activeTemplate === "verification-and-certification-against-forum-shopping") {
		return <VerificationAndCertificationAgainstForumShoppingEditor onBack={handleBack} />
	}

	if (activeTemplate === "petition-for-voluntary-confinement-treatment") {
		return <PetitionForVoluntaryConfinementTreatmentEditor onBack={handleBack} />
	}

	if (activeTemplate === "gsis-board-of-trustees-petition") {
		return <GsisBoardOfTrusteesPetitionEditor onBack={handleBack} />
	}

	if (activeTemplate === "omnibus-sworn-statement") {
		return <OmnibusSwornStatementEditor onBack={handleBack} />
	}

	if (activeTemplate === "copy-certification") {
		return <CopyCertificationEditor onBack={handleBack} />
	}

	if (activeTemplate === "sworn-statement-assets-liabilities-net-worth") {
		return <SwornStatementAssetsLiabilitiesNetWorthEditor onBack={handleBack} />
	}

	if (activeTemplate === "affidavit-of-desistance") {
		return <AffidavitOfDesistanceEditor onBack={handleBack} />
	}

	if (activeTemplate === "deed-of-absolute-sale") {
		return <DeedOfAbsoluteSaleEditor onBack={handleBack} />
	}

	if (activeTemplate === "special-power-of-attorney") {
		return <SpecialPowerOfAttorneyEditor onBack={handleBack} />
	}

	if (activeTemplate === "deed-of-donation") {
		return <DeedOfDonationEditor onBack={handleBack} />
	}

	if (activeTemplate === "contract-of-lease") {
		return <ContractOfLeaseEditor onBack={handleBack} />
	}

	if (activeTemplate === "real-estate-mortgage") {
		return <RealEstateMortgageEditor onBack={handleBack} />
	}

	if (activeTemplate === "contract-of-services") {
		return <ContractOfServicesEditor onBack={handleBack} />
	}

	return (
		<div className="space-y-6">
			{/* Page header */}
			<div className="flex flex-wrap items-start justify-between gap-4">
				<div>
					<h1 className="text-xl font-semibold tracking-tight">Legal Document Templates</h1>
					<p className="text-muted-foreground mt-1 text-sm">
						Select a template to fill in, preview, and export as PDF.
					</p>
				</div>
				{isEnp ? <EnpTemplateManager /> : null}
			</div>

			{/* Affidavit templates folder */}
			<div className="space-y-3">
				<div className="flex items-center gap-2">
					<h2 className="text-muted-foreground text-sm font-semibold tracking-wide uppercase">
						Affidavits
					</h2>
					<span className="bg-muted text-muted-foreground rounded-full px-2 py-0.5 text-[10px] font-medium">
						{affidavitTemplates.length}
					</span>
				</div>
				<div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
					{affidavitTemplates.map(template => (
						<TemplateCard
							key={template.id}
							title={template.title}
							description={template.description}
							sourceLabel={getBuiltInSourceLabel(template.id)}
							onClick={() => handleBuiltInTemplateOpen(template.id)}
							onRestore={
								enpUploadedOverridesByTemplateId.has(template.id)
									? () =>
											setRestoreCandidate({
												formId: enpUploadedOverridesByTemplateId.get(template.id)!.id,
												title: template.title,
											})
									: undefined
							}
							isRestoring={deleteUploadMutation.isPending}
						/>
					))}
				</div>
			</div>

			{/* Other legal templates */}
			<div className="space-y-3">
				<div className="flex items-center gap-2">
					<h2 className="text-muted-foreground text-sm font-semibold tracking-wide uppercase">
						Other Legal Forms
					</h2>
					<span className="bg-muted text-muted-foreground rounded-full px-2 py-0.5 text-[10px] font-medium">
						{otherTemplates.length}
					</span>
				</div>
				<div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
					{otherTemplates.map(template => (
						<TemplateCard
							key={template.id}
							title={template.title}
							description={template.description}
							sourceLabel={getBuiltInSourceLabel(template.id)}
							onClick={() => handleBuiltInTemplateOpen(template.id)}
							onRestore={
								enpUploadedOverridesByTemplateId.has(template.id)
									? () =>
											setRestoreCandidate({
												formId: enpUploadedOverridesByTemplateId.get(template.id)!.id,
												title: template.title,
											})
									: undefined
							}
							isRestoring={deleteUploadMutation.isPending}
						/>
					))}
				</div>
			</div>

			{isEnp && customTemplates.length > 0 ? (
				<div className="space-y-3">
					<div className="flex items-center gap-2">
						<h2 className="text-muted-foreground text-sm font-semibold tracking-wide uppercase">
							Custom Private Forms
						</h2>
						<span className="bg-muted text-muted-foreground rounded-full px-2 py-0.5 text-[10px] font-medium">
							{customTemplates.length}
						</span>
					</div>
					<div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
						{customTemplates.map(template => (
							<CustomTemplateCard
								key={template.id}
								uploadId={template.upload!.id}
								title={template.title}
								description={template.description}
								fileName={template.fileName}
								contentType={template.contentType}
								sizeBytes={template.sizeBytes}
								updatedAt={template.updatedAt}
								onOpenForm={
									isDocxTemplateUpload(template) ? () => openDocxTemplateForm(template) : undefined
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

			<AlertDialog
				open={Boolean(restoreCandidate)}
				onOpenChange={open => {
					if (!open && !deleteUploadMutation.isPending) setRestoreCandidate(null)
				}}
			>
				<AlertDialogContent>
					<AlertDialogHeader>
						<AlertDialogTitle>Restore default template?</AlertDialogTitle>
						<AlertDialogDescription>
							This removes your uploaded override for {restoreCandidate?.title ?? "this template"}{" "}
							and uses the default built-in template again.
						</AlertDialogDescription>
					</AlertDialogHeader>
					<AlertDialogFooter>
						<AlertDialogCancel disabled={deleteUploadMutation.isPending}>
							Keep override
						</AlertDialogCancel>
						<AlertDialogAction
							onClick={() => void handleConfirmRestoreBuiltInTemplate()}
							disabled={deleteUploadMutation.isPending}
						>
							{deleteUploadMutation.isPending ? "Restoring..." : "Restore default"}
						</AlertDialogAction>
					</AlertDialogFooter>
				</AlertDialogContent>
			</AlertDialog>
		</div>
	)
}
