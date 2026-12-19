"use client"

import * as React from "react"
import type { Route } from "next"
import { useQueryClient } from "@tanstack/react-query"
import { format } from "date-fns"
import { toast } from "sonner"

import {
	type EnpCommissionApplication,
	type LmsTrainingCertificate,
	type MaintenanceWindow,
	type UserProfile,
} from "@repo/contracts"

import { brand } from "@/core/brand/brand"
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/core/components/ui/card"
import {
	selectAppointmentList,
	useAppointmentsQuery,
} from "@/features/appointments/api/appointments.hooks"
import { useAvailableDocumentsQuery } from "@/features/available-documents/api/available-documents.hooks"
import { useMaintenanceNoticesQuery } from "@/features/dashboard/api/dashboard.hooks"
import { useDocumentReviewRequestsQuery } from "@/features/document-review/api/document-review.hooks"
import { EnpCertificateViewModal } from "@/features/dashboard/components/enp-certificate-view-modal"
import { EnpDashboardHome } from "@/features/dashboard/components/enp-dashboard-home"
import { EnpProfileReminder } from "@/features/dashboard/components/enp-profile-reminder"
import { useMyEnpCommissionApplicationsQuery } from "@/features/enp-commission-application/api/enp-commission-application.hooks"
import { CommissionSummaryHearingNotice } from "@/features/enp-commission-application/components/commission-summary-hearing-notice"
import { EnpCommissionCertificateCard } from "@/features/enp-commission-certificate/components/enp-commission-certificate-card"
import { EnpCommissionRevokedNotice } from "@/features/enp-commission-certificate/components/enp-commission-revoked-notice"
import { EnpCommissionUploadedForYouNotice } from "@/features/enp-commission-certificate/components/enp-commission-uploaded-for-you-notice"
import {
	downloadLmsCertificate,
	inferQlearnCertificatePdfUrl,
	isLmsCertificateDownloadAvailable,
	isLocallyGeneratedCertificateId,
	isQlearnCertificateId,
	lmsCertificateDownloadHref,
	normalizeQlearnCertificateNumber,
	resolveQlearnStudentCertificateViewUrl,
} from "@/features/integration/lib/lms-certificate-download"
import {
	invalidateAuthProfileQuery,
	useLmsTrainingCertificateQuery,
	useSyncLmsCourseCompletionMutation,
} from "@/features/onboarding/api/lms-training.hooks"
import { isLmsOnboardingEnabled } from "@/features/onboarding/lib/lms-onboarding-enabled"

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
					Scheduled facility maintenance. Some features may be unavailable during this window.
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

