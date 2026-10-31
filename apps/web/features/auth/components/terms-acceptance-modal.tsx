"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import {
	ArrowLeft01Icon,
	ArrowRight01Icon,
	BalanceScaleIcon,
	BookOpen01Icon,
	Cancel01Icon,
	CheckmarkCircle02Icon,
	CheckmarkSquare02Icon,
	DatabaseIcon,
	LegalDocument01Icon,
	LinkSquare01Icon,
	ShieldUserIcon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { useMutation } from "@tanstack/react-query"

import type { IdentityStatus, UserRole } from "@repo/contracts"

import { brand } from "@/core/brand/brand"
import {
	AlertDialog,
	AlertDialogAction,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
	AlertDialogTrigger,
} from "@/core/components/ui/alert-dialog"
import { Button } from "@/core/components/ui/button"
import { Checkbox } from "@/core/components/ui/checkbox"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/core/components/ui/dialog"
import { cn } from "@/core/lib/utils"
import { orpcClient } from "@/services/orpc/client"
import { useSignOutMutation } from "@/features/auth/api/session.hooks"
import { setTermsAcceptanceOpen } from "@/features/auth/lib/terms-acceptance-bridge"
import {
	canCompletePlatformEntry,
	isPlatformEntryKycExempt,
	resolveTermsModalIdentityStatus,
} from "@/features/auth/lib/terms-platform-entry-gate"
import { KycNameReviewDialog } from "@/features/kyc/components/kyc-name-review-dialog"
import { TermsIdentityVerificationSection } from "@/features/kyc/components/terms-identity-verification-section"
import { KYC_VERIFICATION_TEMPORARILY_DISABLED } from "@/features/kyc/lib/kyc-verification-gate"
import { isProfileKycVerified } from "@/features/kyc/lib/profile-kyc-gate"

// ─── Document data ────────────────────────────────────────────────────────────

