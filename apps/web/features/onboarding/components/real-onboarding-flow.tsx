"use client"

import * as React from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"

import type { UserProfile } from "@repo/contracts"
import { toast } from "sonner"

import { Button, buttonVariants } from "@/core/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/core/components/ui/card"
import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
import { ErrorState, LoadingState } from "@/core/components/shared-states"
import { cn } from "@/core/lib/utils"

import { useAuthProfileMeQuery } from "@/features/dashboard/api/dashboard.hooks"
import { useHyperVergeSdk } from "@/features/kyc/hooks/use-hyperverge-sdk"
import { identityExpiryRenewalDescription } from "@/features/kyc/lib/identity-reverification-copy"
import {
	useBootstrapRoleMutation,
	useUpdateAuthProfileMutation,
} from "@/features/onboarding/api/profile-onboarding.hooks"
import {
	useSkipEnpKycMutation,
} from "@/features/onboarding/api/onboarding.hooks"
import { CertificationCourseStep } from "@/features/onboarding/components/certification-course-step"
import { EnpCertExamStep } from "@/features/onboarding/components/enp-cert-exam-step"
import { EnpProfessionalProfileStep } from "@/features/onboarding/components/enp-professional-profile-step"
import { HorizontalStepper } from "@/features/onboarding/components/horizontal-stepper"
import {
	onboardingCurrentHeadline,
	onboardingCurrentSupportingCopy,
	resolveOnboardingStepper,
} from "@/features/onboarding/lib/onboarding-step-labels"

function OnboardingFrame({
	profile,
	children,
}: {
	profile: UserProfile
	children: React.ReactNode
}) {
	if (profile.onboardingStep === "complete") {
		return <div className="mx-auto w-full max-w-2xl md:max-w-3xl">{children}</div>
	}

	const { steps, currentIndex, stepCountLabel } = resolveOnboardingStepper(profile)
	const headline = onboardingCurrentHeadline(profile.onboardingStep, profile.role)
	const supporting = onboardingCurrentSupportingCopy(profile.onboardingStep, profile.role)

	return (
		<div className="mx-auto w-full max-w-2xl space-y-10 md:max-w-3xl">
			<div className="space-y-6">
				<div className="space-y-3 text-center">
					<p className="text-muted-foreground text-[11px] font-semibold uppercase tracking-[0.14em]">
						{stepCountLabel}
					</p>
					<h2 className="text-foreground text-2xl font-semibold tracking-tight md:text-3xl">{headline}</h2>
					{supporting ? (
						<p className="text-muted-foreground mx-auto max-w-lg text-pretty text-sm leading-relaxed">
							{supporting}
						</p>
					) : null}
				</div>
				<HorizontalStepper
					steps={steps}
					currentIndex={currentIndex}
					className="px-1 sm:px-4"
				/>
			</div>
			{children}
		</div>
	)
}

function ClientComplete() {
	const router = useRouter()
	return (
		<Card className="w-full border-border/80 shadow-md">
			<CardHeader className="space-y-1 pb-2 text-center sm:text-left">
				<CardTitle className="text-xl md:text-2xl">Welcome to qLegal</CardTitle>
				<CardDescription className="text-base leading-relaxed">
					Your client profile is ready. Book a certified notary, send messages, and manage documents from the
					dashboard.
				</CardDescription>
			</CardHeader>
			<CardContent className="flex flex-col gap-3 pt-2 sm:flex-row sm:flex-wrap">
				<Button type="button" size="lg" className="min-h-11" onClick={() => router.push("/dashboard")}>
					Go to dashboard
				</Button>
				<Link href="/find-notary" className={buttonVariants({ variant: "secondary", size: "lg" })}>
					Find a notary
				</Link>
				<Link href="/profile" className={buttonVariants({ variant: "outline", size: "lg" })}>
					Edit profile
				</Link>
			</CardContent>
		</Card>
	)
}