function onboardingCopy(step: UserProfile["onboardingStep"]): { title: string; subtitle: string } {
	if (step === "complete") {
		return { title: "Complete", subtitle: "All steps complete" }
	}
	if (step === "client_profile") {
		return { title: "Client profile", subtitle: "Optional organization details" }
	}
	if (step === "profile") {
		return { title: "Get started", subtitle: "Account setup" }
	}
	return { title: "In progress", subtitle: "Finish remaining onboarding steps" }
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

function commissionApplicationAction(application: EnpCommissionApplication | null): {
	href: Route
	label: string
	variant: "default" | "outline"
} {
	const fallbackHref = "/enp-commission-application/apply" as Route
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

export function EnpDashboard({ profile }: { profile: UserProfile }) {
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
	const availableDocsQ = useAvailableDocumentsQuery()
	const reviewsQ = useDocumentReviewRequestsQuery()
	const appointmentList = selectAppointmentList(apptQ.data)
	const statusCounts = appointmentList?.statusCounts
	const appointments = appointmentList?.items ?? []
	const pendingCount = statusCounts?.pending ?? 0
	const activeAppointments = (statusCounts?.confirmed ?? 0) + (statusCounts?.in_session ?? 0)

	const ob = onboardingCopy(profile.onboardingStep)
	const cert = certificationCopy(profile.certificateStatus)
	const lmsEnabled = isLmsOnboardingEnabled(profile)
	const certified = profile.certificateStatus === "active"
	const qlearnCertQ = useLmsTrainingCertificateQuery(lmsEnabled)
	const syncFromQlearn = useSyncLmsCourseCompletionMutation()
	const qlearnCert = issuedLmsCertificate(qlearnCertQ.data as LmsTrainingCertificate | undefined)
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
					: qlearnCertQ.isError
						? "QLearn metadata unavailable — try View or Refresh"
						: "Not issued by QLearn yet"))
		: displayCertificateId(profile)
	const scTop = scCommissionBadge(profile)
	/**
	 * Match admin users table: always offer View via the session PDF proxy when LMS is on.
	 * Metadata (`issued`) is a cache hint — admin does not require it either.
	 */
	const canViewCertificate = lmsEnabled
		? true
		: certified && isLmsCertificateDownloadAvailable(profileCertId ?? profile.certificateId)

	const certificateViewDisabled = lmsEnabled ? false : !canViewCertificate

	const onDownloadCertificate = () => {
		if (certificateViewDisabled) {
			toast.message("Certificate not ready", {
				description: "Finish the Final Quiz on QLearn, then click Refresh on this page.",
			})
			return
		}
		// Always use the session PDF proxy (same backend path admin uses for ENPs).
		void downloadLmsCertificate(null)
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

	const availableDocumentsCount = (availableDocsQ.data ?? []).length
	const pendingTransactionsCount = (reviewsQ.data ?? []).filter(
		review =>
			review.enpId === profile.id &&
			review.status === "awaiting_enp_approval"
	).length
	const upcomingCount =
		(statusCounts?.pending ?? 0) +
		(statusCounts?.quote_sent ?? 0) +
		(statusCounts?.confirmed ?? 0) +
		(statusCounts?.in_session ?? 0)
	const completedCount = statusCounts?.ended ?? 0
	const appointmentTotal = statusCounts?.all ?? appointments.length
	const quotedTotal = appointments
		.filter(
			appointment =>
				typeof appointment.quoteTotalPhp === "number" &&
				appointment.quoteTotalPhp > 0 &&
				appointment.status !== "cancelled" &&
				appointment.status !== "declined"
		)
		.reduce((sum, appointment) => sum + (appointment.quoteTotalPhp ?? 0), 0)
	const certificateHint = qlearnCert
		? `Issued ${new Date(qlearnCert.issuedAt).toLocaleDateString()} · ${qlearnCert.certificateNumber}`
		: lmsEnabled && !qlearnCertQ.isLoading && !qlearnCertQ.isFetching
			? certified || qlearnCertQ.isError
				? "Click View to load the PDF from QLearn, or Refresh to sync."
				: "Finish the Final Quiz on QLearn, then click Refresh."
			: lmsEnabled
				? `Issued by QLearn after you pass the Final Quiz on Mastering ${brand.shortName}.`
				: certified && !canViewCertificate
					? "This is a reference ID only. A local QL-ENP certificate has no PDF to view."
					: "Your certificate details appear here once they are issued."

	return (
		<div className="space-y-8">
			<EnpCommissionRevokedNotice profile={profile} placement="dashboard" />
			<EnpCommissionUploadedForYouNotice profile={profile} />

			<MaintenanceNoticesBanner
				notices={(maintenanceQ.data as MaintenanceWindow[] | undefined) ?? []}
			/>

			{!profile.enpCommissionCertificate?.fileObjectId &&
			profile.accountRoleBadge !== "enp" &&
			profile.role !== "enp" &&
			profile.enpCommissionCertificate?.status !== "approved" ? (
				<EnpCommissionCertificateCard profile={profile} />
			) : null}

			{profile.commissionApplicationsModuleEnabled && latestCommissionHearing?.scheduledAt ? (
				<CommissionSummaryHearingNotice hearing={latestCommissionHearing} />
			) : null}

			<EnpDashboardHome
				profile={profile}
				appointments={appointments}
				appointmentsLoading={apptQ.isPending}
				pendingCount={pendingCount}
				availableDocumentsCount={availableDocumentsCount}
				pendingTransactionsCount={pendingTransactionsCount}
				activeCount={activeAppointments}
				upcomingCount={upcomingCount}
				completedCount={completedCount}
				appointmentTotal={appointmentTotal}
				quotedTotal={quotedTotal}
				certificationLabel={cert.title}
				onboardingLabel={ob.title}
				scLabel={scTop.label}
				scHint={scTop.hint}
				certId={certId}
				certified={certified}
				certificateHint={certificateHint}
				canViewCertificate={canViewCertificate}
				certificateViewDisabled={certificateViewDisabled}
				onViewCertificate={() => {
					if (certificateViewDisabled) {
						toast.message("Certificate PDF not ready", {
							description: "This certificate ID has no PDF attached.",
						})
						return
					}
					setCertificateModalOpen(true)
				}}
				onDownloadCertificate={onDownloadCertificate}
				onRefreshCertificate={onRefreshQlearnCertificate}
				refreshing={syncFromQlearn.isPending}
				courseHref={qlearnViewUrl}
				verifyHref={qlearnCert?.publicVerifyUrl ?? null}
				commissionHref={commissionAction.href}
				commissionLabel={commissionAction.label}
				showCommission={certified && profile.commissionApplicationsModuleEnabled}
			/>

			<EnpCertificateViewModal
				open={certificateModalOpen}
				onOpenChange={setCertificateModalOpen}
				certificateId={certId}
				pdfDownloadUrl={certificatePdfUrl}
				proxyDownloadHref={lmsCertificateDownloadHref(true)}
				viewOnQlearnUrl={qlearnViewUrl}
			/>

			<EnpProfileReminder profile={profile} />
		</div>
	)
}