const TABS = [
	{
		id: "dpa",
		label: "Data Privacy Act",
		shortLabel: "DPA",
		badge: "RA 10173",
		icon: BookOpen01Icon,
		title: "Republic Act No. 10173",
		subtitle: "Data Privacy Act of 2012",
		href: "https://www.privacy.gov.ph/data-privacy-act/",
		color: "from-[var(--brand-royal,#2F6BFF)] to-[var(--brand-navy,#0B2A68)]",
		sections: [
			{
				heading: "What data we collect",
				body: "We collect your full name, email, date of birth, government-issued ID, and identity verification biometrics (selfie). During notarial sessions we also record video and collect document contents.",
			},
			{
				heading: "Why we process it",
				body: "Your data is processed to: (a) create and secure your account; (b) verify your identity as required by Supreme Court electronic notarization rules; (c) perform notarial acts; (d) comply with mandatory reporting obligations; and (e) prevent fraud.",
			},
			{
				heading: "Legal basis",
				body: "Processing rests on your explicit consent, contractual necessity (to deliver the services you requested), and legal obligation under the Rules on Electronic Notarization and RA 10173.",
			},
			{
				heading: "Video recording retention",
				body: "Session recordings are stored in a secure AWS S3 bucket (Asia-Pacific region) encrypted with AES-256 and are retained for five (5) years from the date of the notarial act as required by Supreme Court rules. Access is restricted to authorized personnel and the parties to the act.",
			},
			{
				heading: "Your rights as a data subject",
				body: "Under RA 10173 you may: access your data, have inaccuracies corrected, object to processing, request erasure when no longer necessary, and file a complaint with the National Privacy Commission (privacy.gov.ph). Contact our DPO at dpo@quanby.legal — we respond within 15 working days.",
			},
		],
	},
	{
		id: "enb",
		label: "SC Data Sharing",
		shortLabel: "SC Rules",
		badge: "SC Guidelines",
		icon: LegalDocument01Icon,
		title: "Electronic Notarization Data Sharing",
		subtitle: "Supreme Court of the Philippines",
		href: "https://sc.judiciary.gov.ph",
		color: "from-blue-500 to-cyan-600",
		sections: [
			{
				heading: "What this means",
				body: "All notarial acts performed through a Supreme Court-accredited platform must be reported to the National Electronic Notarial Repository (NENR). This is a mandatory legal requirement — it cannot be waived by any party.",
			},
			{
				heading: "Data transmitted to the Supreme Court",
				body: "Per notarial act we transmit: ENP commission details, full names and ID references of all parties, document type and act type, date/time and unique transaction ID, a cryptographic hash of the notarized document, and session recording metadata.",
			},
			{
				heading: "Security of transmission",
				body: "Transmissions to the NENR use TLS 1.3 and are digitally signed with the ENP's Supreme Court-issued certificate. Data at rest in the NENR is encrypted with AES-256.",
			},
			{
				heading: "Who can access the NENR data",
				body: "Access is limited to: the Office of the Court Administrator (regulatory oversight), authorized courts (legal proceedings), and the parties to a notarial act (upon written request with proper identification).",
			},
			{
				heading: "Permanent retention at the NENR",
				body: `Notarial records at the NENR are permanent official judicial records. ${brand.shortName} retains its own copies for at least five (5) years from the date of each act.`,
			},
		],
	},
	{
		id: "platform",
		label: "Platform Terms",
		shortLabel: "Terms",
		badge: brand.shortName,
		icon: ShieldUserIcon,
		title: `${brand.shortName} Platform Terms of Use`,
		subtitle: "Quanby Solutions, Inc.",
		href: null,
		color: "from-emerald-500 to-teal-600",
		sections: [
			{
				heading: "Eligibility",
				body: "You must be at least 18 years old and legally capable of entering contracts under Philippine law to use this platform. Attorneys / Electronic Notarial Publics must hold a valid Supreme Court-issued commission.",
			},
			{
				heading: "Acceptable use",
				body: "You agree not to: submit false or misleading information, impersonate another person, attempt to circumvent identity verification, use the platform for unlawful purposes, or interfere with platform security or integrity.",
			},
			{
				heading: "Electronic signature & notarization validity",
				body: "Electronic notarial acts performed through this platform carry the same legal weight as their traditional counterparts pursuant to the Supreme Court's Rules on Electronic Notarization and the Electronic Commerce Act (RA 8792).",
			},
			{
				heading: "Governing law",
				body: "These terms are governed by the laws of the Republic of the Philippines. Any dispute shall be submitted to the exclusive jurisdiction of the courts of Metro Manila.",
			},
			{
				heading: "Contact",
				body: "For questions about these terms contact legal@quanby.legal. For data privacy concerns contact dpo@quanby.legal.",
			},
		],
	},
] as const

const SECTION_ICONS = [
	DatabaseIcon,
	ShieldUserIcon,
	BalanceScaleIcon,
	LegalDocument01Icon,
	CheckmarkSquare02Icon,
] as const

// ─── Section card ─────────────────────────────────────────────────────────────

function Section({
	heading,
	body,
	icon,
}: {
	heading: string
	body: string
	icon: (typeof SECTION_ICONS)[number]
}) {
	return (
		<div className="bg-card text-card-foreground border-border/70 flex gap-3 rounded-xl border p-3.5 shadow-sm sm:p-4">
			<div className="bg-primary/10 text-primary flex size-12 shrink-0 items-center justify-center rounded-xl sm:size-14">
				<HugeiconsIcon icon={icon} className="size-6 sm:size-7" strokeWidth={1.9} />
			</div>
			<div className="min-w-0 flex-1">
				<p className="text-foreground font-poppins mb-1 text-sm leading-tight font-bold sm:text-base">
					{heading}
				</p>
				<p className="text-muted-foreground font-montserrat text-xs leading-relaxed sm:text-[0.8125rem]">
					{body}
				</p>
			</div>
		</div>
	)
}

// ─── Wizard stepper ───────────────────────────────────────────────────────────