function EnpOnboardingComplete() {
	const router = useRouter()
	return (
		<Card className="w-full border-border/80 shadow-md">
			<CardHeader className="space-y-1 pb-2 text-center sm:text-left">
				<CardTitle className="text-xl md:text-2xl">ENP setup complete</CardTitle>
				<CardDescription className="text-base leading-relaxed">
					Compliance steps are on file. Use the dashboard for appointments, QuickSign, certification, and
					registry.
				</CardDescription>
			</CardHeader>
			<CardContent className="space-y-3 pt-2">
				<p className="text-muted-foreground text-sm leading-relaxed">
					Reminder: add or update your commission details in Profile so bookings and registry records stay
					accurate.
				</p>
				<div className="flex flex-wrap gap-3">
				<Button type="button" size="lg" className="min-h-11" onClick={() => router.push("/dashboard")}>
					Go to dashboard
				</Button>
				<Link href="/profile" className={buttonVariants({ variant: "outline", size: "lg" })}>
					Profile
				</Link>
				</div>
			</CardContent>
		</Card>
	)
}

function RoleBootstrapPanel() {
	const bootstrap = useBootstrapRoleMutation()
	const [err, setErr] = React.useState<string | null>(null)

	return (
		<Card className="w-full border-border/80 shadow-md">
			<CardContent className="space-y-6 p-6 sm:p-8">
				<p className="text-muted-foreground text-center text-sm sm:text-left">
					This choice creates your workspace and only runs once for this account.
				</p>
				<div className="grid gap-4 sm:grid-cols-2">
					{(
						[
							{
								role: "enp" as const,
								title: "Attorney / ENP",
								body: "For lawyers performing electronic notarization: identity check, certification exam, then commission on file before directory listing.",
							},
							{
								role: "client" as const,
								title: "Client",
								body: "Book certified notaries, share documents, and track appointments. You’ll add a phone number next.",
							},
						] as const
					).map(opt => (
						<button
							key={opt.role}
							type="button"
							disabled={bootstrap.isPending}
							onClick={() => {
								setErr(null)
								void bootstrap.mutateAsync({ role: opt.role }).catch(e => {
									const msg =
										e &&
										typeof e === "object" &&
										"message" in e &&
										typeof (e as { message: unknown }).message === "string"
											? (e as { message: string }).message
											: "Could not create your workspace. Try again."
									setErr(msg)
								})
							}}
							className={cn(
								"flex min-h-[140px] flex-col gap-2 rounded-xl border-2 border-transparent bg-muted/30 p-5 text-left transition-all",
								"hover:border-primary/35 hover:bg-muted/45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
								"disabled:pointer-events-none disabled:opacity-55"
							)}
						>
							<span className="text-base font-semibold">{opt.title}</span>
							<span className="text-muted-foreground text-sm leading-relaxed">{opt.body}</span>
						</button>
					))}
				</div>
				{bootstrap.isPending && (
					<p className="text-muted-foreground text-center text-sm">Creating your workspace…</p>
				)}
				{err && (
					<p className="text-destructive bg-destructive/10 rounded-lg px-3 py-2 text-center text-sm">
						{err}
					</p>
				)}
				<p className="text-muted-foreground text-center text-xs">
					Wrong account?{" "}
					<Link href="/login" className="text-primary font-medium underline-offset-4 hover:underline">
						Sign out and try again
					</Link>
				</p>
			</CardContent>
		</Card>
	)
}

