"use client"

import * as React from "react"
import { useSearchParams } from "next/navigation"
import { useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import { DEFAULT_REN_ENP_ACKNOWLEDGMENT_TEXT, type UserProfile } from "@repo/contracts"

import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/core/components/ui/card"
import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
import { Skeleton } from "@/core/components/ui/skeleton"
import { Textarea } from "@/core/components/ui/textarea"
import { TooltipProvider } from "@/core/components/ui/tooltip"
import { isValidPhoneInput, sanitizePhoneInput } from "@/core/lib/phone-input"
import { cn } from "@/core/lib/utils"
import { orpc } from "@/services/orpc/client"
import { useAuthProfileMeQuery } from "@/features/dashboard/api/dashboard.hooks"
import { FirmClientInviteQrCard } from "@/features/firm-client-invite/components/firm-client-invite-qr-card"
import { tourAnchors } from "@/features/guided-tours/lib/tour-ids"
import {
	downloadLmsCertificate,
	isLmsCertificateDownloadAvailable,
} from "@/features/integration/lib/lms-certificate-download"
import { useUpdateAuthProfileMutation } from "@/features/onboarding/api/profile-onboarding.hooks"
import { isNotarialCredentialsComplete } from "@/features/profile/lib/notarial-credentials-complete"
import { NOTARIAL_FIELD_HINTS } from "@/features/profile/lib/notarial-field-hints"
import {
	getNotarialFormFieldErrors,
	NOTARIAL_FIELD_DOM_IDS,
} from "@/features/profile/lib/validate-notarial-credentials"
import { TokensContent } from "@/features/tokens/components/tokens-content"

import { EditableCard } from "./editable-card"
import { EnpDocumentTypesCard } from "./enp-document-types-card"
import { EnpProfileCompleteCta } from "./enp-profile-complete-cta"
import { IdentityVerificationCard } from "./identity-verification-card"
import { NotarialCredentialField } from "./notarial-credential-field"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client vs NestedClient inference gap
const api = orpc as any

function roleDisplayLabel(role: string): string {
	switch (role) {
		case "enp":
			return "ENP"
		case "client":
			return "Principal"
		case "admin":
			return "Platform admin"
		case "sub_org_admin":
			return "Organization admin"
		default:
			return role
	}
}

function ReadOnlyField({ label, value, id }: { label: string; value: string; id?: string }) {
	return (
		<div id={id} className="min-w-0 scroll-mt-24 space-y-1">
			<p className="text-muted-foreground text-xs font-medium">{label}</p>
			<p className="min-w-0 text-sm [overflow-wrap:anywhere] break-words">{value || "—"}</p>
		</div>
	)
}

type ProfileFormState = {
	firstName: string
	middleName: string
	lastName: string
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
	mclePeriod: string
	mcleNumber: string
	mcleDate: string
	officeAddress: string
	residentialAddress: string
	commissionArea: string
	notarialAcknowledgmentText: string
}

type ProfileSkeletonVariant = "principal" | "enp"

const PERSONAL_FIELDS: Array<keyof ProfileFormState> = [
	"firstName",
	"middleName",
	"lastName",
	"email",
	"phone",
	"residentialAddress",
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
	"mclePeriod",
	"mcleNumber",
	"mcleDate",
	"officeAddress",
	"commissionArea",
]

const ACKNOWLEDGMENT_FIELDS: Array<keyof ProfileFormState> = ["notarialAcknowledgmentText"]

function emptyProfileForm(): ProfileFormState {
	return {
		firstName: "",
		middleName: "",
		lastName: "",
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
		mclePeriod: "",
		mcleNumber: "",
		mcleDate: "",
		officeAddress: "",
		residentialAddress: "",
		commissionArea: "",
		notarialAcknowledgmentText: "",
	}
}

function profileToForm(profile: UserProfile): ProfileFormState {
	const parts = profile.name.trim().split(/\s+/).filter(Boolean)
	const firstNameFromApi = profile.firstName?.trim()
	const middleNameFromApi = profile.middleName?.trim()
	const lastNameFromApi = profile.lastName?.trim()
	return {
		firstName: firstNameFromApi ?? parts[0] ?? "",
		middleName: middleNameFromApi ?? (parts.length > 2 ? parts.slice(1, -1).join(" ") : ""),
		lastName: lastNameFromApi ?? (parts.length > 1 ? (parts[parts.length - 1] ?? "") : ""),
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
		mclePeriod: profile.mclePeriod ?? "",
		mcleNumber: profile.mcleNumber ?? "",
		mcleDate: profile.mcleDate ?? "",
		officeAddress: profile.officeAddress ?? "",
		residentialAddress: profile.residentialAddress ?? "",
		commissionArea: profile.commissionArea ?? profile.regionProvinceCity ?? "",
		notarialAcknowledgmentText: profile.notarialAcknowledgmentText ?? "",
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
		<div className={isEnp ? "flex flex-col gap-5" : "space-y-6"} aria-busy="true">
			<span className="sr-only">Loading profile...</span>
			{isEnp ? (
				<>
					<div className="grid gap-4 lg:grid-cols-2">
						<ProfileCardSkeleton titleWidth="w-28" rows={2} />
						<ProfileCardSkeleton titleWidth="w-36" rows={3} />
					</div>
					<ProfileCardSkeleton titleWidth="w-44" rows={4} />
				</>
			) : (
				<>
					<ProfileCardSkeleton titleWidth="w-28" rows={1} />
					<ProfileCardSkeleton titleWidth="w-44" rows={4} />
				</>
			)}

			<ProfileCardSkeleton titleWidth="w-40" rows={isEnp ? 6 : 5} />

			{isEnp ? (
				<>
					<ProfileCardSkeleton titleWidth="w-44" rows={10} />
					<ProfileCardSkeleton titleWidth="w-52" rows={2} />
					<div className="grid gap-4 lg:grid-cols-3">
						<div className="lg:col-span-2">
							<ProfileCardSkeleton titleWidth="w-40" rows={4} />
						</div>
						<ProfileCardSkeleton titleWidth="w-28" rows={2} />
					</div>
				</>
			) : null}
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
	const profile = profileData as UserProfile | undefined
	const [form, setForm] = React.useState<ProfileFormState>(emptyProfileForm)
	const [savedFormSnapshot, setSavedFormSnapshot] =
		React.useState<ProfileFormState>(emptyProfileForm)
	const [notarialEditing, setNotarialEditing] = React.useState(false)
	const [acknowledgmentEditing, setAcknowledgmentEditing] = React.useState(false)
	const notarialFieldErrors = React.useMemo(() => getNotarialFormFieldErrors(form), [form])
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
		scrollToProfileSection("profile-notarial-credentials")
	}, [scrollToProfileSection])

	React.useEffect(() => {
		const focus = searchParams.get("focus")
		if (focus !== "kyc" && focus !== "notarial" && focus !== "tokens") return
		const targetId =
			focus === "kyc"
				? "profile-kyc-verification"
				: focus === "notarial"
					? "profile-notarial-credentials"
					: "profile-tokens"
		if (focus === "notarial") setNotarialEditing(true)
		scrollToProfileSection(targetId)
	}, [searchParams, scrollToProfileSection])

	function refetchProfile() {
		void queryClient.invalidateQueries({ queryKey: api.authProfile.me.queryOptions().queryKey })
		void refetch()
	}

	function update(field: keyof ProfileFormState, value: string) {
		setForm(prev => ({ ...prev, [field]: value }))
	}

	function resetFields(fields: Array<keyof ProfileFormState>) {
		setForm(previous => {
			const next = { ...previous }
			for (const field of fields) {
				next[field] = savedFormSnapshot[field]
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
		const nameLocked = profile?.identityStatus === "verified"
		if (!nameLocked && (!firstName || !lastName)) {
			toast.error("First name and last name are required.")
			return false
		}
		const name = [firstName, middleName, lastName].filter(Boolean).join(" ").trim()
		if (!isValidPhoneInput(form.phone)) {
			toast.error("Enter a valid Philippine mobile number before saving personal information.")
			return false
		}
		const showAddress = profile?.role === "client" || profile?.role === "enp"
		try {
			await updateProfile.mutateAsync({
				...(nameLocked
					? {}
					: {
							name,
							firstName,
							middleName,
							lastName,
						}),
				phone: form.phone.trim(),
				...(showAddress ? { residentialAddress: form.residentialAddress.trim() } : {}),
			})
			setSavedFormSnapshot(previous => ({
				...previous,
				...(nameLocked ? {} : { firstName, middleName, lastName }),
				email: form.email,
				phone: form.phone.trim(),
				...(showAddress ? { residentialAddress: form.residentialAddress } : {}),
			}))
			toast.success("Personal information saved")
			return true
		} catch {
			toast.error("Could not save personal information")
			return false
		}
	}

	const saveNotarial = async (): Promise<boolean> => {
		const fieldErrors = getNotarialFormFieldErrors(form)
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
				mclePeriod: form.mclePeriod.trim() || undefined,
				mcleNumber: form.mcleNumber.trim() || undefined,
				mcleDate: form.mcleDate.trim() || undefined,
				officeAddress: form.officeAddress.trim() || undefined,
				commissionArea: form.commissionArea.trim() || undefined,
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
				mclePeriod: form.mclePeriod.trim(),
				mcleNumber: form.mcleNumber.trim(),
				mcleDate: form.mcleDate.trim(),
				officeAddress: form.officeAddress.trim(),
				commissionArea: form.commissionArea.trim(),
			}))
			toast.success("Notarial credentials saved")
			return true
		} catch {
			toast.error("Could not save notarial credentials")
			return false
		}
	}

	const saveAcknowledgment = async (): Promise<boolean> => {
		if (form.notarialAcknowledgmentText.length > 8000) {
			toast.error("Acknowledgment text must be 8,000 characters or fewer.")
			return false
		}
		try {
			await updateProfile.mutateAsync({
				notarialAcknowledgmentText: form.notarialAcknowledgmentText,
			})
			setSavedFormSnapshot(previous => ({
				...previous,
				notarialAcknowledgmentText: form.notarialAcknowledgmentText.trim(),
			}))
			setForm(previous => ({
				...previous,
				notarialAcknowledgmentText: form.notarialAcknowledgmentText.trim(),
			}))
			toast.success("Notarial acknowledgment saved")
			return true
		} catch {
			toast.error("Could not save notarial acknowledgment")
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
	const isClient = profile.role === "client"
	const isEnpLike =
		profile.role === "enp" ||
		profile.role === "admin" ||
		profile.role === "super_admin" ||
		profile.role === "sub_org_admin"
	const isCertified = isEnp && profile.certificateStatus === "active"
	const showPersonalAddress = isClient || isEnp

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
								{roleDisplayLabel(profile.role)}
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
					<ReadOnlyField label="Role" value={roleDisplayLabel(profile.role)} />
				)}
			</CardContent>
		</Card>
	)

	return (
		<div className={isEnp ? "flex flex-col gap-5" : "space-y-6"}>
			{isEnp && !isNotarialCredentialsComplete(profile) ? (
				<EnpProfileCompleteCta profile={profile} onStartEditing={openNotarialCredentials} />
			) : null}
			{isEnp ? (
				<>
					<div className="grid items-stretch gap-4 lg:grid-cols-2">
						<div className="h-full">{accountTypeCard}</div>
						{profile.firmBranding ? (
							<div className="h-full">
								<FirmClientInviteQrCard
									orgName={profile.firmBranding.name}
									className="flex h-full flex-col"
								/>
							</div>
						) : (
							<div className="h-full">
								<IdentityVerificationCard
									profile={profile}
									onRefetch={refetchProfile}
									className="flex h-full flex-col"
								/>
							</div>
						)}
					</div>
					{profile.firmBranding ? (
						<IdentityVerificationCard profile={profile} onRefetch={refetchProfile} />
					) : null}
				</>
			) : (
				<>
					{accountTypeCard}
					{profile.role === "client" || isEnpLike ? (
						<IdentityVerificationCard profile={profile} onRefetch={refetchProfile} />
					) : null}
				</>
			)}

			{isEnp ? <TokensContent role="enp" /> : null}

			{/* Personal information */}
			<div id={tourAnchors.profilePersonal} className="scroll-mt-24">
				<EditableCard
					title="Personal Information"
					onSave={savePersonal}
					onCancel={() => resetFields(PERSONAL_FIELDS)}
				>
					{editing => {
						const nameLocked = profile.identityStatus === "verified"
						return editing ? (
							<div className="grid gap-4 sm:grid-cols-3">
								{nameLocked ? (
									<div className="text-muted-foreground text-xs sm:col-span-3">
										Name is locked to your verified government ID and cannot be edited.
									</div>
								) : null}
								<div className="space-y-1.5">
									<Label htmlFor="p-fn">First Name</Label>
									<Input
										id="p-fn"
										value={form.firstName}
										disabled={nameLocked}
										readOnly={nameLocked}
										onChange={e =>
											nameLocked
												? undefined
												: update("firstName", e.target.value.replace(/[^\p{L}\s'.-]/gu, ""))
										}
									/>
								</div>
								<div className="space-y-1.5">
									<Label htmlFor="p-mn">Middle Name</Label>
									<Input
										id="p-mn"
										value={form.middleName}
										disabled={nameLocked}
										readOnly={nameLocked}
										onChange={e =>
											nameLocked
												? undefined
												: update("middleName", e.target.value.replace(/[^\p{L}\s'.-]/gu, ""))
										}
									/>
								</div>
								<div className="space-y-1.5">
									<Label htmlFor="p-ln">Last Name</Label>
									<Input
										id="p-ln"
										value={form.lastName}
										disabled={nameLocked}
										readOnly={nameLocked}
										onChange={e =>
											nameLocked
												? undefined
												: update("lastName", e.target.value.replace(/[^\p{L}\s'.-]/gu, ""))
										}
									/>
								</div>
								<div className="space-y-1.5">
									<Label htmlFor="p-email">Email</Label>
									<Input
										id="p-email"
										type="email"
										value={form.email}
										onChange={e => update("email", e.target.value)}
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
								{showPersonalAddress ? (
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
							<div className="grid gap-4 sm:grid-cols-3">
								<ReadOnlyField label="First Name" value={form.firstName} />
								<ReadOnlyField label="Middle Name" value={form.middleName} />
								<ReadOnlyField label="Last Name" value={form.lastName} />
								<ReadOnlyField label="Email" value={form.email} />
								<ReadOnlyField label="Phone" value={form.phone} />
								{showPersonalAddress ? (
									<div className="sm:col-span-3">
										<ReadOnlyField label="Address" value={form.residentialAddress} />
									</div>
								) : null}
							</div>
						)
					}}
				</EditableCard>
			</div>

			{/* Notarial credentials — ENP only */}
			{isEnp && (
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
											These details are sent to DocOnChain when you create a signing project and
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
												label="Roll date"
												sample={NOTARIAL_FIELD_HINTS.rollDate}
												error={notarialFieldErrors.rollDate}
											>
												<Input
													id="nc-roll-date"
													type="date"
													value={form.rollDate}
													onChange={e => update("rollDate", e.target.value)}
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
												<Input
													id="nc-expiry"
													type="date"
													value={form.commissionExpiry}
													onChange={e => update("commissionExpiry", e.target.value)}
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
												<Input
													id="nc-ptr-date"
													type="date"
													value={form.ptrDate}
													onChange={e => update("ptrDate", e.target.value)}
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
											<NotarialCredentialField
												htmlFor="nc-mcle"
												label="MCLE compliance no."
												sample={NOTARIAL_FIELD_HINTS.mcleNumber}
												error={notarialFieldErrors.mcleNumber}
											>
												<Input
													id="nc-mcle"
													inputMode="numeric"
													autoComplete="off"
													value={form.mcleNumber}
													onChange={e => update("mcleNumber", e.target.value)}
												/>
											</NotarialCredentialField>
											<NotarialCredentialField
												htmlFor="nc-mcle-date"
												label="MCLE date"
												sample={NOTARIAL_FIELD_HINTS.mcleDate}
												error={notarialFieldErrors.mcleDate}
											>
												<Input
													id="nc-mcle-date"
													type="date"
													value={form.mcleDate}
													onChange={e => update("mcleDate", e.target.value)}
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
												htmlFor="nc-commission"
												label="Commission area"
												sample={NOTARIAL_FIELD_HINTS.commissionArea}
												error={notarialFieldErrors.commissionArea}
											>
												<Input
													id="nc-commission"
													value={form.commissionArea}
													onChange={e => update("commissionArea", e.target.value)}
												/>
											</NotarialCredentialField>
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
											label="Roll date"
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
										<ReadOnlyField
											id={tourAnchors.profileNcMclePeriod}
											label="MCLE compliance note"
											value={form.mclePeriod}
										/>
										<ReadOnlyField
											id={tourAnchors.profileNcMcle}
											label="MCLE compliance no."
											value={form.mcleNumber}
										/>
										<ReadOnlyField
											id={tourAnchors.profileNcMcleDate}
											label="MCLE date"
											value={form.mcleDate}
										/>
										<ReadOnlyField
											id={tourAnchors.profileNcOffice}
											label="Business / notary address"
											value={form.officeAddress}
										/>
										<ReadOnlyField
											id={tourAnchors.profileNcCommission}
											label="Commission area"
											value={form.commissionArea}
										/>
									</div>
								)
							}
						</EditableCard>
					</TooltipProvider>
				</div>
			)}

			{isEnp ? (
				<EditableCard
					title="Notarial acknowledgment"
					onSave={saveAcknowledgment}
					onCancel={() => resetFields(ACKNOWLEDGMENT_FIELDS)}
					editing={acknowledgmentEditing}
					onEditingChange={editing => {
						if (editing) {
							setForm(current =>
								current.notarialAcknowledgmentText.trim()
									? current
									: {
											...current,
											notarialAcknowledgmentText: DEFAULT_REN_ENP_ACKNOWLEDGMENT_TEXT,
										}
							)
						}
						setAcknowledgmentEditing(editing)
					}}
				>
					{editing =>
						editing ? (
							<div className="space-y-3">
								<p className="text-muted-foreground text-sm leading-relaxed">
									This statement is shown to the ENP, principal, and witnesses in the session lobby
									and meeting. Leave it blank and save to restore the platform's role-specific
									defaults.
								</p>
								<Textarea
									id="notarial-acknowledgment-text"
									rows={8}
									maxLength={8000}
									value={form.notarialAcknowledgmentText}
									onChange={e => update("notarialAcknowledgmentText", e.target.value)}
								/>
								<div className="flex flex-wrap items-center justify-between gap-2">
									<Button
										type="button"
										variant="outline"
										size="xs"
										onClick={() =>
											update("notarialAcknowledgmentText", DEFAULT_REN_ENP_ACKNOWLEDGMENT_TEXT)
										}
									>
										Restore default
									</Button>
									<p className="text-muted-foreground text-xs">
										{form.notarialAcknowledgmentText.length}/8000
									</p>
								</div>
							</div>
						) : form.notarialAcknowledgmentText.trim() ? (
							<p className="text-sm leading-relaxed whitespace-pre-wrap">
								{form.notarialAcknowledgmentText}
							</p>
						) : (
							<p className="text-muted-foreground text-sm leading-relaxed">
								Platform role-specific defaults are shown in the session lobby. Add custom wording
								to show the same statement to the ENP, principal, and witnesses.
							</p>
						)
					}
				</EditableCard>
			) : null}

			{isEnp && (
				<div className={cn("grid gap-4", isCertified ? "lg:grid-cols-3" : "grid-cols-1")}>
					<div
						id={tourAnchors.profileDocumentTypes}
						className={cn("scroll-mt-24", isCertified && "lg:col-span-2")}
					>
						<EnpDocumentTypesCard />
					</div>

					{isCertified ? (
						<Card className="border-border/80 shadow-sm">
							<CardHeader>
								<CardTitle>Certificate</CardTitle>
							</CardHeader>
							<CardContent className="space-y-4">
								<p className="text-muted-foreground text-sm">
									Your ENP certificate is available for download.
								</p>
								<Button
									variant="outline"
									className="w-full sm:w-auto"
									onClick={() => {
										if (isLmsCertificateDownloadAvailable(profile.certificateId)) {
											void downloadLmsCertificate()
											return
										}
										toast.message("Certificate PDF", {
											description: "Download will be available from your certification record.",
										})
									}}
								>
									Download my certificate
								</Button>
							</CardContent>
						</Card>
					) : null}
				</div>
			)}
		</div>
	)
}