function WizardStepper({ activeIndex }: { activeIndex: number }) {
	return (
		<ol className="flex items-center gap-2 px-1 sm:gap-4">
			{TABS.map((t, i) => {
				const isActive = i === activeIndex
				const isComplete = i < activeIndex
				return (
					<React.Fragment key={t.id}>
						<li className="min-w-0 shrink-0">
							<div className="flex items-center gap-3">
								<span
									className={cn(
										"font-poppins flex size-7 shrink-0 items-center justify-center rounded-full border text-xs font-semibold transition-colors sm:size-8 sm:text-sm",
										isActive || isComplete
											? "border-primary bg-primary text-primary-foreground shadow-[0_10px_24px_color-mix(in_srgb,var(--primary)_22%,transparent)]"
											: "border-border bg-muted text-muted-foreground"
									)}
								>
									{isComplete ? (
										<HugeiconsIcon
											icon={CheckmarkCircle02Icon}
											className="size-4"
											strokeWidth={2}
										/>
									) : (
										i + 1
									)}
								</span>
								<span
									className={cn(
										"font-montserrat truncate text-[0.625rem] leading-tight font-medium sm:text-xs",
										isActive || isComplete ? "text-primary" : "text-muted-foreground"
									)}
								>
									<span className="sm:hidden">{t.shortLabel}</span>
									<span className="hidden sm:inline">{t.label}</span>
								</span>
							</div>
						</li>
						{i < TABS.length - 1 ? <li className="bg-border h-px min-w-6 flex-1" /> : null}
					</React.Fragment>
				)
			})}
		</ol>
	)
}

// ─── Modal ────────────────────────────────────────────────────────────────────

export interface TermsAcceptanceModalProps {
	initialTermsAcceptedAt: string | null
	initialIdentityStatus: IdentityStatus
	role: UserRole
}