function ClientIntakeForm({ profile }: { profile: UserProfile }) {
	const update = useUpdateAuthProfileMutation()
	const [phone, setPhone] = React.useState(profile.phone ?? "")
	const [organization, setOrganization] = React.useState(profile.organization ?? "")
	const [position, setPosition] = React.useState(profile.position ?? "")
	const [localErr, setLocalErr] = React.useState<string | null>(null)

	React.useEffect(() => {
		setPhone(profile.phone ?? "")
		setOrganization(profile.organization ?? "")
		setPosition(profile.position ?? "")
	}, [profile.phone, profile.organization, profile.position])

	return (
		<Card className="w-full border-border/80 shadow-md">
			<CardContent className="space-y-6 p-6 sm:p-8">
				<div className="grid gap-5 sm:gap-6">
					<div className="space-y-2">
						<Label htmlFor="onb-phone" className="text-sm font-medium">
							Mobile / phone <span className="text-destructive">*</span>
						</Label>
						<Input
							id="onb-phone"
							value={phone}
							onChange={e => setPhone(e.target.value)}
							placeholder="+63 9XX XXX XXXX"
							autoComplete="tel"
							className="h-11 text-base"
						/>
					</div>
					<div className="space-y-2">
						<Label htmlFor="onb-org" className="text-sm font-medium">
							Organization <span className="text-muted-foreground font-normal">(optional)</span>
						</Label>
						<Input
							id="onb-org"
							value={organization}
							onChange={e => setOrganization(e.target.value)}
							placeholder="Company or firm"
							className="h-11"
						/>
					</div>
					<div className="space-y-2">
						<Label htmlFor="onb-position" className="text-sm font-medium">
							Position / title <span className="text-muted-foreground font-normal">(optional)</span>
						</Label>
						<Input
							id="onb-position"
							value={position}
							onChange={e => setPosition(e.target.value)}
							placeholder="e.g. Manager"
							className="h-11"
						/>
					</div>
				</div>
				{localErr && <p className="text-destructive text-sm">{localErr}</p>}
				{update.isError && (
					<p className="text-destructive text-sm">Could not save. Check your connection and try again.</p>
				)}
				<Button
					type="button"
					size="lg"
					className="min-h-11 w-full sm:w-auto"
					disabled={update.isPending}
					onClick={() => {
						const trimmed = phone.trim()
						if (!trimmed) {
							setLocalErr("Please enter a phone number.")
							return
						}
						setLocalErr(null)
						void update
							.mutateAsync({
								phone: trimmed,
								organization: organization.trim() || undefined,
								position: position.trim() || undefined,
							})
							.then(() => {
								toast.success("Contact details saved")
							})
							.catch(() => {
								toast.error("Could not save your details")
							})
					}}
				>
					{update.isPending ? "Saving…" : "Save and continue"}
				</Button>
			</CardContent>
		</Card>
	)
}

function EnpIdentityStep({ profile, onRefetch }: { profile: UserProfile; onRefetch: () => void }) {
	const status = profile.identityStatus
	const skip = useSkipEnpKycMutation()
	const hv = useHyperVergeSdk({ skipExpiryGate: true })

	const renewalPending =
		profile.identityStatus === "unverified" &&
		profile.identityLastExpiredAt != null &&
		String(profile.identityLastExpiredAt).length > 0

	return (
		<Card className="w-full border-border/80 shadow-md">
			<CardContent className="space-y-5 p-6 sm:p-8">
				<p className="text-muted-foreground text-sm leading-relaxed">
					Status:{" "}
					<span className="text-foreground font-medium capitalize">{status.replace(/_/g, " ")}</span>
				</p>
				{renewalPending ? (
					<p className="text-muted-foreground text-sm leading-relaxed">
						{identityExpiryRenewalDescription(profile.identityVerificationValidityDays)}
					</p>
				) : null}
				{(status === "unverified" || status === "pending" || status === "rejected") && (
					<div className="space-y-4">
						<p className="text-muted-foreground text-sm leading-relaxed">
							Upload your national ID and complete HyperVerge liveness. The verification window opens in this
							browser when the server has valid HyperVerge credentials.
						</p>
						<div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
							<Button
								type="button"
								size="lg"
								className="min-h-11"
								disabled={hv.isLoading}
								onClick={() => void hv.launch().then(() => void onRefetch())}
							>
								{hv.isLoading ? "Opening verification…" : "Start identity verification"}
							</Button>
							<Button
								type="button"
								size="lg"
								variant="outline"
								className="min-h-11"
								disabled={skip.isPending}
								onClick={() =>
									void skip.mutateAsync(undefined).then(() => {
										toast.success("KYC skipped for now — finish verification anytime from your dashboard.")
										onRefetch()
									})
								}
							>
								Skip for now
							</Button>
						</div>
					</div>
				)}
				{status === "verified" && (
					<div className="space-y-3">
						<p className="text-muted-foreground text-sm leading-relaxed">
							You&apos;re verified. Refresh when webhook latency clears so onboarding advances automatically.
						</p>
						<Button type="button" variant="outline" size="lg" className="min-h-11" onClick={() => onRefetch()}>
							Refresh status
						</Button>
					</div>
				)}
				{hv.error ? (
					<p className="text-muted-foreground text-xs break-words rounded-md bg-muted/50 p-3">{hv.error}</p>
				) : null}
			</CardContent>
		</Card>
	)
}

