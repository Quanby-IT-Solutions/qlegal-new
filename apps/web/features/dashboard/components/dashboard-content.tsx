"use client"

import * as React from "react"
import type { Route } from "next"
import Link from "next/link"
import {
	ArrowRight01FreeIcons,
	Calendar03FreeIcons,
	CalendarUserFreeIcons,
	CheckmarkCircleFreeIcons,
	CourtHouseFreeIcons,
	Download04FreeIcons,
	IdentityCardFreeIcons,
	JusticeScaleFreeIcons,
	LicenseFreeIcons,
	MedalFreeIcons,
	Message01FreeIcons,
	Refresh01FreeIcons,
	SecurityCheckFreeIcons,
	Shield01FreeIcons,
	SignatureFreeIcons,
	StampFreeIcons,
	TaskDoneFreeIcons,
	UserCircleFreeIcons,
	UserShieldFreeIcons,
	ViewFreeIcons,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { useQueryClient } from "@tanstack/react-query"
import { format } from "date-fns"
import { toast } from "sonner"

import type {
	EnpCommissionApplication,
	LmsTrainingCertificate,
	MaintenanceWindow,
	UserProfile,
} from "@repo/contracts"

import { ErrorState } from "@/core/components/shared-states"
import { Badge } from "@/core/components/ui/badge"
import { Button, buttonVariants } from "@/core/components/ui/button"
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/core/components/ui/card"
import { Skeleton } from "@/core/components/ui/skeleton"
import {
	selectAppointmentList,
	useAppointmentsQuery,
} from "@/features/appointments/api/appointments.hooks"
import { isAdminRole } from "@/features/auth/lib/admin-role"
import {
	useAuthProfileMeQuery,
	useMaintenanceNoticesQuery,
} from "@/features/dashboard/api/dashboard.hooks"
import { ClientActivityBento } from "@/features/dashboard/components/client-dashboard-bento"
import { EnpCertificateViewModal } from "@/features/dashboard/components/enp-certificate-view-modal"
import {
	EnpAccountStatusBento,
	EnpActivityBento,
	VizBentoTile,
} from "@/features/dashboard/components/enp-dashboard-bento"
import { EnpProfileReminder } from "@/features/dashboard/components/enp-profile-reminder"
import { IdentityVerificationBanner } from "@/features/dashboard/components/identity-verification-banner"
// import { EnpSessionUsageCard } from "@/features/dashboard/components/enp-session-usage-card"
import { verifyDocumentPageHref } from "@/features/document-verification/lib/verify-document-url"
import { useMyEnpCommissionApplicationsQuery } from "@/features/enp-commission-application/api/enp-commission-application.hooks"
import { CommissionSummaryHearingNotice } from "@/features/enp-commission-application/components/commission-summary-hearing-notice"
import {
	downloadLmsCertificate,
	inferQlearnCertificatePdfUrl,
	isLmsCertificateDownloadAvailable,
	isLocallyGeneratedCertificateId,
	isQlearnCertificateId,
	normalizeQlearnCertificateNumber,
	resolveQlearnStudentCertificateViewUrl,
} from "@/features/integration/lib/lms-certificate-download"
import {
	invalidateAuthProfileQuery,
	useLmsTrainingCertificateQuery,
	useSyncLmsCourseCompletionMutation,
} from "@/features/onboarding/api/lms-training.hooks"
import { isLmsOnboardingEnabled } from "@/features/onboarding/lib/lms-onboarding-enabled"
import { profilePath } from "@/features/profile/lib/profile-routes"
import { ClientTokenBalanceBanner } from "@/features/tokens/components/client-token-balance-banner"

function maintenanceNoticeCopy(window: MaintenanceWindow): string {
	const starts = format(new Date(window.startsAt), "PPp")
	const ends = format(new Date(window.endsAt), "PPp")
	const duration =
		window.durationMinutes >= 60
			? `${Math.floor(window.durationMinutes / 60)}h ${window.durationMinutes % 60}m`
			: `${window.durationMinutes}m`
	return `${starts} to ${ends} (${duration})`
}

function MaintenanceNoticesBanner({ notices }: { notices: MaintenanceWindow[] }) {
	if (notices.length === 0) return null
	return (
		<Card className="border-border shadow-sm">
			<CardHeader className="pb-3">
				<CardTitle className="text-base">Upcoming Maintenance Windows</CardTitle>
				<CardDescription>
					Scheduled platform maintenance. Some features may be unavailable during these windows.
				</CardDescription>
			</CardHeader>
			<CardContent className="space-y-3">
				{notices.map(notice => (
					<div key={notice.id} className="border-border rounded-md border p-3">
						<p className="text-sm font-semibold">{notice.title}</p>
						<p className="text-muted-foreground text-xs">{maintenanceNoticeCopy(notice)}</p>
						<p className="text-sm leading-relaxed">{notice.message}</p>
					</div>
				))}
			</CardContent>
		</Card>
	)
}

type HugeIcon = React.ComponentProps<typeof HugeiconsIcon>["icon"]

function roleDisplayLabel(role: UserProfile["role"]): string {
	switch (role) {
		case "enp":
			return "ENP"
		case "client":
			return "Principal"
		case "admin":
			return "Administrator"
		case "sub_org_admin":
			return "Organization admin"
		default:
			return "User"
	}
}

function roleIcon(role: UserProfile["role"]): HugeIcon {
	switch (role) {
		case "enp":
		case "admin":
		case "sub_org_admin":
			return UserShieldFreeIcons
		default:
			return UserCircleFreeIcons
	}
}

function onboardingCopy(step: UserProfile["onboardingStep"]): { title: string; subtitle: string } {
	if (step === "complete") {
		return { title: "Complete", subtitle: "All steps complete" }
	}
	if (step === "client_profile") {
		return { title: "Client profile", subtitle: "Add phone and optional organization details" }
	}
	if (step === "profile") {
		return { title: "Get started", subtitle: "Account setup" }
	}
	return { title: "In progress", subtitle: "Finish remaining onboarding steps" }
}

function kycCopy(status: UserProfile["identityStatus"]): { title: string; subtitle: string } {
	switch (status) {
		case "verified":
			return { title: "Verified", subtitle: "KYC complete" }
		case "pending":
			return { title: "In progress", subtitle: "Verification under review" }
		default:
			return { title: "Not done", subtitle: "Complete KYC verification" }
	}
}

function identityStatusLabel(status: UserProfile["identityStatus"]): string {
	switch (status) {
		case "verified":
			return "Verified"
		case "pending":
			return "Under review"
		case "rejected":
			return "Declined"
		case "expired":
			return "Expired"
		default:
			return "Not verified"
	}
}

function identityStatusTone(
	status: UserProfile["identityStatus"]
): "default" | "secondary" | "destructive" | "outline" {
	switch (status) {
		case "verified":
			return "default"
		case "pending":
			return "secondary"
		case "rejected":
		case "expired":
			return "destructive"
		default:
			return "outline"
	}
}

function identitySteps(profile: UserProfile) {
	const verified = profile.identityStatus === "verified"
	const pending = profile.identityStatus === "pending"
	return [
		{ label: "Liveness check", done: verified || pending },
		{ label: "Government ID upload", done: verified || pending },
		{ label: "Identity verification", done: verified },
	]
}

function certificationCopy(status: UserProfile["certificateStatus"]): {
	title: string
	subtitle: string
} {
	switch (status) {
		case "active":
			return { title: "ENP Certified", subtitle: "" }
		case "passed":
			return { title: "Exam passed", subtitle: "Finalize certificate" }
		default:
			return { title: "Not certified", subtitle: "Complete certification" }
	}
}

function certRefForTile(profile: UserProfile): string {
	if (profile.commissionNumber) return profile.commissionNumber
	return profile.id.replace(/-/g, "").toUpperCase().slice(-8)
}

function displayCertificateId(profile: UserProfile): string {
	if (profile.certificateId && !isLocallyGeneratedCertificateId(profile.certificateId)) {
		return profile.certificateId
	}
	try {
		const created = new Date(profile.createdAt)
		const d = format(created, "yyyyMMdd")
		const tail = profile.id.replace(/-/g, "").slice(0, 12).toUpperCase()
		return `QL-ENP-${d}-${tail}`
	} catch {
		return `QL-ENP-${profile.id.replace(/-/g, "").slice(0, 20).toUpperCase()}`
	}
}

function scCommissionBadge(profile: UserProfile): { label: string; hint: string } {
	if (profile.role !== "enp") {
		return { label: "—", hint: "ENP accounts only" }
	}
	if (profile.certificateStatus !== "active") {
		return { label: "—", hint: "Complete certification first" }
	}
	const validation = profile.commissionValidation
	if (validation?.blocked) {
		return {
			label: "Blocked",
			hint: validation.blockReason ?? "Commission not active for notarial acts",
		}
	}
	if (validation?.status === "expiring" && validation.warningTier !== null) {
		const days = validation.daysRemaining
		return {
			label: `${validation.warningTier}-day notice`,
			hint:
				days !== null
					? `Commission expires in ${days} day${days === 1 ? "" : "s"} — renew before expiry`
					: "Commission expiring soon — renew with the Supreme Court",
		}
	}
	if (!profile.commissionNumber || profile.onboardingStep !== "complete") {
		return { label: "Pending", hint: "Awaiting SC activation" }
	}
	return { label: "Active", hint: "Commission on file with the Supreme Court" }
}

type StatTone = "neutral" | "success" | "warning"

function CardTitleWithIcon({ icon, children }: { icon: HugeIcon; children: React.ReactNode }) {
	return (
		<div className="flex items-center gap-2.5">
			<span className="bg-muted text-muted-foreground inline-flex size-8 items-center justify-center rounded-md">
				<HugeiconsIcon icon={icon} className="size-4" strokeWidth={2} />
			</span>
			<CardTitle className="text-base">{children}</CardTitle>
		</div>
	)
}

function NotarizationServiceRow({
	href,
	external = false,
	icon,
	title,
	description,
}: {
	href: Route
	external?: boolean
	icon: HugeIcon
	title: string
	description: string
}) {
	return (
		<Link
			href={href}
			target={external ? "_blank" : undefined}
			rel={external ? "noopener noreferrer" : undefined}
			className="border-border/70 hover:border-primary/30 hover:bg-muted/40 group flex min-w-0 items-center gap-3 rounded-lg border p-3 transition-colors"
		>
			<span className="bg-primary/10 text-primary inline-flex size-9 shrink-0 items-center justify-center rounded-lg">
				<HugeiconsIcon icon={icon} className="size-[18px]" strokeWidth={2} />
			</span>
			<span className="min-w-0 flex-1">
				<span className="block text-sm leading-snug font-semibold break-words">{title}</span>
				<span className="text-muted-foreground text-xs leading-relaxed break-words">
					{description}
				</span>
			</span>
			<HugeiconsIcon
				icon={ArrowRight01FreeIcons}
				className="text-muted-foreground group-hover:text-primary size-4 shrink-0 transition-colors"
				strokeWidth={2}
			/>
		</Link>
	)
}

function commissionApplicationAction(application: EnpCommissionApplication | null): {
	href: Route
	label: string
	variant: "default" | "outline"
} {
	const fallbackHref = "/enp-commission-application" as Route
	if (!application) {
		return { href: fallbackHref, label: "Submit requirements", variant: "default" }
	}

	const lobbyPath = application.summaryHearing.lobbyPath?.trim()
	const outcomePath = application.summaryHearing.roomId
		? (`/commission-hearings/${application.summaryHearing.roomId}/notice` as Route)
		: null
	if (
		outcomePath &&
		(application.hearingStatus === "ended" ||
			application.status === "approved" ||
			application.status === "rejected")
	) {
		return {
			href: outcomePath,
			label: "View hearing outcome",
			variant: "default",
		}
	}
	if (application.status === "hearing_scheduled" && lobbyPath) {
		return {
			href: lobbyPath as Route,
			label: "Open hearing lobby",
			variant: "default",
		}
	}

	if (application.status === "rejected") {
		return { href: fallbackHref, label: "Review application", variant: "default" }
	}

	return { href: fallbackHref, label: "View submitted requirements", variant: "outline" }
}

function issuedLmsCertificate(
	data: LmsTrainingCertificate | undefined
): Extract<LmsTrainingCertificate, { issued: true }> | null {
	if (data?.issued !== true || !data.certificateNumber?.trim()) return null
	return data
}

function EnpDashboard({ profile }: { profile: UserProfile }) {
	const commissionAppsQ = useMyEnpCommissionApplicationsQuery()
	const latestCommissionApplication = commissionAppsQ.data?.[0] ?? null
	const latestCommissionHearing = latestCommissionApplication?.summaryHearing.scheduledAt
		? latestCommissionApplication.summaryHearing
		: commissionAppsQ.data?.find(app => app.summaryHearing.scheduledAt)?.summaryHearing
	const commissionAction = commissionApplicationAction(latestCommissionApplication)
	const queryClient = useQueryClient()
	const [certificateModalOpen, setCertificateModalOpen] = React.useState(false)
	const apptQ = useAppointmentsQuery({ page: 1, limit: 100 })
	const maintenanceQ = useMaintenanceNoticesQuery()
	const appointmentList = selectAppointmentList(apptQ.data)
	const documentTypeOverview = appointmentList?.documentTypeOverview
	const statusCounts = appointmentList?.statusCounts
	const appointments = appointmentList?.items ?? []
	const pendingCount = statusCounts?.pending ?? 0
	const activeAppointments = (statusCounts?.confirmed ?? 0) + (statusCounts?.in_session ?? 0)
	const pendingLabel =
		pendingCount === 0
			? "No pending requests"
			: `${pendingCount} pending request${pendingCount === 1 ? "" : "s"}`

	const ob = onboardingCopy(profile.onboardingStep)
	const kyc = kycCopy(profile.identityStatus)
	const cert = certificationCopy(profile.certificateStatus)
	const lmsEnabled = isLmsOnboardingEnabled(profile)
	const certified = profile.certificateStatus === "active"
	const qlearnCertQ = useLmsTrainingCertificateQuery(lmsEnabled)
	const syncFromQlearn = useSyncLmsCourseCompletionMutation()
	const qlearnCert = issuedLmsCertificate(qlearnCertQ.data as LmsTrainingCertificate | undefined)
	const hasQlearnCertificate = Boolean(qlearnCert)
	const qlearnViewUrl = lmsEnabled
		? resolveQlearnStudentCertificateViewUrl(qlearnCert?.verifyUrl)
		: null

	React.useEffect(() => {
		if (!lmsEnabled || !qlearnCert?.certificateNumber) return
		invalidateAuthProfileQuery(queryClient)
	}, [lmsEnabled, qlearnCert?.certificateNumber, queryClient])

	React.useEffect(() => {
		if (!lmsEnabled || syncFromQlearn.isPending) return
		// Always re-check QLearn (even when already certified) so certificate_id can reconcile.
		void syncFromQlearn.mutateAsync(undefined).then(() => {
			void qlearnCertQ.refetch()
		})
		// eslint-disable-next-line react-hooks/exhaustive-deps -- one-time sync when dashboard loads
	}, [lmsEnabled])
	const profileCertId =
		profile.certificateId && !isLocallyGeneratedCertificateId(profile.certificateId)
			? normalizeQlearnCertificateNumber(profile.certificateId)
			: null
	const resolvedCertNumber =
		qlearnCert?.certificateNumber ?? (isQlearnCertificateId(profileCertId) ? profileCertId : null)
	const certificatePdfUrl =
		qlearnCert?.downloadUrl ?? inferQlearnCertificatePdfUrl(resolvedCertNumber)
	const certId = lmsEnabled
		? (resolvedCertNumber ??
			(qlearnCertQ.isLoading || qlearnCertQ.isFetching
				? "Loading from QLearn…"
				: certified
					? "Certified — use View to load PDF from QLearn"
					: "Not issued by QLearn yet"))
		: displayCertificateId(profile)
	const certRef = certRefForTile(profile)
	const scTop = scCommissionBadge(profile)
	/** Match admin: session download proxy is the source of truth, not only the metadata query. */
	const canViewCertificate = lmsEnabled
		? hasQlearnCertificate ||
			isQlearnCertificateId(profileCertId) ||
			Boolean(certificatePdfUrl) ||
			certified
		: certified && isLmsCertificateDownloadAvailable(profileCertId ?? profile.certificateId)

	const certificateViewDisabled =
		qlearnCertQ.isLoading || qlearnCertQ.isFetching
			? !hasQlearnCertificate && !certified && !isQlearnCertificateId(profileCertId)
			: !canViewCertificate

	const onDownloadCertificate = () => {
		if (certificateViewDisabled) {
			toast.message("Certificate not ready", {
				description: "Finish the Final Quiz on QLearn, then click Refresh on this page.",
			})
			return
		}
		// Always use the session PDF proxy (same path admin uses for ENPs).
		void downloadLmsCertificate(certificatePdfUrl ?? qlearnCert?.downloadUrl)
	}

	const onRefreshQlearnCertificate = () => {
		void syncFromQlearn
			.mutateAsync(undefined)
			.then(() => {
				void qlearnCertQ.refetch()
				toast.success("Refreshed certificate from QLearn")
			})
			.catch((e: unknown) =>
				toast.error(e instanceof Error ? e.message : "Could not refresh from QLearn")
			)
	}

	const certSubtitle =
		profile.certificateStatus === "active" ? (
			<span className="text-foreground font-medium">ID: {certRef}</span>
		) : (
			cert.subtitle
		)

	const onboardingTone: StatTone = profile.onboardingStep === "complete" ? "success" : "warning"
	const certTone: StatTone =
		profile.certificateStatus === "active"
			? "success"
			: profile.certificateStatus === "passed"
				? "warning"
				: "neutral"
	const kycTone: StatTone =
		profile.identityStatus === "verified"
			? "success"
			: profile.identityStatus === "pending"
				? "warning"
				: "neutral"
	const scTone: StatTone =
		scTop.label === "Active" ? "success" : scTop.label === "Pending" ? "warning" : "neutral"

	return (
		<div className="space-y-8">
			<MaintenanceNoticesBanner
				notices={(maintenanceQ.data as MaintenanceWindow[] | undefined) ?? []}
			/>

			<IdentityVerificationBanner profile={profile} />

			<ClientTokenBalanceBanner role={profile.role} />

			{profile.commissionApplicationsModuleEnabled && latestCommissionHearing?.scheduledAt ? (
				<CommissionSummaryHearingNotice hearing={latestCommissionHearing} />
			) : null}

			{/* Activity statistics + account status */}
			<div className="space-y-8">
				{profile.role === "enp" ? (
					<EnpActivityBento
						appointmentsLoading={apptQ.isPending}
						documentTypeOverviewLoading={apptQ.isPending}
						appointmentStatusCounts={statusCounts}
						appointments={appointments}
						documentTypeOverview={documentTypeOverview}
						activeAppointments={activeAppointments}
						icons={{
							notarialActs: StampFreeIcons,
							thisMonth: Calendar03FreeIcons,
							pendingScSync: Refresh01FreeIcons,
							completedSessions: CheckmarkCircleFreeIcons,
							pendingRequests: CalendarUserFreeIcons,
							activeAppointments: Message01FreeIcons,
						}}
					/>
				) : null}

				{/* {profile.role === "enp" ? <EnpSessionUsageCard /> : null} */}

				<EnpAccountStatusBento
					onboarding={ob}
					certification={cert}
					kyc={kyc}
					scCommission={scTop}
					certSubtitle={certSubtitle}
					onboardingTone={onboardingTone}
					certTone={certTone}
					kycTone={kycTone}
					scTone={scTone}
					roleLabel={roleDisplayLabel(profile.role)}
					icons={{
						onboarding: TaskDoneFreeIcons,
						role: roleIcon(profile.role),
						certification: MedalFreeIcons,
						kyc: IdentityCardFreeIcons,
						scCommission: JusticeScaleFreeIcons,
					}}
				/>
			</div>

			{/* ENP profile completeness reminder for Supreme Court sync */}
			<EnpProfileReminder profile={profile} />

			{certified && profile.commissionApplicationsModuleEnabled ? (
				<Card className="border-border shadow-sm">
					<CardHeader className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
						<div className="space-y-1">
							<CardTitleWithIcon icon={CourtHouseFreeIcons}>
								Electronic Notarial Commission
							</CardTitleWithIcon>
							<CardDescription className="text-muted-foreground pl-[42px] text-sm leading-relaxed">
								Submit your personal qualifications, supporting documents, and undertakings to the
								Electronic Notary Administrator (ENA) for commission processing.
							</CardDescription>
						</div>
						<Link
							href={commissionAction.href}
							className={buttonVariants({
								variant: commissionAction.variant,
								className: "shrink-0",
							})}
						>
							{commissionAction.label}
						</Link>
					</CardHeader>
				</Card>
			) : null}

			<section className="space-y-3">
				<div className="grid gap-4 xl:grid-cols-3">
					<VizBentoTile
						fillHeight
						label={lmsEnabled ? "Your QLearn Certificate" : "Your Certificate"}
						icon={LicenseFreeIcons}
						className="min-h-[360px]"
					>
						<div className="flex h-full min-h-0 flex-col gap-4">
							<div className="bg-muted/40 border-border/60 rounded-md border px-3 py-2.5 font-mono text-sm break-all">
								{certId}
							</div>
							{qlearnCert ? (
								<p className="text-muted-foreground text-sm leading-relaxed">
									Issued {new Date(qlearnCert.issuedAt).toLocaleDateString()} ·{" "}
									{qlearnCert.certificateNumber}
								</p>
							) : lmsEnabled && !qlearnCertQ.isLoading && !qlearnCertQ.isFetching ? (
								<p className="text-muted-foreground text-sm leading-relaxed">
									{certified
										? "QLearn metadata is not cached yet. Click View to load the PDF, or Refresh to sync."
										: "Certificate not available yet. Finish the Final Quiz on QLearn, then click Refresh."}
								</p>
							) : lmsEnabled ? (
								<p className="text-muted-foreground text-sm leading-relaxed">
									Issued by QLearn after you pass the Final Quiz on{" "}
									<strong>Mastering Quanby Legal</strong>.
								</p>
							) : certified && !canViewCertificate ? (
								<p className="text-muted-foreground text-sm leading-relaxed">
									This is a reference ID only — there is no PDF to view for local{" "}
									<code className="text-xs">QL-ENP</code> certificates. Use QLearn for a
									downloadable certificate when LMS is enabled.
								</p>
							) : null}
							<div className="mt-auto grid gap-2">
								{canViewCertificate || lmsEnabled ? (
									<>
										<Button
											type="button"
											size="sm"
											disabled={certificateViewDisabled}
											onClick={() => {
												if (certificateViewDisabled) {
													toast.message("Certificate PDF not ready", {
														description: lmsEnabled
															? "Finish the Final Quiz on QLearn, then click Refresh."
															: "This certificate ID has no PDF attached.",
													})
													return
												}
												setCertificateModalOpen(true)
											}}
											className="w-full"
										>
											<HugeiconsIcon icon={ViewFreeIcons} className="mr-2 size-4" strokeWidth={2} />
											View
										</Button>
										<Button
											type="button"
											variant="outline"
											size="sm"
											disabled={certificateViewDisabled}
											onClick={onDownloadCertificate}
											className="w-full"
										>
											<HugeiconsIcon
												icon={Download04FreeIcons}
												className="mr-2 size-4"
												strokeWidth={2}
											/>
											Download
										</Button>
									</>
								) : (
									<p className="text-muted-foreground text-xs leading-relaxed">
										View / Download are unavailable until a QLearn certificate (<code>QLRN-…</code>)
										is issued.
									</p>
								)}
								{lmsEnabled || qlearnCert?.publicVerifyUrl ? (
									<div className="flex flex-wrap gap-2">
										{lmsEnabled ? (
											<Link
												href={resolveQlearnStudentCertificateViewUrl(qlearnCert?.verifyUrl)}
												target="_blank"
												rel="noopener noreferrer"
												className={buttonVariants({ variant: "outline", size: "sm" })}
											>
												QLearn
											</Link>
										) : null}
										{lmsEnabled ? (
											<Button
												type="button"
												variant="outline"
												size="sm"
												disabled={syncFromQlearn.isPending}
												onClick={onRefreshQlearnCertificate}
											>
												<HugeiconsIcon
													icon={Refresh01FreeIcons}
													className="mr-2 size-4"
													strokeWidth={2}
												/>
												{syncFromQlearn.isPending ? "Refreshing" : "Refresh"}
											</Button>
										) : null}
										{qlearnCert?.publicVerifyUrl ? (
											<Link
												href={qlearnCert.publicVerifyUrl}
												target="_blank"
												rel="noopener noreferrer"
												className={buttonVariants({ variant: "outline", size: "sm" })}
											>
												Verify
											</Link>
										) : null}
									</div>
								) : null}
							</div>
							<EnpCertificateViewModal
								open={certificateModalOpen}
								onOpenChange={setCertificateModalOpen}
								certificateId={certId}
								pdfDownloadUrl={certificatePdfUrl}
								viewOnQlearnUrl={qlearnViewUrl}
							/>
						</div>
					</VizBentoTile>

					<VizBentoTile
						fillHeight
						label="Identity verification"
						icon={Shield01FreeIcons}
						href={profilePath(profile.role, { focus: "kyc" })}
						className="min-h-[360px]"
					>
						<div className="flex h-full min-h-0 flex-col gap-4">
							<div className="flex flex-wrap items-center gap-2">
								<Badge variant={identityStatusTone(profile.identityStatus)}>
									{identityStatusLabel(profile.identityStatus)}
								</Badge>
								{profile.identityStatus === "verified" ? (
									<Badge variant="outline">
										{profile.identityVerificationValidityDays}-day reverification window
									</Badge>
								) : null}
							</div>
							<p className="text-muted-foreground text-sm leading-relaxed">
								{profile.identityStatus === "verified"
									? "Your identity is verified. You can perform electronic notarization and manage your ENP practice on qLegal."
									: "Complete liveness check and upload a valid government ID to unlock notarization and registry features."}
							</p>
							<ul className="divide-border/70 mt-auto divide-y rounded-lg border">
								{identitySteps(profile).map(step => (
									<li
										key={step.label}
										className="flex items-center justify-between gap-3 px-3 py-2.5 text-sm"
									>
										<span className="text-muted-foreground min-w-0 break-words">{step.label}</span>
										<span
											className={
												step.done
													? "shrink-0 font-medium text-emerald-600 dark:text-emerald-400"
													: "shrink-0 font-medium text-amber-600 dark:text-amber-400"
											}
										>
											{step.done ? "Complete" : "Pending"}
										</span>
									</li>
								))}
							</ul>
						</div>
					</VizBentoTile>

					<VizBentoTile
						fillHeight
						label="Notarization services"
						icon={StampFreeIcons}
						className="min-h-[360px]"
					>
						<div className="flex h-full min-h-0 flex-col gap-3">
							<NotarizationServiceRow
								href="/appointments"
								icon={CalendarUserFreeIcons}
								title="Manage appointments"
								description={pendingLabel}
							/>
							<NotarizationServiceRow
								href="/quicksign"
								icon={SignatureFreeIcons}
								title="QuickSign"
								description="Upload and send for signing in minutes."
							/>
							<NotarizationServiceRow
								href={verifyDocumentPageHref({}) as Route}
								external
								icon={SecurityCheckFreeIcons}
								title="Document verifier"
								description="Confirm a notarized PDF is authentic."
							/>
						</div>
					</VizBentoTile>
				</div>
			</section>
		</div>
	)
}

function ClientDashboard({ profile }: { profile: UserProfile }) {
	const apptQ = useAppointmentsQuery({ page: 1, limit: 100 })
	const maintenanceQ = useMaintenanceNoticesQuery()
	const appointmentList = selectAppointmentList(apptQ.data)
	const appointments = appointmentList?.items ?? []

	return (
		<div className="space-y-8">
			<MaintenanceNoticesBanner
				notices={(maintenanceQ.data as MaintenanceWindow[] | undefined) ?? []}
			/>

			<IdentityVerificationBanner profile={profile} />

			<ClientTokenBalanceBanner role={profile.role} />

			<ClientActivityBento
				profile={profile}
				appointments={appointments}
				appointmentStatusCounts={appointmentList?.statusCounts}
				savedPaymentCredit={appointmentList?.savedPaymentCredit}
				appointmentsLoading={apptQ.isPending}
			/>
		</div>
	)
}

function DashboardSkeleton() {
	const smallStats = Array.from({ length: 4 })
	const accountStats = Array.from({ length: 5 })
	const squareTiles = Array.from({ length: 3 })

	return (
		<div className="animate-in fade-in space-y-8 duration-500">
			<section className="space-y-3">
				<div className="text-muted-foreground flex items-center gap-2 text-sm font-semibold tracking-wide uppercase">
					<Skeleton className="size-4" />
					<Skeleton className="h-4 w-40" />
				</div>
				<div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
					{smallStats.map((_, i) => (
						<Card key={i} className="border-border shadow-sm">
							<CardHeader className="pb-2">
								<div className="flex items-start justify-between gap-3">
									<Skeleton className="h-3 w-24" />
									<Skeleton className="size-9 rounded-lg" />
								</div>
								<Skeleton className="h-8 w-20" />
							</CardHeader>
							<CardContent className="pt-0">
								<Skeleton className="h-4 w-3/4" />
							</CardContent>
						</Card>
					))}
				</div>
			</section>

			<section className="space-y-3">
				<div className="text-muted-foreground flex items-center gap-2 text-sm font-semibold tracking-wide uppercase">
					<Skeleton className="size-4" />
					<Skeleton className="h-4 w-36" />
				</div>
				<div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
					{accountStats.map((_, i) => (
						<Card key={i} className="border-border shadow-sm">
							<CardHeader className="pb-2">
								<div className="flex items-start justify-between gap-3">
									<Skeleton className="h-3 w-20" />
									<Skeleton className="size-9 rounded-lg" />
								</div>
								<Skeleton className="h-5 w-28" />
							</CardHeader>
							<CardContent className="pt-0">
								<Skeleton className="h-4 w-4/5" />
							</CardContent>
						</Card>
					))}
				</div>
			</section>

			<section className="space-y-3">
				<div className="grid gap-4 xl:grid-cols-3">
					{squareTiles.map((_, i) => (
						<Card
							key={i}
							className="border-border flex min-h-[250px] flex-col shadow-sm xl:aspect-[4/3]"
						>
							<CardHeader className="pb-0">
								<div className="flex items-center justify-between gap-3">
									<Skeleton className="h-3 w-36" />
									<Skeleton className="size-8 rounded-lg" />
								</div>
							</CardHeader>
							<CardContent className="flex min-h-0 flex-1 flex-col pt-3">
								<div className="flex min-h-0 flex-1 flex-col justify-end gap-3">
									<Skeleton className="h-8 w-20" />
									<Skeleton className="h-[150px] w-full rounded-xl" />
									<div className="flex gap-3">
										<Skeleton className="h-3 w-20" />
										<Skeleton className="h-3 w-16" />
										<Skeleton className="h-3 w-18" />
									</div>
								</div>
							</CardContent>
						</Card>
					))}
				</div>
			</section>

			<section className="space-y-3">
				<div className="grid gap-4 xl:grid-cols-3">
					<Card className="border-border flex min-h-[250px] flex-col shadow-sm xl:aspect-[4/3]">
						<CardHeader className="pb-0">
							<div className="flex items-center justify-between gap-3">
								<Skeleton className="h-3 w-32" />
								<Skeleton className="size-8 rounded-lg" />
							</div>
						</CardHeader>
						<CardContent className="flex min-h-0 flex-1 flex-col gap-4 pt-3">
							<Skeleton className="h-10 w-full rounded-md" />
							<Skeleton className="h-4 w-4/5" />
							<div className="mt-auto grid gap-2">
								<Skeleton className="h-8 w-full rounded-md" />
								<Skeleton className="h-8 w-full rounded-md" />
							</div>
						</CardContent>
					</Card>

					<Card className="border-border flex min-h-[250px] flex-col shadow-sm xl:aspect-[4/3]">
						<CardHeader className="pb-0">
							<div className="flex items-center justify-between gap-3">
								<Skeleton className="h-3 w-36" />
								<Skeleton className="size-8 rounded-lg" />
							</div>
						</CardHeader>
						<CardContent className="flex min-h-0 flex-1 flex-col gap-4 pt-3">
							<div className="flex gap-2">
								<Skeleton className="h-6 w-20 rounded-full" />
								<Skeleton className="h-6 w-28 rounded-full" />
							</div>
							<div className="space-y-2">
								<Skeleton className="h-4 w-full" />
								<Skeleton className="h-4 w-5/6" />
							</div>
							<div className="mt-auto divide-y rounded-lg border">
								{Array.from({ length: 3 }).map((_, i) => (
									<div key={i} className="flex items-center justify-between gap-3 px-3 py-2.5">
										<Skeleton className="h-4 w-32" />
										<Skeleton className="h-4 w-16" />
									</div>
								))}
							</div>
						</CardContent>
					</Card>

					<Card className="border-border flex min-h-[250px] flex-col shadow-sm xl:aspect-[4/3]">
						<CardHeader className="pb-0">
							<div className="flex items-center justify-between gap-3">
								<Skeleton className="h-3 w-32" />
								<Skeleton className="size-8 rounded-lg" />
							</div>
						</CardHeader>
						<CardContent className="flex min-h-0 flex-1 flex-col gap-3 pt-3">
							{Array.from({ length: 4 }).map((_, i) => (
								<div
									key={i}
									className="border-border/70 flex min-w-0 items-center gap-2.5 rounded-lg border p-2.5"
								>
									<Skeleton className="size-8 shrink-0 rounded-lg" />
									<div className="min-w-0 flex-1 space-y-1.5">
										<Skeleton className="h-4 w-28" />
										<Skeleton className="h-3 w-40 max-w-full" />
									</div>
									<Skeleton className="size-4 shrink-0" />
								</div>
							))}
						</CardContent>
					</Card>
				</div>
			</section>
		</div>
	)
}

export function DashboardContent({ initialProfile }: { initialProfile: UserProfile | null }) {
	const q = useAuthProfileMeQuery(initialProfile)

	if (q.isPending) {
		return <DashboardSkeleton />
	}
	if (q.isError || !q.data) {
		return (
			<Card className="border-border shadow-sm">
				<CardContent className="py-16">
					<ErrorState
						message="Could not load your profile. Sign in and try again."
						onRetry={() => void q.refetch()}
					/>
				</CardContent>
			</Card>
		)
	}

	const profile = q.data as UserProfile

	if (isAdminRole(profile.role)) {
		if (typeof window !== "undefined") window.location.replace("/admin")
		return null
	}

	if (profile.role === "enp") {
		return <EnpDashboard profile={profile} />
	}

	return <ClientDashboard profile={profile} />
}