export function TermsAcceptanceModal({
	initialTermsAcceptedAt,
	initialIdentityStatus,
	role,
}: TermsAcceptanceModalProps) {
	const router = useRouter()
	const termsAlreadyAccepted = Boolean(initialTermsAcceptedAt)
	const [activeStep, setActiveStep] = React.useState(() =>
		termsAlreadyAccepted ? TABS.length - 1 : 0
	)
	const [checked, setChecked] = React.useState(() => {
		if (termsAlreadyAccepted || typeof window === "undefined") return false
		try {
			const consented = sessionStorage.getItem("ql-terms-consented") === "1"
			if (consented) sessionStorage.removeItem("ql-terms-consented")
			return consented
		} catch {
			return false
		}
	})
	const [liveIdentityStatus, setLiveIdentityStatus] =
		React.useState<IdentityStatus>(initialIdentityStatus)
	const [isCancelConfirmOpen, setIsCancelConfirmOpen] = React.useState(false)
	const [showScrollHint, setShowScrollHint] = React.useState(true)
	const scrollRef = React.useRef<HTMLDivElement>(null)

	React.useLayoutEffect(() => {
		setTermsAcceptanceOpen(true)
		return () => setTermsAcceptanceOpen(false)
	}, [])

	const tab = TABS[activeStep] ?? TABS[0]!
	const isFinalStep = activeStep === TABS.length - 1

	const goToStep = (index: number) => {
		setActiveStep(Math.max(0, Math.min(index, TABS.length - 1)))
		setShowScrollHint(true)
		const scrollEl = scrollRef.current
		if (typeof scrollEl?.scrollTo === "function") {
			scrollEl.scrollTo({ top: 0, behavior: "smooth" })
		}
	}

	function handleScroll() {
		const el = scrollRef.current
		if (!el) return
		const nearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 60
		if (nearBottom) setShowScrollHint(false)
	}

	const signOutMutation = useSignOutMutation()

	const acceptMutation = useMutation({
		mutationFn: async () => {
			if (termsAlreadyAccepted) return { acceptedAt: initialTermsAcceptedAt }
			// eslint-disable-next-line @typescript-eslint/no-explicit-any
			return (orpcClient as any).authProfile.acceptTerms() as Promise<{ acceptedAt: string }>
		},
		onSuccess: () => router.refresh(),
	})

	const identityStatus = resolveTermsModalIdentityStatus(liveIdentityStatus, initialIdentityStatus)
	const roleKycExempt = isPlatformEntryKycExempt(role)
	const kycVerified =
		KYC_VERIFICATION_TEMPORARILY_DISABLED || roleKycExempt || isProfileKycVerified(identityStatus)
	const canAccept = canCompletePlatformEntry({
		isFinalStep,
		kycVerified,
		termsAlreadyAccepted,
		acknowledgementChecked: checked,
	})
	const kycOnlyMode = termsAlreadyAccepted && !KYC_VERIFICATION_TEMPORARILY_DISABLED

	return (
		<>
			<Dialog open disablePointerDismissal onOpenChange={() => {}}>
				<DialogContent
					showCloseButton={false}
					className={cn(
						// Base: full-screen on mobile, modal on desktop
						"bg-popover text-popover-foreground border-border flex flex-col gap-0 overflow-hidden border p-0 shadow-[0_28px_90px_rgba(0,0,0,0.18)] transition-[filter,transform,opacity] duration-150 dark:shadow-[0_28px_90px_rgba(0,0,0,0.42)]",
						"h-[100dvh] w-full rounded-none",
						"sm:h-auto sm:max-h-[92dvh] sm:w-full sm:max-w-2xl sm:rounded-2xl",
						isCancelConfirmOpen && "scale-[0.995] blur-sm"
					)}
				>
					{/* ── Header ── */}
					<DialogHeader className="shrink-0 px-4 pt-4 pb-3 sm:px-6 sm:pt-5 sm:pb-4">
						<div className="flex items-start gap-3 pr-10">
							<div className="bg-primary text-primary-foreground flex size-10 shrink-0 items-center justify-center rounded-xl shadow-[0_12px_24px_color-mix(in_srgb,var(--primary)_24%,transparent)] sm:size-11">
								<HugeiconsIcon
									icon={ShieldUserIcon}
									className="size-5 sm:size-6"
									strokeWidth={1.8}
								/>
							</div>
							<div className="min-w-0 flex-1">
								<DialogTitle className="text-foreground font-poppins text-sm leading-tight font-bold tracking-normal sm:text-base">
									Before you enter the platform
								</DialogTitle>
								<p className="font-montserrat mt-1 text-[0.6875rem] leading-snug text-[#c9bfdc] sm:text-xs">
									{kycOnlyMode ? (
										"Complete identity verification on the final step, then enter the platform."
									) : roleKycExempt ? (
										<>
											Read all 3 documents, check the box, then tap{" "}
											<strong className="font-bold text-[#c084fc]">Accept</strong>.
										</>
									) : (
										<>
											Read all 3 documents, verify your identity on the final step, check the box,
											then tap <strong className="font-bold text-[#c084fc]">Accept</strong>.
										</>
									)}
								</p>
							</div>
						</div>
						<AlertDialog onOpenChange={setIsCancelConfirmOpen}>
							<AlertDialogTrigger
								render={
									<Button
										type="button"
										variant="ghost"
										size="icon-sm"
										disabled={acceptMutation.isPending || signOutMutation.isPending}
										className="text-muted-foreground hover:bg-muted hover:text-foreground absolute top-3 right-3 rounded-full"
										aria-label="Cancel and sign out"
									>
										<HugeiconsIcon icon={Cancel01Icon} className="size-4" strokeWidth={2} />
									</Button>
								}
							/>
							<AlertDialogContent size="sm">
								<AlertDialogHeader>
									<AlertDialogTitle>Cancel onboarding and sign out?</AlertDialogTitle>
									<AlertDialogDescription>
										You have not accepted the required platform documents yet. If you cancel now,
										you will be signed out and will need to review them again before entering the
										platform.
									</AlertDialogDescription>
								</AlertDialogHeader>
								<AlertDialogFooter>
									<AlertDialogCancel disabled={signOutMutation.isPending}>
										Stay here
									</AlertDialogCancel>
									<AlertDialogAction
										variant="destructive"
										disabled={signOutMutation.isPending}
										onClick={() => signOutMutation.mutate()}
									>
										{signOutMutation.isPending ? "Signing out..." : "Sign out"}
									</AlertDialogAction>
								</AlertDialogFooter>
							</AlertDialogContent>
						</AlertDialog>
					</DialogHeader>

					{/* ── Wizard stepper ── */}
					<div className="border-border shrink-0 border-b px-4 pb-4 sm:px-6">
						<WizardStepper activeIndex={activeStep} />
					</div>

					{/* ── Document content ── */}
					<div ref={scrollRef} onScroll={handleScroll} className="relative flex-1 overflow-y-auto">
						<div className="px-4 py-4 sm:px-6 sm:py-5">
							<div className="bg-muted/30 border-border rounded-2xl border p-4 shadow-sm sm:p-5">
								<div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
									<div className="min-w-0 flex-1">
										<div className="flex flex-wrap items-center gap-3">
											<span className="border-primary/30 bg-primary/10 text-primary font-montserrat rounded-xl border px-2.5 py-1 text-xs font-bold">
												{tab.badge}
											</span>
											<div className="min-w-0">
												<p className="text-foreground font-poppins text-sm leading-tight font-bold sm:text-base">
													{tab.title}
												</p>
												<p className="text-muted-foreground font-montserrat mt-0.5 text-[0.6875rem] sm:text-xs">
													{tab.subtitle}
												</p>
											</div>
										</div>
									</div>
									{tab.href && (
										<a
											href={tab.href}
											target="_blank"
											rel="noreferrer noopener"
											className="shrink-0"
										>
											<Button
												variant="ghost"
												size="sm"
												className="text-primary hover:bg-muted hover:text-foreground font-montserrat h-8 gap-1.5 px-2 text-xs font-bold"
											>
												<HugeiconsIcon
													icon={LinkSquare01Icon}
													className="size-3.5"
													strokeWidth={2}
												/>
												Official source
											</Button>
										</a>
									)}
								</div>

								<div className="space-y-3">
									{tab.sections.map((s, index) => (
										<Section
											key={s.heading}
											heading={s.heading}
											body={s.body}
											icon={SECTION_ICONS[index] ?? SECTION_ICONS[0]}
										/>
									))}
								</div>
							</div>
						</div>

						{/* Scroll hint */}
						{showScrollHint && (
							<div className="pointer-events-none sticky bottom-0 flex justify-center pb-2">
								<span className="bg-popover/90 border-border text-muted-foreground font-montserrat flex items-center gap-1 rounded-full border px-3 py-1 text-[0.625rem] shadow-sm backdrop-blur-sm">
									Scroll to read more
								</span>
							</div>
						)}
					</div>

					{/* ── Footer ── */}
					<div className="pb-safe-area-inset-bottom bg-muted/40 border-border shrink-0 border-t px-4 pt-2 pb-4 sm:px-6 dark:border-white/10 dark:bg-[#120d1f]">
						{isFinalStep && !KYC_VERIFICATION_TEMPORARILY_DISABLED && !roleKycExempt ? (
							<TermsIdentityVerificationSection
								initialIdentityStatus={initialIdentityStatus}
								role={role}
								onIdentityStatusChange={setLiveIdentityStatus}
							/>
						) : null}

						{/* Consent checkbox */}
						{isFinalStep && !termsAlreadyAccepted ? (
							<label
								className={cn(
									"border-primary bg-primary/10 mb-3 flex items-start gap-3 rounded-xl border p-3 transition-colors sm:p-3.5",
									kycVerified
										? "hover:border-primary/80 hover:bg-primary/15 cursor-pointer"
										: "cursor-not-allowed opacity-70"
								)}
							>
								<Checkbox
									checked={checked}
									disabled={!kycVerified}
									onCheckedChange={v => setChecked(v === true)}
									className="border-primary bg-background data-checked:border-primary data-checked:bg-primary mt-0.5 size-5 shrink-0 rounded-md disabled:opacity-50 dark:bg-[#221735]"
									aria-label={
										kycVerified
											? "I have read and accept the terms"
											: "Accept the terms after identity verification is complete"
									}
								/>
								<span className="text-muted-foreground font-montserrat text-[0.6875rem] leading-relaxed select-none sm:text-xs dark:text-[#d8cdef]">
									By clicking, I have read and understood all three documents. I consent to the
									collection and processing of my personal information under{" "}
									<strong className="text-foreground font-bold dark:text-white">RA 10173</strong>{" "}
									and agree to transmission of notarial records to the Supreme Court per the{" "}
									<strong className="text-primary font-bold dark:text-[#d8b4fe]">
										Electronic Notarization Data Sharing Guidelines
									</strong>
									.
								</span>
							</label>
						) : null}

						{isFinalStep && !canAccept && !KYC_VERIFICATION_TEMPORARILY_DISABLED && !kycVerified ? (
							<p className="text-muted-foreground font-montserrat mb-2 text-[0.625rem] leading-relaxed sm:text-[0.6875rem] dark:text-[#b9aecf]">
								Complete identity verification above to unlock the acknowledgement checkbox and{" "}
								{kycOnlyMode ? "Enter Platform" : "Accept & Enter Platform"}.
							</p>
						) : null}

						{/* Action buttons */}
						<div className="grid gap-2 sm:grid-cols-[minmax(0,15rem)_1fr] sm:items-center sm:gap-3">
							<div className="order-2 flex gap-2 sm:order-1">
								{activeStep > 0 ? (
									<Button
										type="button"
										variant="outline"
										disabled={acceptMutation.isPending || signOutMutation.isPending}
										onClick={() => goToStep(activeStep - 1)}
										className="font-montserrat border-border bg-background hover:bg-muted hover:text-foreground h-10 flex-1 rounded-xl text-sm font-semibold sm:h-11 sm:max-w-28"
									>
										<HugeiconsIcon icon={ArrowLeft01Icon} className="size-4" strokeWidth={2} />
										Back
									</Button>
								) : (
									<AlertDialog onOpenChange={setIsCancelConfirmOpen}>
										<AlertDialogTrigger
											render={
												<Button
													type="button"
													variant="outline"
													disabled={acceptMutation.isPending || signOutMutation.isPending}
													className="font-montserrat border-border bg-background hover:bg-muted hover:text-foreground h-10 flex-1 rounded-xl text-sm font-semibold sm:h-11"
												>
													<HugeiconsIcon
														icon={ArrowLeft01Icon}
														className="size-4"
														strokeWidth={2}
													/>
													Cancel & Sign out
												</Button>
											}
										/>
										<AlertDialogContent size="sm">
											<AlertDialogHeader>
												<AlertDialogTitle>Cancel onboarding and sign out?</AlertDialogTitle>
												<AlertDialogDescription>
													You have not accepted the required platform documents yet. If you cancel
													now, you will be signed out and will need to review them again before
													entering the platform.
												</AlertDialogDescription>
											</AlertDialogHeader>
											<AlertDialogFooter>
												<AlertDialogCancel disabled={signOutMutation.isPending}>
													Stay here
												</AlertDialogCancel>
												<AlertDialogAction
													variant="destructive"
													disabled={signOutMutation.isPending}
													onClick={() => signOutMutation.mutate()}
												>
													{signOutMutation.isPending ? "Signing out..." : "Sign out"}
												</AlertDialogAction>
											</AlertDialogFooter>
										</AlertDialogContent>
									</AlertDialog>
								)}
							</div>
							<div className="order-1 sm:order-2">
								<Button
									type="button"
									disabled={
										(isFinalStep && !canAccept) ||
										acceptMutation.isPending ||
										signOutMutation.isPending
									}
									onClick={() => {
										if (isFinalStep) {
											acceptMutation.mutate()
											return
										}
										goToStep(activeStep + 1)
									}}
									className="font-montserrat bg-primary text-primary-foreground hover:bg-primary/90 h-10 w-full rounded-xl text-sm font-bold tracking-normal shadow-[0_14px_28px_color-mix(in_srgb,var(--primary)_24%,transparent)] disabled:shadow-none sm:h-11"
								>
									{isFinalStep
										? acceptMutation.isPending
											? "Saving…"
											: kycOnlyMode
												? "Enter Platform"
												: "Accept & Enter Platform"
										: "Continue to Next Document"}
									{!isFinalStep ? (
										<HugeiconsIcon icon={ArrowRight01Icon} className="size-5" strokeWidth={2} />
									) : null}
								</Button>
							</div>
						</div>
					</div>
				</DialogContent>
			</Dialog>
			<KycNameReviewDialog />
		</>
	)
}
