"use client"

import * as React from "react"
import Link from "next/link"
import {
	Copy01FreeIcons,
	Download04FreeIcons,
	Refresh01FreeIcons,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { format } from "date-fns"
import { toast } from "sonner"

import type { Appointment, UserProfile } from "@repo/contracts"

import { ErrorState, LoadingState } from "@/core/components/shared-states"
import { Avatar, AvatarFallback, AvatarImage } from "@/core/components/ui/avatar"
import { Badge } from "@/core/components/ui/badge"
import { Button, buttonVariants } from "@/core/components/ui/button"
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/core/components/ui/card"
import { getInitials } from "@/core/lib/utils"
import { useAppointmentsQuery } from "@/features/appointments/api/appointments.hooks"
import { useAuthProfileMeQuery } from "@/features/dashboard/api/dashboard.hooks"
import { BecomeEnpCard } from "@/features/dashboard/components/become-enp-card"

const SC_EFILING_URL = "https://efiling.sc.judiciary.gov.ph"

function roleDisplayLabel(role: UserProfile["role"]): string {
	switch (role) {
		case "enp":
			return "Attorney / ENP"
		case "client":
			return "Client"
		case "admin":
			return "Administrator"
		case "sub_org_admin":
			return "Organization admin"
		default:
			return "User"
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
	if (profile.certificateId) return profile.certificateId
	try {
		const created =
			profile.createdAt instanceof Date ? profile.createdAt : new Date(profile.createdAt)
		const d = format(created, "yyyyMMdd")
		const tail = profile.id.replace(/-/g, "").slice(0, 12).toUpperCase()
		return `QL-ENP-${d}-${tail}`
	} catch {
		return `QL-ENP-${profile.id.replace(/-/g, "").slice(0, 20).toUpperCase()}`
	}
}

function identityKycRows(profile: UserProfile): {
	liveness: string
	idUpload: string
	expiry: string
} {
	if (profile.identityStatus === "verified") {
		return {
			liveness: "Complete",
			idUpload: "Complete",
			expiry: `${profile.identityVerificationValidityDays}-day reverification window`,
		}
	}
	return { liveness: "Pending", idUpload: "Pending", expiry: "—" }
}

function scCommissionBadge(profile: UserProfile): { label: string; hint: string } {
	if (profile.role !== "enp") {
		return { label: "—", hint: "ENP accounts only" }
	}
	if (profile.certificateStatus !== "active") {
		return { label: "—", hint: "Complete certification first" }
	}
	if (!profile.commissionNumber || profile.onboardingStep !== "complete") {
		return { label: "Pending", hint: "Awaiting SC activation" }
	}
	return { label: "Active", hint: "Commission on file with the Supreme Court" }
}

function scCommissionDetail(profile: UserProfile): {
	headline: string
	body: string
	showChecklist: boolean
	showPendingActions: boolean
} | null {
	if (profile.role !== "enp" || profile.certificateStatus !== "active") {
		return null
	}
	const badge = scCommissionBadge(profile)
	if (badge.label === "Active") {
		return {
			headline: "Commission active",
			body: "Your Electronic Notary Public commission is on file. You may proceed with notarization services according to Supreme Court rules.",
			showChecklist: false,
			showPendingActions: false,
		}
	}
	return {
		headline: "Pending SC Activation",
		body: "Your ENP commission must be activated by the Supreme Court before you can legally practice as an Electronic Notary Public.",
		showChecklist: true,
		showPendingActions: true,
	}
}

function StatCard({
	label,
	title,
	subtitle,
	children,
}: {
	label: string
	title: string
	subtitle: string
	children?: React.ReactNode
}) {
	return (
		<Card className="border-border shadow-sm">
			<CardHeader className="pb-2">
				<p className="text-muted-foreground text-[11px] font-semibold tracking-wide uppercase">
					{label}
				</p>
				<p className="text-foreground text-base leading-snug font-semibold">{title}</p>
			</CardHeader>
			<CardContent className="text-muted-foreground pt-0 text-sm leading-relaxed">
				{children ?? subtitle}
			</CardContent>
		</Card>
	)
}

function EnpDashboard({ profile }: { profile: UserProfile }) {
	const apptQ = useAppointmentsQuery()
	const pendingAppointments = React.useMemo(() => {
		const rows = apptQ.data
		if (!Array.isArray(rows)) return []
		return (rows as Appointment[]).filter(a => a.status === "pending")
	}, [apptQ.data])
	const pendingLabel =
		pendingAppointments.length === 0
			? "No pending requests"
			: `${pendingAppointments.length} pending request${pendingAppointments.length === 1 ? "" : "s"}`

	const ob = onboardingCopy(profile.onboardingStep)
	const kyc = kycCopy(profile.identityStatus)
	const cert = certificationCopy(profile.certificateStatus)
	const certId = displayCertificateId(profile)
	const certified = profile.certificateStatus === "active"
	const certRef = certRefForTile(profile)
	const scTop = scCommissionBadge(profile)
	const scDetail = scCommissionDetail(profile)
	const idRows = identityKycRows(profile)

	const copyId = async () => {
		try {
			await navigator.clipboard.writeText(certId)
			toast.success("Certificate ID copied")
		} catch {
			toast.error("Could not copy to clipboard")
		}
	}

	const certSubtitle =
		profile.certificateStatus === "active" ? (
			<>
				<span className="text-foreground font-medium">ID: {certRef}</span>
			</>
		) : (
			cert.subtitle
		)

	return (
		<div className="space-y-8">
			{/* Profile */}
			<Card className="border-border shadow-sm">
				<CardContent className="flex flex-col gap-4 p-6 sm:flex-row sm:items-center sm:gap-8">
					<Avatar className="border-border size-20 border sm:size-24">
						{profile.avatarUrl ? <AvatarImage src={profile.avatarUrl} alt="" /> : null}
						<AvatarFallback className="text-lg font-medium">
							{getInitials(profile.name)}
						</AvatarFallback>
					</Avatar>
					<div className="min-w-0 flex-1 space-y-3">
						<div>
							<h1 className="text-2xl font-semibold tracking-tight">{profile.name}</h1>
							<p className="text-muted-foreground mt-1 text-sm">{profile.email}</p>
						</div>
						<div className="flex flex-wrap gap-2">
							<Badge variant="secondary" className="font-normal">
								{roleDisplayLabel(profile.role)}
							</Badge>
							{certified ? (
								<Badge variant="default" className="font-normal">
									ENP Certified
								</Badge>
							) : null}
						</div>
					</div>
				</CardContent>
			</Card>

			{/* Status tiles — onboarding through SC commission */}
			<div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
				<StatCard label="Onboarding" title={ob.title} subtitle={ob.subtitle} />
				<StatCard
					label="Account Role"
					title={roleDisplayLabel(profile.role)}
					subtitle="Platform access level"
				/>
				<StatCard label="Certification" title={cert.title} subtitle={cert.subtitle}>
					{certSubtitle}
				</StatCard>
				<StatCard label="KYC Status" title={kyc.title} subtitle={kyc.subtitle} />
				<StatCard label="SC Commission" title={scTop.label} subtitle={scTop.hint} />
			</div>

			{/* Certificate */}
			<Card className="border-border shadow-sm">
				<CardHeader>
					<CardTitle className="text-base">Your Certificate</CardTitle>
				</CardHeader>
				<CardContent className="space-y-4">
					<p className="font-mono text-sm leading-relaxed break-all">{certId}</p>
					<div className="flex flex-wrap gap-2">
						<Button
							type="button"
							size="lg"
							disabled={!certified}
							onClick={() =>
								toast.message("Certificate PDF", {
									description: "Download will be available from your certification record.",
								})
							}
						>
							<HugeiconsIcon icon={Download04FreeIcons} className="mr-2 size-4" strokeWidth={2} />
							Download Certificate
						</Button>
						<Button type="button" variant="outline" size="lg" onClick={copyId}>
							<HugeiconsIcon icon={Copy01FreeIcons} className="mr-2 size-4" strokeWidth={2} />
							Copy Certificate ID
						</Button>
						<Button
							type="button"
							variant="outline"
							size="lg"
							onClick={() =>
								toast.message("Regenerate certificate", {
									description: "Contact support if you need a certificate re-issued.",
								})
							}
						>
							<HugeiconsIcon icon={Refresh01FreeIcons} className="mr-2 size-4" strokeWidth={2} />
							Regenerate Certificate
						</Button>
					</div>
				</CardContent>
			</Card>

			{/* Identity Verification */}
			<Card className="border-border shadow-sm">
				<CardHeader className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
					<div>
						<CardTitle className="text-base">Identity Verification</CardTitle>
					</div>
					<Link
						href="/profile?focus=kyc"
						className={buttonVariants({ variant: "outline", size: "sm" })}
					>
						Redo KYC Verification
					</Link>
				</CardHeader>
				<CardContent>
					<dl className="divide-border divide-y">
						<div className="flex items-center justify-between gap-4 py-3 first:pt-0">
							<dt className="text-muted-foreground text-sm">Liveness Check</dt>
							<dd className="text-sm font-medium">{idRows.liveness}</dd>
						</div>
						<div className="flex items-center justify-between gap-4 py-3">
							<dt className="text-muted-foreground text-sm">ID Upload</dt>
							<dd className="text-sm font-medium">{idRows.idUpload}</dd>
						</div>
						<div className="flex items-center justify-between gap-4 py-3 last:pb-0">
							<dt className="text-muted-foreground text-sm">KYC Expiry</dt>
							<dd className="text-sm font-medium">{idRows.expiry}</dd>
						</div>
					</dl>
				</CardContent>
			</Card>

			{/* SC Commission Status (detail) — certified ENPs only */}
			{scDetail ? (
				<Card className="border-border shadow-sm">
					<CardHeader>
						<CardTitle className="text-base">SC Commission Status</CardTitle>
						<CardDescription className="text-foreground text-base font-semibold">
							{scDetail.headline}
						</CardDescription>
					</CardHeader>
					<CardContent className="space-y-4">
						<p className="text-muted-foreground text-sm leading-relaxed">{scDetail.body}</p>
						{scDetail.showChecklist ? (
							<div>
								<p className="mb-2 text-sm font-medium">Required steps after certification:</p>
								<ul className="text-muted-foreground list-inside list-disc space-y-1 text-sm leading-relaxed">
									<li>
										Print your ENP certificate and submit it to the Supreme Court of the Philippines
									</li>
									<li>
										Complete the SC e-filing at{" "}
										<a
											href={SC_EFILING_URL}
											target="_blank"
											rel="noopener noreferrer"
											className="text-primary font-medium underline underline-offset-2"
										>
											efiling.sc.judiciary.gov.ph
										</a>
									</li>
									<li>Wait for SC to add you to the national ENP registry</li>
									<li>Commission status will be updated once SC activates your account</li>
								</ul>
							</div>
						) : null}
						{scDetail.showPendingActions ? (
							<div className="flex flex-wrap gap-2 pt-2">
								<a
									href={SC_EFILING_URL}
									target="_blank"
									rel="noopener noreferrer"
									className={buttonVariants({ size: "default" })}
								>
									Go to SC e-Filing Portal
								</a>
								<Button
									type="button"
									variant="outline"
									disabled={!certified}
									onClick={() =>
										toast.message("Certificate for SC", {
											description: "Use Download Certificate above for your submission package.",
										})
									}
								>
									Download Certificate for SC Submission
								</Button>
							</div>
						) : null}
					</CardContent>
				</Card>
			) : null}

			{/* Notarization Services */}
			<section className="space-y-3">
				<h2 className="text-muted-foreground text-sm font-semibold tracking-wide uppercase">
					Notarization Services
				</h2>
				<div className="grid gap-4 md:grid-cols-2">
					<Card className="border-border shadow-sm">
						<CardHeader>
							<CardTitle className="text-base">Manage Appointments</CardTitle>
							<CardDescription>{pendingLabel}</CardDescription>
						</CardHeader>
						<CardContent>
							<Link href="/appointments" className={buttonVariants({ variant: "outline" })}>
								Manage Requests
							</Link>
						</CardContent>
					</Card>
					<Card className="border-border shadow-sm">
						<CardHeader>
							<CardTitle className="text-base">QuickSign</CardTitle>
							<CardDescription className="text-muted-foreground leading-relaxed">
								Upload, plot, and send for signing in minutes — no live meeting required.
							</CardDescription>
						</CardHeader>
						<CardContent>
							<Link href="/quicksign" className={buttonVariants()}>
								Start QuickSign
							</Link>
						</CardContent>
					</Card>
				</div>
			</section>
		</div>
	)
}

function ClientDashboard({ profile }: { profile: UserProfile }) {
	const kyc = kycCopy(profile.identityStatus)
	const idRows = identityKycRows(profile)
	return (
		<div className="space-y-8">
			<Card className="border-border shadow-sm">
				<CardContent className="flex flex-col gap-4 p-6 sm:flex-row sm:items-center">
					<Avatar className="border-border size-20 border">
						{profile.avatarUrl ? <AvatarImage src={profile.avatarUrl} alt="" /> : null}
						<AvatarFallback>{getInitials(profile.name)}</AvatarFallback>
					</Avatar>
					<div>
						<h1 className="text-2xl font-semibold">{profile.name}</h1>
						<p className="text-muted-foreground mt-1 text-sm">{profile.email}</p>
						<Badge className="mt-3" variant="secondary">
							{roleDisplayLabel(profile.role)}
						</Badge>
					</div>
				</CardContent>
			</Card>
			<BecomeEnpCard profile={profile} />
			<div className="grid gap-4 sm:grid-cols-2">
				<StatCard label="KYC Status" title={kyc.title} subtitle={kyc.subtitle} />
				<StatCard
					label="Account"
					title="Client"
					subtitle="Book notaries and manage appointments from the dashboard"
				/>
			</div>
			<Card className="border-border shadow-sm">
				<CardHeader className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
					<div>
						<CardTitle className="text-base">Identity verification</CardTitle>
						<CardDescription className="text-muted-foreground mt-1 text-sm leading-relaxed">
							Required for secure bookings and messaging. Manage verification from your profile.
						</CardDescription>
					</div>
					<Link
						href="/profile?focus=kyc"
						className={buttonVariants({ variant: "outline", size: "sm" })}
					>
						Open KYC in profile
					</Link>
				</CardHeader>
				<CardContent>
					<dl className="divide-border divide-y">
						<div className="flex items-center justify-between gap-4 py-3 first:pt-0">
							<dt className="text-muted-foreground text-sm">Liveness check</dt>
							<dd className="text-sm font-medium">{idRows.liveness}</dd>
						</div>
						<div className="flex items-center justify-between gap-4 py-3">
							<dt className="text-muted-foreground text-sm">ID upload</dt>
							<dd className="text-sm font-medium">{idRows.idUpload}</dd>
						</div>
						<div className="flex items-center justify-between gap-4 py-3 last:pb-0">
							<dt className="text-muted-foreground text-sm">KYC expiry</dt>
							<dd className="text-sm font-medium">{idRows.expiry}</dd>
						</div>
					</dl>
				</CardContent>
			</Card>
			<Card className="border-border shadow-sm">
				<CardHeader>
					<CardTitle className="text-base">Quick links</CardTitle>
				</CardHeader>
				<CardContent className="flex flex-wrap gap-2">
					<Link href="/appointments" className={buttonVariants({ size: "sm" })}>
						Appointments
					</Link>
					<Link href="/messages" className={buttonVariants({ variant: "outline", size: "sm" })}>
						Messages
					</Link>
					<Link href="/profile" className={buttonVariants({ variant: "outline", size: "sm" })}>
						Profile
					</Link>
				</CardContent>
			</Card>
		</div>
	)
}

export function DashboardContent({ initialProfile }: { initialProfile: UserProfile | null }) {
	const q = useAuthProfileMeQuery(initialProfile)

	if (q.isPending) {
		return (
			<Card className="border-border shadow-sm">
				<CardContent className="py-16">
					<LoadingState message="Loading dashboard…" />
				</CardContent>
			</Card>
		)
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

	if (profile.role === "enp" || profile.role === "admin" || profile.role === "sub_org_admin") {
		return <EnpDashboard profile={profile} />
	}

	return <ClientDashboard profile={profile} />
}
