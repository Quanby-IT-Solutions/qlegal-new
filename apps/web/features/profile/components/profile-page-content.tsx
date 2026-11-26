"use client"

import * as React from "react"
import { useSearchParams } from "next/navigation"
import { useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import {
	ULAS_NOT_APPLICABLE,
	type McleStatus,
	type NotarialActRates,
	type UserProfile,
} from "@repo/contracts"

import { brand } from "@/core/brand/brand"
import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/core/components/ui/card"
import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
import { RadioGroup, RadioGroupItem } from "@/core/components/ui/radio-group"
import { Skeleton } from "@/core/components/ui/skeleton"
import { Textarea } from "@/core/components/ui/textarea"
import { TooltipProvider } from "@/core/components/ui/tooltip"
import { isValidPhoneInput, sanitizePhoneInput } from "@/core/lib/phone-input"
import { cn } from "@/core/lib/utils"
import { orpc } from "@/services/orpc/client"
import { useAuthProfileMeQuery } from "@/features/dashboard/api/dashboard.hooks"
import { EnpClientInviteQrCard } from "@/features/enp-client-invite/components/enp-client-invite-qr-card"
import { EnpCommissionCertificateCard } from "@/features/enp-commission-certificate/components/enp-commission-certificate-card"
import { useLeaveFirmOrganizationMutation } from "@/features/firm-client-invite/api/firm-client-invite.hooks"
import { FirmClientInviteQrCard } from "@/features/firm-client-invite/components/firm-client-invite-qr-card"
import { tourAnchors } from "@/features/guided-tours/lib/tour-ids"
import { useUpdateAuthProfileMutation } from "@/features/onboarding/api/profile-onboarding.hooks"
import { EnpBionoteCard } from "@/features/profile/components/enp-bionote-card"
import { EnpPaymentPolicyCard } from "@/features/profile/components/enp-payment-policy-card"
import {
	accountRoleBadgeLabel,
	isConsultationOnlyAccount,
	resolveProfileAccountRoleBadge,
} from "@/features/profile/lib/account-role-badge"
import { mcleCertificateLine } from "@/features/profile/lib/mcle-certificate-line"
import { isNotarialCredentialsComplete } from "@/features/profile/lib/notarial-credentials-complete"
import { NOTARIAL_FIELD_HINTS } from "@/features/profile/lib/notarial-field-hints"
import {
	getProfileTabsForRole,
	profileAnchorForFocus,
	type ProfileTabRole,
} from "@/features/profile/lib/profile-tabs"
import { useProfileSectionTab } from "@/features/profile/lib/use-profile-section-tab"
import {
	getNotarialFormFieldErrors,
	NOTARIAL_FIELD_DOM_IDS,
} from "@/features/profile/lib/validate-notarial-credentials"

import { AttestationTemplateProfileCard } from "./attestation-template-profile-card"
import { DailyLivenessCard } from "./daily-liveness-card"
import { EditableCard } from "./editable-card"
import { EnpAvailabilityCalendarCard } from "./enp-availability-calendar-card"
import { EnpDocumentTypesCard } from "./enp-document-types-card"
import { EnpLegalSpecializationsCard } from "./enp-legal-specializations-card"
import { EnpNotarialActRatesCard } from "./enp-notarial-act-rates-card"
import { EnpProfileBento } from "./enp-profile-bento"
import { EnpProfileCompleteCta } from "./enp-profile-complete-cta"
import { EnpQreditsBankTransferCard } from "./enp-qredits-bank-transfer-card"
import { EnpReviewsCard } from "./enp-reviews-card"
import { EnpServicesProvidedCard } from "./enp-services-provided-card"
import { EnpTaxInformationCard } from "./enp-tax-information-card"
import { IdentityVerificationCard } from "./identity-verification-card"
import { LawyerProfileBento } from "./lawyer-profile-bento"
import { LawyerUnlockEnpCta } from "./lawyer-unlock-enp-cta"
import { NotarialCredentialField } from "./notarial-credential-field"
import { NotarialFieldLabel } from "./notarial-field-label"
import { PrincipalProfileBento } from "./principal-profile-bento"
import { ProfileDatePicker } from "./profile-date-picker"
import { PUBLIC_PAGE_BIONOTE_ANCHOR, PublicPageCard } from "./public-page-card"
import { SavedSignatureCard } from "./saved-signature-card"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client vs NestedClient inference gap
const api = orpc as any

const EMPTY_LIST: readonly string[] = []
const EMPTY_ACT_RATES: NotarialActRates = {}

function roleDisplayLabel(
	profile: Pick<UserProfile, "role" | "accountRoleBadge" | "hasEnpProfile">
): string {
	if (
		profile.role === "admin" ||
		profile.role === "super_admin" ||
		profile.role === "sub_org_admin" ||
		profile.role === "secretary" ||
		profile.role === "warehouse" ||
		profile.role === "accounting" ||
		profile.role === "sales"
	) {
		switch (profile.role) {
			case "admin":
				return "Platform admin"
			case "sub_org_admin":
				return "Organization admin"
			default:
				return profile.role
		}
	}
	return accountRoleBadgeLabel(resolveProfileAccountRoleBadge(profile))
}

function sanitizeProfileName(value: string) {
	return value.replace(/[^\p{L}\s'.-]/gu, "")
}

function ReadOnlyField({
	label,
	value,
	id,
	className,
}: {
	label: string
	value: string
	id?: string
	className?: string
}) {
	return (
		<div id={id} className={cn("min-w-0 scroll-mt-24 space-y-1", className)}>
			<p className="text-muted-foreground text-xs font-medium">{label}</p>
			<p className="min-w-0 text-sm [overflow-wrap:anywhere] break-words">{value || "—"}</p>
		</div>
	)
}

type ProfileFormState = {
	firstName: string
	middleName: string
	lastName: string
	suffix: string
	email: string
	phone: string
	rollNumber: string
	rollDate: string
	npn: string
	commissionExpiry: string
	ptrNumber: string
	ptrLocation: string
	ptrDate: string
	ibpNumber: string
	ibpDate: string
	ibpChapter: string
	mcleStatus: "" | McleStatus
	mclePeriod: string
	mcleNumber: string
	mcleDate: string
	officeAddress: string
	commissionArea: string
	residentialAddress: string
	residentialBarangay: string
	residentialCityProvince: string
	ulasCompliance: string
	ulasNote: string
	ulasDate: string
}

type ProfileSkeletonVariant = "principal" | "enp"

const PERSONAL_FIELDS: Array<keyof ProfileFormState> = [
	"firstName",
	"middleName",
	"lastName",
	"suffix",
	"email",
	"phone",
	"residentialAddress",
	"residentialBarangay",
	"residentialCityProvince",
]

const NOTARIAL_FIELDS: Array<keyof ProfileFormState> = [
	"rollNumber",
	"rollDate",
	"npn",
	"commissionExpiry",
	"ptrNumber",
	"ptrLocation",
	"ptrDate",
	"ibpNumber",
	"ibpDate",
	"ibpChapter",
	"mcleStatus",
	"mclePeriod",
	"mcleNumber",
	"mcleDate",
	"officeAddress",
	"commissionArea",
	"ulasCompliance",
	"ulasNote",
	"ulasDate",
]

function emptyProfileForm(): ProfileFormState {
	return {
		firstName: "",
		middleName: "",
		lastName: "",
		suffix: "",
		email: "",
		phone: "",
		rollNumber: "",
		rollDate: "",
		npn: "",
		commissionExpiry: "",
		ptrNumber: "",
		ptrLocation: "",
		ptrDate: "",
		ibpNumber: "",
		ibpDate: "",
		ibpChapter: "",
		mcleStatus: "",
		mclePeriod: "",
		mcleNumber: "",
		mcleDate: "",
		officeAddress: "",
		commissionArea: "",
		residentialAddress: "",
		residentialBarangay: "",
		residentialCityProvince: "",
		ulasCompliance: "",
		ulasNote: "",
		ulasDate: "",
	}
}

function profileToForm(profile: UserProfile): ProfileFormState {
	return {
		firstName: profile.firstName?.trim() ?? "",
		middleName: profile.middleName?.trim() ?? "",
		lastName: profile.lastName?.trim() ?? "",
		suffix: profile.nameSuffix?.trim() ?? "",
		email: profile.email,
		phone: profile.phone ?? "",
		rollNumber: profile.rollNumber ?? "",
		rollDate: profile.rollDate ?? "",
		npn: profile.commissionNumber ?? "",
		commissionExpiry: profile.commissionExpiry ?? "",
		ptrNumber: profile.ptrNumber ?? "",
		ptrLocation: profile.ptrLocation ?? "",
		ptrDate: profile.ptrDate ?? "",
		ibpNumber: profile.ibpNumber ?? "",
		ibpDate: profile.ibpDate ?? "",
		ibpChapter: profile.ibpChapter ?? "",
		mcleStatus: profile.mcleStatus ?? "",
		mclePeriod: profile.mclePeriod ?? "",
		mcleNumber: profile.mcleNumber ?? "",
		mcleDate: profile.mcleDate ?? "",
		officeAddress: profile.officeAddress ?? "",
		commissionArea: profile.commissionArea ?? "",
		residentialAddress: profile.residentialAddress ?? "",
		residentialBarangay: profile.residentialBarangay ?? "",
		residentialCityProvince: profile.residentialCityProvince ?? "",
		ulasCompliance: profile.ulasCompliance ?? "",
		ulasNote: profile.ulasNote ?? "",
		ulasDate: profile.ulasDate ?? "",
	}
}

function ProfileCardSkeleton({
	titleWidth = "w-36",
	rows = 4,
}: {
	titleWidth?: string
	rows?: number
}) {
	return (
		<Card className="border-border/80 shadow-sm">
			<CardHeader className="pb-3">
				<Skeleton className={cn("h-5 max-w-full", titleWidth)} />
			</CardHeader>
			<CardContent>
				<div className="grid gap-4 sm:grid-cols-2">
					{Array.from({ length: rows }).map((_, index) => (
						<div key={index} className="space-y-2">
							<Skeleton className="h-3 w-24" />
							<Skeleton className="h-5 w-full max-w-56" />
						</div>
					))}
				</div>
			</CardContent>
		</Card>
	)
}

export function ProfilePageSkeleton({ variant }: { variant: ProfileSkeletonVariant }) {
	const isEnp = variant === "enp"

	return (
		<div className={isEnp ? "flex flex-col gap-8" : "space-y-6"} aria-busy="true">
			<span className="sr-only">Loading profile...</span>
			{isEnp ? (
				<>
					<div className="border-border/60 space-y-4 rounded-2xl border px-5 py-6 sm:px-7 sm:py-7">
						<Skeleton className="h-3 w-36" />
						<Skeleton className="h-4 w-full max-w-xl" />
						<div className="flex items-center gap-5 pt-2">
							<Skeleton className="size-32 shrink-0 rounded-full md:size-36" />
							<div className="min-w-0 flex-1 space-y-3">
								<Skeleton className="h-9 w-64 max-w-full" />
								<Skeleton className="h-4 w-48" />
								<Skeleton className="h-7 w-16 rounded-full" />
							</div>
						</div>
						<Skeleton className="h-24 w-full rounded-xl" />
					</div>
					<div className="grid gap-4 lg:grid-cols-2">
						<ProfileCardSkeleton titleWidth="w-36" rows={3} />
						<ProfileCardSkeleton titleWidth="w-40" rows={3} />
					</div>
					<div className="grid gap-4 lg:grid-cols-12">
						<div className="space-y-4 lg:col-span-7">
							<ProfileCardSkeleton titleWidth="w-40" rows={5} />
							<ProfileCardSkeleton titleWidth="w-44" rows={6} />
						</div>
						<div className="lg:col-span-5">
							<ProfileCardSkeleton titleWidth="w-28" rows={4} />
						</div>
					</div>
					<ProfileCardSkeleton titleWidth="w-44" rows={10} />
					<div className="grid gap-4 lg:grid-cols-2">
						<ProfileCardSkeleton titleWidth="w-40" rows={4} />
						<ProfileCardSkeleton titleWidth="w-36" rows={4} />
					</div>
				</>
			) : (
				<>
					<div className="border-border/60 space-y-6 rounded-2xl border px-5 py-6 sm:px-7 sm:py-7">
						<div className="flex flex-col items-center gap-5 sm:flex-row">
							<Skeleton className="size-28 shrink-0 rounded-full md:size-32" />
							<div className="w-full min-w-0 flex-1 space-y-3">
								<Skeleton className="mx-auto h-3 w-24 sm:mx-0" />
								<Skeleton className="mx-auto h-8 w-64 max-w-full sm:mx-0" />
								<Skeleton className="mx-auto h-7 w-20 rounded-full sm:mx-0" />
							</div>
						</div>
						<div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
							{Array.from({ length: 4 }).map((_, index) => (
								<Skeleton key={index} className="h-16 rounded-xl" />
							))}
						</div>
					</div>
					<div className="grid items-start gap-4 lg:grid-cols-12">
						<div className="lg:col-span-7 xl:col-span-8">
							<ProfileCardSkeleton titleWidth="w-44" rows={6} />
						</div>
						<div className="space-y-4 lg:col-span-5 xl:col-span-4">
							<ProfileCardSkeleton titleWidth="w-40" rows={3} />
							<ProfileCardSkeleton titleWidth="w-28" rows={1} />
						</div>
					</div>
				</>
			)}
		</div>
	)
}

export function ProfilePageContent({
	initialSkeletonVariant = "principal",
}: {
	initialSkeletonVariant?: ProfileSkeletonVariant
}) {
	const searchParams = useSearchParams()
	const queryClient = useQueryClient()
	const { data: profileData, isPending, isError, refetch } = useAuthProfileMeQuery()
	const updateProfile = useUpdateAuthProfileMutation()
	const leaveFirmOrg = useLeaveFirmOrganizationMutation()
	const profile = profileData as UserProfile | undefined
	const [form, setForm] = React.useState<ProfileFormState>(emptyProfileForm)
	const [savedFormSnapshot, setSavedFormSnapshot] =
		React.useState<ProfileFormState>(emptyProfileForm)
	const [notarialEditing, setNotarialEditing] = React.useState(false)

	const isConsultationOnly = profile ? isConsultationOnlyAccount(profile) : false
	const profileTabRole: ProfileTabRole | null = !profile
		? null
		: isConsultationOnly
			? "lawyer"
			: profile.role === "enp"
				? "enp"
				: "client"
	const allowedProfileTabs = React.useMemo(
		() =>
			getProfileTabsForRole(profileTabRole ?? "client", {
				includeSignature: profileTabRole === "enp",
			}),
		[profileTabRole]
	)
	const { tab: profileTab, setTab: setProfileTab } = useProfileSectionTab(allowedProfileTabs, {
		enabled: Boolean(profile),
	})

	const requireUlas = profile ? !isConsultationOnly : false
	const certificateMcleLine = mcleCertificateLine({
		status: form.mcleStatus,
		number: form.mcleNumber,
		date: form.mcleDate,
	})
	const notarialFieldErrors = React.useMemo(
		() => getNotarialFormFieldErrors(form, { requireUlas }),
		[form, requireUlas]
	)
	const notarialFormHasErrors = Object.keys(notarialFieldErrors).length > 0
	const personalPhoneError = React.useMemo(() => {
		if (isValidPhoneInput(form.phone)) return null
		return "Enter a valid Philippine mobile number (e.g. 09XXXXXXXXX or +639XXXXXXXXX)."
	}, [form.phone])

	const scrollToProfileSection = React.useCallback((targetId: string) => {
		requestAnimationFrame(() => {
			document.getElementById(targetId)?.scrollIntoView({
				behavior: "smooth",
				block: "start",
			})
		})
	}, [])

	const openNotarialCredentials = React.useCallback(() => {
		setNotarialEditing(true)
		setProfileTab("your-details")
		requestAnimationFrame(() => {
			requestAnimationFrame(() => {
				scrollToProfileSection("profile-notarial-credentials")
			})
		})
	}, [scrollToProfileSection, setProfileTab])

	React.useEffect(() => {
		const focus = searchParams.get("focus")
		if (
			focus !== "kyc" &&
			focus !== "liveness" &&
			focus !== "notarial" &&
			focus !== "tokens" &&
			focus !== "attestation" &&
			focus !== "wallet" &&
			focus !== "esnapped" &&
			focus !== "commission-certificate"
		) {
			return
		}
		const targetId = profileAnchorForFocus(focus) ?? "profile-tokens"
		if (focus === "notarial") setNotarialEditing(true)
		requestAnimationFrame(() => {
			requestAnimationFrame(() => {
				scrollToProfileSection(targetId)
			})
		})
	}, [searchParams, scrollToProfileSection])

	function refetchProfile() {
		void queryClient.invalidateQueries({ queryKey: api.authProfile.me.queryOptions().queryKey })
		void refetch()
	}

	function update<K extends keyof ProfileFormState>(field: K, value: ProfileFormState[K]) {
		setForm(prev => ({ ...prev, [field]: value }))
	}

	function resetFields(fields: Array<keyof ProfileFormState>) {
		setForm(previous => {
			const next = { ...previous }
			for (const field of fields) {
				Object.assign(next, { [field]: savedFormSnapshot[field] })
			}
			return next
		})
	}

	React.useEffect(() => {
		if (!profile) return
		const nextForm = profileToForm(profile)
		setForm(nextForm)
		setSavedFormSnapshot(nextForm)
	}, [profile])

	const savePersonal = async (): Promise<boolean> => {
		const firstName = form.firstName.trim()
		const middleName = form.middleName.trim()
		const lastName = form.lastName.trim()
		const suffix = form.suffix.trim()
		if (!firstName || !lastName) {
			toast.error("First name and last name are required.")
			return false
		}
		if (!isValidPhoneInput(form.phone)) {
			toast.error("Enter a valid Philippine mobile number before saving personal information.")
			return false
		}
		const showAddress = profile?.role === "client" || profile?.role === "enp"
		const showPrincipalAddressParts = profile?.role === "client"
		try {
			await updateProfile.mutateAsync({
				firstName,
				middleName,
				lastName,
				suffix,
				phone: form.phone.trim(),
				...(showAddress ? { residentialAddress: form.residentialAddress.trim() } : {}),
				...(showPrincipalAddressParts
					? {
							residentialBarangay: form.residentialBarangay.trim(),
							residentialCityProvince: form.residentialCityProvince.trim(),
						}
					: {}),
			})
			setSavedFormSnapshot(previous => ({
				...previous,
				firstName,
				middleName,
				lastName,
				suffix,
				email: form.email,
				phone: form.phone.trim(),
				...(showAddress ? { residentialAddress: form.residentialAddress } : {}),
				...(showPrincipalAddressParts
					? {
							residentialBarangay: form.residentialBarangay,
							residentialCityProvince: form.residentialCityProvince,
						}
					: {}),
			}))
			toast.success("Personal information saved")
			return true
		} catch {
			toast.error("Could not save personal information")
			return false
		}
	}

	const saveNotarial = async (): Promise<boolean> => {
		const fieldErrors = getNotarialFormFieldErrors(form, { requireUlas })
		if (Object.keys(fieldErrors).length > 0) {
			const firstField = Object.keys(fieldErrors)[0] as keyof typeof NOTARIAL_FIELD_DOM_IDS
			document.getElementById(NOTARIAL_FIELD_DOM_IDS[firstField])?.focus()
			return false
		}
		try {
			await updateProfile.mutateAsync({
				rollNumber: form.rollNumber.trim() || undefined,
				rollDate: form.rollDate.trim() || undefined,
				commissionNumber: form.npn.trim() || undefined,
				commissionExpiry: form.commissionExpiry.trim() || undefined,
				ptrNumber: form.ptrNumber.trim() || undefined,
				ptrLocation: form.ptrLocation.trim() || undefined,
				ptrDate: form.ptrDate.trim() || undefined,
				ibpNumber: form.ibpNumber.trim() || undefined,
				ibpDate: form.ibpDate.trim() || undefined,
				ibpChapter: form.ibpChapter.trim() || undefined,
				mcleStatus: form.mcleStatus || undefined,
				mclePeriod: form.mclePeriod.trim() || undefined,
				mcleNumber: form.mcleStatus === "newly_admitted" ? "" : form.mcleNumber.trim() || undefined,
				mcleDate: form.mcleDate.trim() || undefined,
				officeAddress: form.officeAddress.trim() || undefined,
				commissionArea: form.commissionArea.trim() || undefined,
				ulasCompliance: form.ulasCompliance.trim() || undefined,
				ulasNote: form.ulasNote.trim() || undefined,
				ulasDate: form.ulasDate.trim() || undefined,
			})
			setSavedFormSnapshot(previous => ({
				...previous,
				rollNumber: form.rollNumber.trim(),
				rollDate: form.rollDate.trim(),
				npn: form.npn.trim(),
				commissionExpiry: form.commissionExpiry.trim(),
				ptrNumber: form.ptrNumber.trim(),
				ptrLocation: form.ptrLocation.trim(),
				ptrDate: form.ptrDate.trim(),
				ibpNumber: form.ibpNumber.trim(),
				ibpDate: form.ibpDate.trim(),
				ibpChapter: form.ibpChapter.trim(),
				mcleStatus: form.mcleStatus,
				mclePeriod: form.mclePeriod.trim(),
				mcleNumber: form.mcleStatus === "newly_admitted" ? "" : form.mcleNumber.trim(),
				mcleDate: form.mcleDate.trim(),
				officeAddress: form.officeAddress.trim(),
				commissionArea: form.commissionArea.trim(),
				ulasCompliance: form.ulasCompliance.trim(),
				ulasNote: form.ulasNote.trim(),
				ulasDate: form.ulasDate.trim(),
			}))
			toast.success("Notarial credentials saved")
			return true
		} catch {
			toast.error("Could not save notarial credentials")
			return false
		}
	}

	if (isPending) {
		return <ProfilePageSkeleton variant={initialSkeletonVariant} />
	}
	if (isError || !profile) {
		return <p className="text-destructive text-sm">Could not load your profile.</p>
	}

	const isEnp = profile.role === "enp"
	const isLawyer = isConsultationOnlyAccount(profile)
	const isClient = profile.role === "client"
	const isEnpLike =
		profile.role === "enp" ||
		profile.role === "admin" ||
		profile.role === "super_admin" ||
		profile.role === "sub_org_admin" ||
		isLawyer
	const showPersonalAddress = isClient || isEnp || isLawyer

	const accountTypeCard = (
		<Card
			id={tourAnchors.profileAccountType}
			className={cn("border-border/80 scroll-mt-24 shadow-sm", isEnp && "flex h-full flex-col")}
		>
			<CardHeader className="pb-3">
				<CardTitle className="text-base">Account type</CardTitle>
			</CardHeader>
			<CardContent className="space-y-4">
				{isEnp ? (
					<>
						<div className="space-y-2">
							<p className="text-muted-foreground text-xs font-medium">Role</p>
							<Badge variant="secondary" className="h-7 px-3 text-sm font-semibold">
								{roleDisplayLabel(profile)}
							</Badge>
						</div>
						{profile.subOrgName ? (
							<div className="space-y-2">
								<p className="text-muted-foreground text-xs font-medium">Organization</p>
								<Badge variant="outline" className="h-7 px-3 text-sm font-medium">
									Member of {profile.subOrgName}
								</Badge>
							</div>
						) : null}
						<p className="text-muted-foreground text-sm leading-relaxed">
							Electronic Notary Public account with access to appointments, notarial book, and
							document signing.
						</p>
					</>
				) : (
					<>
						<ReadOnlyField label="Role" value={roleDisplayLabel(profile)} />
						{isClient && (profile.firmBranding?.name || profile.subOrgName) ? (
							<div className="space-y-2">
								<p className="text-muted-foreground text-xs font-medium">Organization</p>
								<div className="flex flex-wrap items-center gap-2">
									<Badge variant="outline" className="h-7 px-3 text-sm font-medium">
										Member of {profile.firmBranding?.name ?? profile.subOrgName}
									</Badge>
									<Button
										type="button"
										variant="ghost"
										size="sm"
										className="text-muted-foreground h-7 px-2 text-xs"
										disabled={leaveFirmOrg.isPending}
										onClick={async () => {
											const orgName =
												profile.firmBranding?.name ?? profile.subOrgName ?? "this firm"
											if (
												!window.confirm(
													`Leave ${orgName}? You will return to the general ${brand.shortName} client experience. Your past documents and appointments stay on your account.`
												)
											) {
												return
											}
											try {
												const result = await leaveFirmOrg.mutateAsync(undefined)
												toast.success(
													result.orgName
														? `You left ${result.orgName}.`
														: "You left the organization."
												)
												await refetch()
											} catch {
												toast.error("Could not leave the organization. Try again.")
											}
										}}
									>
										{leaveFirmOrg.isPending ? "Leaving…" : "Leave organization"}
									</Button>
								</div>
								<p className="text-muted-foreground text-xs leading-relaxed">
									Enterprise intake and one-time dealership flows do not require staying in a firm
									after your notarization is complete.
								</p>
							</div>
						) : null}
					</>
				)}
			</CardContent>
		</Card>
	)

	const personalInformationCard = (
		<div id={tourAnchors.profilePersonal} className="scroll-mt-24">
			<EditableCard
				title="Personal Information"
				onSave={savePersonal}
				onCancel={() => resetFields(PERSONAL_FIELDS)}
			>
				{editing =>
					editing ? (
						<div className="grid gap-4 sm:grid-cols-3">
							<div className="space-y-1.5">
								<Label htmlFor="p-first-name">First name</Label>
								<Input
									id="p-first-name"
									value={form.firstName}
									autoComplete="given-name"
									onChange={e => update("firstName", sanitizeProfileName(e.target.value))}
								/>
							</div>
							<div className="space-y-1.5">
								<Label htmlFor="p-middle-name">Middle name</Label>
								<Input
									id="p-middle-name"
									value={form.middleName}
									autoComplete="additional-name"
									onChange={e => update("middleName", sanitizeProfileName(e.target.value))}
								/>
							</div>
							<div className="space-y-1.5">
								<Label htmlFor="p-last-name">Last name</Label>
								<Input
									id="p-last-name"
									value={form.lastName}
									autoComplete="family-name"
									onChange={e => update("lastName", sanitizeProfileName(e.target.value))}
								/>
							</div>
							<div className="space-y-1.5">
								<Label htmlFor="p-suffix">Suffix (optional)</Label>
								<Input
									id="p-suffix"
									value={form.suffix}
									autoComplete="honorific-suffix"
									placeholder="Jr., Sr., III"
									onChange={e => update("suffix", sanitizeProfileName(e.target.value))}
								/>
							</div>
							<div className="space-y-1.5">
								<Label htmlFor="p-email">Email (cannot be changed)</Label>
								<Input
									id="p-email"
									type="email"
									value={form.email}
									readOnly
									aria-readonly="true"
									className="bg-muted/50"
								/>
							</div>
							<div className="space-y-1.5">
								<Label htmlFor="p-phone">Phone</Label>
								<Input
									id="p-phone"
									type="tel"
									inputMode="tel"
									value={form.phone}
									maxLength={32}
									onChange={e => update("phone", sanitizePhoneInput(e.target.value))}
									pattern="^(?:\+?63|0)?9[\d\s\-()]*$"
									title="Philippine mobile only (e.g. 09XXXXXXXXX or +639XXXXXXXXX)."
									placeholder="09XXXXXXXXX or +639XXXXXXXXX"
									aria-invalid={personalPhoneError ? true : undefined}
									aria-describedby={personalPhoneError ? "p-phone-error" : undefined}
								/>
								{personalPhoneError ? (
									<p id="p-phone-error" className="text-destructive text-xs">
										{personalPhoneError}
									</p>
								) : null}
							</div>
							{showPersonalAddress && isClient ? (
								<>
									<div className="space-y-1.5 sm:col-span-3">
										<Label htmlFor="p-address">House no. / Street</Label>
										<Input
											id="p-address"
											value={form.residentialAddress}
											onChange={e => update("residentialAddress", e.target.value)}
											placeholder="123 Rizal Avenue"
											autoComplete="address-line1"
										/>
									</div>
									<div className="space-y-1.5">
										<Label htmlFor="p-barangay">Barangay</Label>
										<Input
											id="p-barangay"
											value={form.residentialBarangay}
											onChange={e => update("residentialBarangay", e.target.value)}
											placeholder="San Antonio"
											maxLength={255}
										/>
									</div>
									<div className="space-y-1.5 sm:col-span-2">
										<Label htmlFor="p-city-province">City / Province</Label>
										<Input
											id="p-city-province"
											value={form.residentialCityProvince}
											onChange={e => update("residentialCityProvince", e.target.value)}
											placeholder="Quezon City, Metro Manila"
											maxLength={255}
											autoComplete="address-level2"
										/>
									</div>
									<p className="text-muted-foreground text-xs sm:col-span-3">
										Required for notarization. Your address is recorded in the Supreme Court
										eNotarization registry for each document you sign.
									</p>
								</>
							) : showPersonalAddress ? (
								<div className="space-y-1.5 sm:col-span-3">
									<Label htmlFor="p-address">Address</Label>
									<Textarea
										id="p-address"
										rows={2}
										value={form.residentialAddress}
										onChange={e => update("residentialAddress", e.target.value)}
										placeholder="Street, barangay, city, province"
									/>
								</div>
							) : null}
						</div>
					) : (
						<div className="grid gap-4 sm:grid-cols-3 lg:gap-x-4 lg:gap-y-3">
							<ReadOnlyField label="First name" value={form.firstName} />
							<ReadOnlyField label="Middle name" value={form.middleName} />
							<ReadOnlyField label="Last name" value={form.lastName} />
							<ReadOnlyField label="Suffix (optional)" value={form.suffix} />
							<ReadOnlyField label="Email" value={form.email} />
							<ReadOnlyField label="Phone" value={form.phone} />
							{showPersonalAddress && isClient ? (
								<>
									<div className="sm:col-span-3">
										<ReadOnlyField
											label="House no. / Street"
											value={form.residentialAddress}
											className={form.residentialAddress ? undefined : "space-y-0.5"}
										/>
									</div>
									<ReadOnlyField
										label="Barangay"
										value={form.residentialBarangay}
										className={form.residentialBarangay ? undefined : "space-y-0.5"}
									/>
									<div className="sm:col-span-2">
										<ReadOnlyField
											label="City / Province"
											value={form.residentialCityProvince}
											className={form.residentialCityProvince ? undefined : "space-y-0.5"}
										/>
									</div>
								</>
							) : showPersonalAddress ? (
								<div className="sm:col-span-3">
									<ReadOnlyField label="Address" value={form.residentialAddress} />
								</div>
							) : null}
						</div>
					)
				}
			</EditableCard>
		</div>
	)

	const notarialCredentialsCard =
		isEnp || isLawyer ? (
			<div id="profile-notarial-credentials" className="scroll-mt-24">
				<TooltipProvider delay={200}>
					<EditableCard
						title="Notarial Credentials"
						onSave={saveNotarial}
						onCancel={() => resetFields(NOTARIAL_FIELDS)}
						saveDisabled={notarialFormHasErrors}
						editing={notarialEditing}
						onEditingChange={setNotarialEditing}
					>
						{editing =>
							editing ? (
								<div className="space-y-4">
									<p className="text-muted-foreground text-sm leading-relaxed">
										These details are sent to Blockchain when you create a signing project and
										appear on your electronic notarial seal. Hover the{" "}
										<span className="font-medium">?</span> beside each field for an example.
									</p>
									<div className="grid gap-4 sm:grid-cols-2">
										<NotarialCredentialField
											htmlFor="nc-roll"
											label="Roll of Attorneys no."
											sample={NOTARIAL_FIELD_HINTS.rollNumber}
											error={notarialFieldErrors.rollNumber}
										>
											<Input
												id="nc-roll"
												inputMode="numeric"
												autoComplete="off"
												value={form.rollNumber}
												onChange={e => update("rollNumber", e.target.value)}
											/>
										</NotarialCredentialField>
										<NotarialCredentialField
											htmlFor="nc-roll-date"
											label="Commission start date"
											sample={NOTARIAL_FIELD_HINTS.rollDate}
											error={notarialFieldErrors.rollDate}
										>
											<ProfileDatePicker
												id="nc-roll-date"
												value={form.rollDate}
												onChange={value => update("rollDate", value)}
											/>
										</NotarialCredentialField>
										<NotarialCredentialField
											htmlFor="nc-npn"
											label="NPN"
											sample={NOTARIAL_FIELD_HINTS.commissionNumber}
											error={notarialFieldErrors.npn}
										>
											<Input
												id="nc-npn"
												value={form.npn}
												onChange={e => update("npn", e.target.value)}
												placeholder="NPN-2026-00013"
											/>
										</NotarialCredentialField>
										<NotarialCredentialField
											htmlFor="nc-expiry"
											label="Commission valid until"
											sample={NOTARIAL_FIELD_HINTS.commissionExpiry}
											error={notarialFieldErrors.commissionExpiry}
										>
											<ProfileDatePicker
												id="nc-expiry"
												value={form.commissionExpiry}
												onChange={value => update("commissionExpiry", value)}
											/>
										</NotarialCredentialField>
										<NotarialCredentialField
											htmlFor="nc-ptr"
											label="PTR no."
											sample={NOTARIAL_FIELD_HINTS.ptrNumber}
											error={notarialFieldErrors.ptrNumber}
										>
											<Input
												id="nc-ptr"
												inputMode="numeric"
												autoComplete="off"
												value={form.ptrNumber}
												onChange={e => update("ptrNumber", e.target.value)}
											/>
										</NotarialCredentialField>
										<NotarialCredentialField
											htmlFor="nc-ptr-loc"
											label="PTR place of issuance"
											sample={NOTARIAL_FIELD_HINTS.ptrLocation}
											error={notarialFieldErrors.ptrLocation}
										>
											<Input
												id="nc-ptr-loc"
												value={form.ptrLocation}
												onChange={e => update("ptrLocation", e.target.value)}
											/>
										</NotarialCredentialField>
										<NotarialCredentialField
											htmlFor="nc-ptr-date"
											label="PTR date of issuance"
											sample={NOTARIAL_FIELD_HINTS.ptrDate}
											error={notarialFieldErrors.ptrDate}
										>
											<ProfileDatePicker
												id="nc-ptr-date"
												value={form.ptrDate}
												onChange={value => update("ptrDate", value)}
											/>
										</NotarialCredentialField>
										<NotarialCredentialField
											htmlFor="nc-ibp"
											label="IBP membership no."
											sample={NOTARIAL_FIELD_HINTS.ibpNumber}
											error={notarialFieldErrors.ibpNumber}
										>
											<Input
												id="nc-ibp"
												inputMode="numeric"
												autoComplete="off"
												value={form.ibpNumber}
												onChange={e => update("ibpNumber", e.target.value)}
											/>
										</NotarialCredentialField>
										<NotarialCredentialField
											htmlFor="nc-ibp-date"
											label="IBP date"
											sample={NOTARIAL_FIELD_HINTS.ibpDate}
											error={notarialFieldErrors.ibpDate}
										>
											<Input
												id="nc-ibp-date"
												value={form.ibpDate}
												onChange={e => update("ibpDate", e.target.value)}
												placeholder="Dec 18, 2024 (for 2025)"
											/>
										</NotarialCredentialField>
										<NotarialCredentialField
											htmlFor="nc-ibp-chapter"
											label="Member of IBP chapter"
											sample={NOTARIAL_FIELD_HINTS.ibpChapter}
											error={notarialFieldErrors.ibpChapter}
											required
										>
											<Input
												id="nc-ibp-chapter"
												value={form.ibpChapter}
												onChange={e => update("ibpChapter", e.target.value)}
												placeholder="e.g. Albay Chapter"
											/>
										</NotarialCredentialField>
										<div className="space-y-2 sm:col-span-2">
											<NotarialFieldLabel
												htmlFor="nc-mcle-status"
												label="MCLE compliance"
												sample={NOTARIAL_FIELD_HINTS.mcleStatus}
											/>
											<RadioGroup
												id="nc-mcle-status"
												value={form.mcleStatus}
												onValueChange={value => update("mcleStatus", value as McleStatus)}
												className="flex flex-wrap gap-x-6 gap-y-2"
											>
												<label className="flex items-center gap-2 text-sm">
													<RadioGroupItem value="newly_admitted" />
													Newly Admitted Lawyer
												</label>
												<label className="flex items-center gap-2 text-sm">
													<RadioGroupItem value="practicing" />
													Practicing Lawyer
												</label>
											</RadioGroup>
											{/*
											 * The ENP's own values, not a description of them. Choosing between the
											 * two options is choosing what the certificate will say, so it says it —
											 * and a typo in the compliance number is visible here rather than on a
											 * notarized document.
											 */}
											<p className="text-muted-foreground text-xs">
												{certificateMcleLine ? (
													<>
														Certificate shows:{" "}
														<span className="text-foreground font-medium">
															{certificateMcleLine}
														</span>
													</>
												) : (
													"Choose one — this decides the MCLE line on your notarial certificate."
												)}
											</p>
											{notarialFieldErrors.mcleStatus ? (
												<p className="text-destructive text-xs">{notarialFieldErrors.mcleStatus}</p>
											) : null}
										</div>
										<NotarialCredentialField
											htmlFor="nc-mcle-period"
											label="MCLE compliance note"
											sample={NOTARIAL_FIELD_HINTS.mclePeriod}
											error={notarialFieldErrors.mclePeriod}
											className="sm:col-span-2"
										>
											<Textarea
												id="nc-mcle-period"
												rows={2}
												value={form.mclePeriod}
												onChange={e => update("mclePeriod", e.target.value)}
												placeholder="e.g. Valid until 12/30/2026"
											/>
										</NotarialCredentialField>
										{form.mcleStatus === "newly_admitted" ? null : (
											<NotarialCredentialField
												htmlFor="nc-mcle"
												label="MCLE compliance no."
												sample={NOTARIAL_FIELD_HINTS.mcleNumber}
												error={notarialFieldErrors.mcleNumber}
												required
											>
												<div className="space-y-1.5">
													<Input
														id="nc-mcle"
														autoComplete="off"
														aria-invalid={notarialFieldErrors.mcleNumber ? true : undefined}
														aria-describedby="nc-mcle-format"
														value={form.mcleNumber}
														onChange={e => update("mcleNumber", e.target.value.toUpperCase())}
														placeholder="e.g. VIII-0012345"
													/>
													{/* The rule the regex enforces, said before it is broken rather than after. */}
													<p id="nc-mcle-format" className="text-muted-foreground text-xs">
														Compliance period in Roman numerals, then letters and numbers —
														VIII-0012345 or VIII-CED0012345, not 8-0012345.
													</p>
												</div>
											</NotarialCredentialField>
										)}
										<NotarialCredentialField
											htmlFor="nc-mcle-date"
											label={
												form.mcleStatus === "newly_admitted"
													? "Date of admission"
													: "Date of MCLE Compliance"
											}
											sample={
												form.mcleStatus === "newly_admitted"
													? NOTARIAL_FIELD_HINTS.admissionDate
													: NOTARIAL_FIELD_HINTS.mcleDate
											}
											error={notarialFieldErrors.mcleDate}
										>
											<ProfileDatePicker
												id="nc-mcle-date"
												value={form.mcleDate}
												onChange={value => update("mcleDate", value)}
											/>
										</NotarialCredentialField>
										<NotarialCredentialField
											htmlFor="nc-office"
											label="Business / notary address"
											sample={NOTARIAL_FIELD_HINTS.officeAddress}
											error={notarialFieldErrors.officeAddress}
											className="sm:col-span-2"
										>
											<Textarea
												id="nc-office"
												rows={2}
												value={form.officeAddress}
												onChange={e => update("officeAddress", e.target.value)}
											/>
										</NotarialCredentialField>
										<NotarialCredentialField
											htmlFor="nc-commission-area"
											label="Commission area"
											sample={NOTARIAL_FIELD_HINTS.commissionArea}
											error={notarialFieldErrors.commissionArea}
										>
											<Input
												id="nc-commission-area"
												value={form.commissionArea}
												onChange={e => update("commissionArea", e.target.value)}
												placeholder="Makati City, Metro Manila"
											/>
										</NotarialCredentialField>
										{/* Same shape as the MCLE block above: the note, then the number and its date. */}
										<NotarialCredentialField
											htmlFor="nc-ulas-note"
											label="ULAS compliance note"
											sample={NOTARIAL_FIELD_HINTS.ulasNote}
											error={notarialFieldErrors.ulasNote}
											className="sm:col-span-2"
										>
											<Textarea
												id="nc-ulas-note"
												rows={2}
												value={form.ulasNote}
												onChange={e => update("ulasNote", e.target.value)}
												placeholder="e.g. Exempt — admitted to the Bar on 24 January 2026"
											/>
										</NotarialCredentialField>
										<NotarialCredentialField
											htmlFor="nc-ulas"
											label="ULAS compliance no."
											sample={NOTARIAL_FIELD_HINTS.ulasCompliance}
											error={notarialFieldErrors.ulasCompliance}
											required={requireUlas}
										>
											<Input
												id="nc-ulas"
												value={form.ulasCompliance}
												onChange={e => update("ulasCompliance", e.target.value)}
												placeholder={ULAS_NOT_APPLICABLE}
											/>
										</NotarialCredentialField>
										<NotarialCredentialField
											htmlFor="nc-ulas-date"
											label="Date of ULAS Compliance"
											sample={NOTARIAL_FIELD_HINTS.ulasDate}
											error={notarialFieldErrors.ulasDate}
										>
											<ProfileDatePicker
												id="nc-ulas-date"
												value={form.ulasDate}
												onChange={value => update("ulasDate", value)}
											/>
										</NotarialCredentialField>
										<p className="text-muted-foreground self-end text-xs leading-relaxed">
											{requireUlas
												? `Required to notarize, whether newly admitted or practicing. Enter ${ULAS_NOT_APPLICABLE} if you have no ULAS compliance yet.`
												: "Not required for consultation-only lawyers."}
										</p>
									</div>
								</div>
							) : (
								<div className="grid gap-4 sm:grid-cols-2">
									<ReadOnlyField
										id={tourAnchors.profileNcRoll}
										label="Roll of Attorneys no."
										value={form.rollNumber}
									/>
									<ReadOnlyField
										id={tourAnchors.profileNcRollDate}
										label="Commission start date"
										value={form.rollDate}
									/>
									<ReadOnlyField id={tourAnchors.profileNcNpn} label="NPN" value={form.npn} />
									<ReadOnlyField
										id={tourAnchors.profileNcExpiry}
										label="Commission valid until"
										value={form.commissionExpiry}
									/>
									<ReadOnlyField
										id={tourAnchors.profileNcPtr}
										label="PTR no."
										value={form.ptrNumber}
									/>
									<ReadOnlyField
										id={tourAnchors.profileNcPtrPlace}
										label="PTR place"
										value={form.ptrLocation}
									/>
									<ReadOnlyField
										id={tourAnchors.profileNcPtrDate}
										label="PTR date"
										value={form.ptrDate}
									/>
									<ReadOnlyField
										id={tourAnchors.profileNcIbp}
										label="IBP membership no."
										value={form.ibpNumber}
									/>
									<ReadOnlyField
										id={tourAnchors.profileNcIbpDate}
										label="IBP date"
										value={form.ibpDate}
									/>
									<ReadOnlyField label="Member of IBP chapter" value={form.ibpChapter} />
									<ReadOnlyField
										label="MCLE compliance"
										value={
											form.mcleStatus === "newly_admitted"
												? "Newly Admitted Lawyer"
												: form.mcleStatus === "practicing"
													? "Practicing Lawyer"
													: ""
										}
									/>
									<ReadOnlyField
										id={tourAnchors.profileNcMclePeriod}
										label="MCLE compliance note"
										value={form.mclePeriod}
									/>
									{form.mcleStatus === "newly_admitted" ? null : (
										<ReadOnlyField
											id={tourAnchors.profileNcMcle}
											label="MCLE compliance no."
											value={form.mcleNumber}
										/>
									)}
									<ReadOnlyField
										id={tourAnchors.profileNcMcleDate}
										label={
											form.mcleStatus === "newly_admitted"
												? "Date of admission"
												: "Date of MCLE Compliance"
										}
										value={form.mcleDate}
									/>
									<ReadOnlyField
										id={tourAnchors.profileNcOffice}
										label="Business / notary address"
										value={form.officeAddress}
									/>
									<ReadOnlyField label="Commission area" value={form.commissionArea} />
									<ReadOnlyField label="ULAS compliance note" value={form.ulasNote} />
									<ReadOnlyField
										id={tourAnchors.profileNcCommission}
										label="ULAS compliance no."
										value={form.ulasCompliance}
									/>
									<ReadOnlyField label="Date of ULAS Compliance" value={form.ulasDate} />
								</div>
							)
						}
					</EditableCard>
				</TooltipProvider>
			</div>
		) : null

	if (isLawyer) {
		return (
			<LawyerProfileBento
				profile={profile}
				upgradeCta={
					<LawyerUnlockEnpCta profile={profile} onStartEditing={openNotarialCredentials} />
				}
				identityCard={
					<div className="flex flex-col gap-4">
						<IdentityVerificationCard profile={profile} onRefetch={refetchProfile} />
						{profile.dailyLivenessRequired ? <DailyLivenessCard profile={profile} /> : null}
					</div>
				}
				commissionCertificateCard={<EnpCommissionCertificateCard profile={profile} />}
				scheduleCard={
					<EnpAvailabilityCalendarCard
						title="Consultation schedule"
						description="Click a day to set consultation open hours. Clients see these when booking a consultation."
						purposes={["consultation"]}
					/>
				}
				personalInformationCard={personalInformationCard}
				credentialsCard={notarialCredentialsCard}
				bionoteCard={
					<div id={PUBLIC_PAGE_BIONOTE_ANCHOR} className="scroll-mt-24">
						<EnpBionoteCard saved={profile.bionote ?? ""} />
					</div>
				}
				publicPageCard={<PublicPageCard userId={profile.id} />}
				servicesCard={<EnpServicesProvidedCard saved={profile.servicesProvided ?? EMPTY_LIST} />}
				specializationsCard={
					<EnpLegalSpecializationsCard saved={profile.legalSpecializations ?? EMPTY_LIST} />
				}
				reviewsCard={<EnpReviewsCard />}
				sectionTabs={allowedProfileTabs}
				sectionTab={profileTab}
				onSectionTabChange={setProfileTab}
			/>
		)
	}

	if (isEnp) {
		return (
			<EnpProfileBento
				profile={profile}
				completeCta={
					!isNotarialCredentialsComplete(profile) ? (
						<EnpProfileCompleteCta profile={profile} onStartEditing={openNotarialCredentials} />
					) : null
				}
				identityCard={
					<div className="flex flex-col gap-4">
						<IdentityVerificationCard profile={profile} onRefetch={refetchProfile} />
						{profile.dailyLivenessRequired ? <DailyLivenessCard profile={profile} /> : null}
						<EnpCommissionCertificateCard profile={profile} />
					</div>
				}
				scheduleCard={
					<EnpAvailabilityCalendarCard
						title="Schedule & availability"
						description="One calendar for both services. Click a day to set Notarization and Consultation hours separately."
						purposes={["notarization", "consultation"]}
					/>
				}
				personalInformationCard={personalInformationCard}
				credentialsCard={notarialCredentialsCard}
				taxCard={
					<EnpTaxInformationCard
						savedVatRegistrationType={profile.vatRegistrationType ?? "non_vat"}
						savedTin={profile.tin ?? null}
					/>
				}
				qreditsPaymentCard={<EnpQreditsBankTransferCard />}
				servicesCard={<EnpServicesProvidedCard saved={profile.servicesProvided ?? EMPTY_LIST} />}
				specializationsCard={
					<EnpLegalSpecializationsCard saved={profile.legalSpecializations ?? EMPTY_LIST} />
				}
				bionoteCard={
					<div id={PUBLIC_PAGE_BIONOTE_ANCHOR} className="scroll-mt-24">
						<EnpBionoteCard saved={profile.bionote ?? ""} />
					</div>
				}
				publicPageCard={<PublicPageCard userId={profile.id} />}
				paymentPolicyCard={<EnpPaymentPolicyCard saved={profile.paymentCancellationPolicy ?? ""} />}
				reviewsCard={<EnpReviewsCard />}
				attestationCard={
					<div id={tourAnchors.profileAttestationText} className="scroll-mt-24">
						<AttestationTemplateProfileCard />
					</div>
				}
				documentTypesCard={
					<div id={tourAnchors.profileDocumentTypes} className="scroll-mt-24">
						<EnpDocumentTypesCard />
					</div>
				}
				actRatesCard={
					<EnpNotarialActRatesCard
						saved={profile.notarialActRates ?? EMPTY_ACT_RATES}
						offeredActs={profile.directorySpecializations}
					/>
				}
				firmInviteCard={
					profile.firmBranding ? (
						<FirmClientInviteQrCard
							orgName={profile.firmBranding.name}
							className="flex h-full flex-col"
						/>
					) : (
						<EnpClientInviteQrCard className="flex h-full flex-col" />
					)
				}
				signatureCard={<SavedSignatureCard />}
				sectionTabs={allowedProfileTabs}
				sectionTab={profileTab}
				onSectionTabChange={setProfileTab}
			/>
		)
	}

	return (
		<PrincipalProfileBento
			profile={profile}
			roleLabel={roleDisplayLabel(profile)}
			organizationName={
				isClient ? (profile.firmBranding?.name ?? profile.subOrgName ?? null) : null
			}
			personalInformationCard={personalInformationCard}
			accountTypeCard={accountTypeCard}
			identityCard={
				isClient || isEnpLike ? (
					<div className="flex flex-col gap-4 lg:gap-3">
						<IdentityVerificationCard profile={profile} onRefetch={refetchProfile} />
						{profile.dailyLivenessRequired ? <DailyLivenessCard profile={profile} /> : null}
						{profile.hasEnpProfile && profile.accountRoleBadge !== "enp" ? (
							<EnpCommissionCertificateCard profile={profile} />
						) : null}
					</div>
				) : undefined
			}
			signatureCard={<SavedSignatureCard />}
			walletCard={
				isClient ? (
					<div
						id="profile-wallet"
						className="bg-card border-border/80 scroll-mt-24 rounded-xl border p-5 shadow-sm empty:hidden"
					></div>
				) : undefined
			}
			sectionTabs={allowedProfileTabs}
			sectionTab={profileTab}
			onSectionTabChange={setProfileTab}
		/>
	)
}