function EnpCommissionStep() {
	return (
		<Card className="w-full border-border/80 shadow-md">
			<CardContent className="space-y-5 p-6 sm:p-8">
				<p className="text-muted-foreground text-sm leading-relaxed">
					Add your commission number and validity in your profile so bookings and registry workflows stay
					accurate.
				</p>
				<div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
					<Link href="/dashboard" className={buttonVariants({ size: "lg" })}>
						Open dashboard
					</Link>
					<Link href="/profile" className={buttonVariants({ variant: "outline", size: "lg" })}>
						Edit commission in profile
					</Link>
				</div>
			</CardContent>
		</Card>
	)
}

function EnpReviewStep() {
	return (
		<Card className="w-full border-border/80 shadow-md">
			<CardContent className="space-y-5 p-6 sm:p-8">
				<p className="text-muted-foreground text-sm leading-relaxed">
					Check the compliance tiles on your dashboard for anything still pending.
				</p>
				<Link href="/dashboard" className={buttonVariants({ size: "lg" })}>
					Open dashboard
				</Link>
			</CardContent>
		</Card>
	)
}

export function RealOnboardingFlow() {
	const profileQ = useAuthProfileMeQuery()

	const profile = profileQ.data as UserProfile | undefined

	if (profileQ.isPending) {
		return (
			<Card className="mx-auto w-full max-w-2xl border-border/80 md:max-w-3xl">
				<CardContent className="py-20">
					<LoadingState message="Loading your setup…" />
				</CardContent>
			</Card>
		)
	}
	if (profileQ.isError || !profile) {
		return (
			<Card className="mx-auto w-full max-w-2xl border-border/80 md:max-w-3xl">
				<CardContent className="py-16">
					<ErrorState
						message="Could not load your account. Try signing in again."
						onRetry={() => void profileQ.refetch()}
					/>
				</CardContent>
			</Card>
		)
	}

	if (profile.onboardingStep === "complete") {
		const isClient = profile.role === "client"
		return (
			<OnboardingFrame profile={profile}>{isClient ? <ClientComplete /> : <EnpOnboardingComplete />}</OnboardingFrame>
		)
	}

	if (profile.onboardingStep === "profile") {
		return (
			<OnboardingFrame profile={profile}>
				<RoleBootstrapPanel />
			</OnboardingFrame>
		)
	}

	if (profile.onboardingStep === "client_profile" && profile.role === "client") {
		return (
			<OnboardingFrame profile={profile}>
				<ClientIntakeForm profile={profile} />
			</OnboardingFrame>
		)
	}

	if (profile.role === "client" && profile.onboardingStep === "identity_verification") {
		return (
			<OnboardingFrame profile={profile}>
				<EnpIdentityStep profile={profile} onRefetch={() => void profileQ.refetch()} />
			</OnboardingFrame>
		)
	}

	const isEnpLike =
		profile.role === "enp" || profile.role === "admin" || profile.role === "sub_org_admin"
	if (!isEnpLike) {
		return (
			<Card className="mx-auto w-full max-w-2xl border-border/80 md:max-w-3xl">
				<CardContent className="py-10">
					<p className="text-muted-foreground text-center text-sm">
						Onboarding isn&apos;t available for this account type.{" "}
						<Link href="/dashboard" className="text-primary font-medium underline-offset-4 hover:underline">
							Go to dashboard
						</Link>
					</p>
				</CardContent>
			</Card>
		)
	}

	const step = profile.onboardingStep

	return (
		<OnboardingFrame profile={profile}>
			{step === "professional_profile" && <EnpProfessionalProfileStep profile={profile} />}

			{step === "identity_verification" && (
				<EnpIdentityStep profile={profile} onRefetch={() => void profileQ.refetch()} />
			)}

			{step === "certification_course" && <CertificationCourseStep />}

			{step === "certificate_upload" && <EnpCertExamStep />}

			{step === "commission_details" && <EnpCommissionStep />}

			{step === "review" && <EnpReviewStep />}
		</OnboardingFrame>
	)
}
