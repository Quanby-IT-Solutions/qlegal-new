"use client"

import * as React from "react"
import type { Route } from "next"
import Link from "next/link"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import {
	ArrowRight01Icon,
	HelpCircleFreeIcons,
	Logout01FreeIcons,
	Notification03FreeIcons,
	SecurityCheckFreeIcons,
	Shield01FreeIcons,
	Sun01Icon,
	TextFontIcon,
	UserCircleFreeIcons,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { toast } from "sonner"

import { getPasswordPolicyError } from "@repo/auth/password-policy"
import type { UserProfile } from "@repo/contracts"

import { brand } from "@/core/brand/brand"
import { ThemeSwitcher } from "@/core/components/mode-toggle"
import { ErrorState, LoadingState } from "@/core/components/shared-states"
import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/core/components/ui/card"
import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
import { RadioGroup, RadioGroupItem } from "@/core/components/ui/radio-group"
import { Separator } from "@/core/components/ui/separator"
import { Switch } from "@/core/components/ui/switch"
import {
	defaultFontSizePreference,
	loadFontSizePreference,
	saveFontSizePreference,
	type FontSizePreference,
} from "@/core/lib/font-size-preference"
import { isValidPhoneInput, sanitizePhoneInput } from "@/core/lib/phone-input"
import { cn } from "@/core/lib/utils"
import { useSignOutMutation } from "@/features/auth/api/session.hooks"
import { PasswordInput } from "@/features/auth/components/password-input"
import { PasswordRequirements } from "@/features/auth/components/password-requirements"
import { useAuthProfileMeQuery } from "@/features/dashboard/api/dashboard.hooks"
import { useUpdateAuthProfileMutation } from "@/features/onboarding/api/profile-onboarding.hooks"
import { ConnectedAppsCard } from "@/features/partner-connect/components/connected-apps-card"
import {
	accountRoleBadgeLongLabel,
	resolveProfileAccountRoleBadge,
} from "@/features/profile/lib/account-role-badge"
import { profilePath } from "@/features/profile/lib/profile-routes"
import {
	useChangePasswordMutation,
	useEmailMfaPreferenceQuery,
	useEmailMfaStatusQuery,
	useLinkedAccountsQuery,
	useRequestEmailMfaOtpMutation,
	useRevokeOtherSessionsMutation,
	useSetEmailMfaPreferenceMutation,
} from "@/features/settings/api/settings.hooks"
import { GoogleCalendarCard } from "@/features/settings/components/google-calendar-card"
import {
	getDesktopNotificationPermission,
	requestDesktopNotificationPermission,
	showTestDesktopNotification,
} from "@/features/settings/lib/desktop-notifications"
import {
	defaultNotificationPreferences,
	loadNotificationPreferences,
	saveNotificationPreferences,
	type DocumentUploadAlertMode,
	type NotificationPreferences,
} from "@/features/settings/lib/notification-preferences"
import { env } from "@/env"

type SettingsSection =
	| "account"
	| "security"
	| "appearance"
	| "notifications"
	| "practice"
	| "support"

type SettingsAccountField =
	| "firstName"
	| "lastName"
	| "phone"
	| "organization"
	| "position"
	| "namePrefix"

type SettingsAccountErrors = Partial<Record<SettingsAccountField, string>>

const BASE_SECTIONS: { id: SettingsSection; label: string; icon: typeof UserCircleFreeIcons }[] = [
	{ id: "account", label: "Account", icon: UserCircleFreeIcons },
	{ id: "security", label: "Security", icon: Shield01FreeIcons },
	{ id: "appearance", label: "Appearance", icon: Sun01Icon },
	{ id: "notifications", label: "Notifications", icon: Notification03FreeIcons },
	{ id: "support", label: "Support", icon: HelpCircleFreeIcons },
]

const ACCOUNT_FIELD_IDS: Record<SettingsAccountField, string> = {
	firstName: "settings-first-name",
	lastName: "settings-last-name",
	phone: "settings-phone",
	organization: "settings-organization",
	position: "settings-position",
	namePrefix: "settings-p refix",
}

function getAccountFieldErrorId(field: SettingsAccountField) {
	return `${ACCOUNT_FIELD_IDS[field]}-error`
}

function sanitizeAccountName(value: string) {
	return value.replace(/[^\p{L}\s'.-]/gu, "")
}

function validateAccountForm({
	firstName,
	lastName,
	phone,
}: {
	firstName: string
	lastName: string
	phone: string
}) {
	const errors: SettingsAccountErrors = {}

	if (!firstName.trim()) {
		errors.firstName = "First name is required."
	}
	if (!lastName.trim()) {
		errors.lastName = "Last name is required."
	}

	if (!isValidPhoneInput(phone)) {
		errors.phone =
			"Enter a valid phone number using digits only (optional + and spaces/dashes, 10–15 digits)."
	}

	return errors
}

function roleLabel(
	profile: Pick<UserProfile, "role" | "accountRoleBadge" | "hasEnpProfile">
): string {
	if (
		profile.role === "admin" ||
		profile.role === "super_admin" ||
		profile.role === "sub_org_admin" ||
		profile.role === "warehouse" ||
		profile.role === "secretary" ||
		profile.role === "accounting" ||
		profile.role === "sales"
	) {
		switch (profile.role) {
			case "admin":
				return "Electronic Notary Administrator"
			case "super_admin":
				return "Super Admin"
			case "sub_org_admin":
				return "Organization Admin"
			case "warehouse":
				return "Token Warehouse"
			default:
				return profile.role
		}
	}
	return accountRoleBadgeLongLabel(resolveProfileAccountRoleBadge(profile))
}

function SettingsNavLink({
	section,
	label,
	icon,
	active,
	onSelect,
}: {
	section: SettingsSection
	label: string
	icon: typeof UserCircleFreeIcons
	active: boolean
	onSelect: (section: SettingsSection) => void
}) {
	return (
		<button
			type="button"
			onClick={() => onSelect(section)}
			className={cn(
				"flex shrink-0 items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm whitespace-nowrap transition-colors lg:w-full",
				active
					? "bg-primary/10 text-primary font-medium"
					: "text-muted-foreground hover:bg-muted hover:text-foreground"
			)}
		>
			<HugeiconsIcon icon={icon} className="size-4 shrink-0" strokeWidth={2} />
			{label}
		</button>
	)
}

function PreferenceRow({
	label,
	description,
	checked,
	onCheckedChange,
	disabled,
}: {
	label: string
	description: string
	checked: boolean
	onCheckedChange: (checked: boolean) => void
	disabled?: boolean
}) {
	return (
		<div className="flex items-start justify-between gap-4 py-3">
			<div className="space-y-0.5">
				<p className="text-sm font-medium">{label}</p>
				<p className="text-muted-foreground text-xs">{description}</p>
			</div>
			<Switch checked={checked} onCheckedChange={onCheckedChange} disabled={disabled} />
		</div>
	)
}

export function SettingsPageContent() {
	const router = useRouter()
	const pathname = usePathname()
	const searchParams = useSearchParams()
	const profileQuery = useAuthProfileMeQuery()
	const updateProfile = useUpdateAuthProfileMutation()
	const changePassword = useChangePasswordMutation()
	const revokeSessions = useRevokeOtherSessionsMutation()
	const requestMfaOtp = useRequestEmailMfaOtpMutation()
	const signOut = useSignOutMutation()
	const linkedAccountsQuery = useLinkedAccountsQuery()
	const mfaStatusQuery = useEmailMfaStatusQuery()
	const mfaPreferenceQuery = useEmailMfaPreferenceQuery()
	const setMfaPreference = useSetEmailMfaPreferenceMutation()

	const profile = profileQuery.data as UserProfile | undefined
	const isEnp = profile?.role === "enp"

	const sections = React.useMemo(() => {
		if (!isEnp) return BASE_SECTIONS
		return [
			...BASE_SECTIONS.slice(0, 4),
			{ id: "practice" as const, label: "ENP Practice", icon: SecurityCheckFreeIcons },
			...BASE_SECTIONS.slice(4),
		]
	}, [isEnp])

	const initialSection = (searchParams.get("section") as SettingsSection | null) ?? "account"
	const [activeSection, setActiveSection] = React.useState<SettingsSection>(
		sections.some(s => s.id === initialSection) ? initialSection : "account"
	)

	const [firstName, setFirstName] = React.useState("")
	const [middleName, setMiddleName] = React.useState("")
	const [lastName, setLastName] = React.useState("")
	const [phone, setPhone] = React.useState("")
	const [organization, setOrganization] = React.useState("")
	const [position, setPosition] = React.useState("")
	const [namePrefix, setNamePrefix] = React.useState("")
	const [currentPassword, setCurrentPassword] = React.useState("")
	const [newPassword, setNewPassword] = React.useState("")
	const [confirmPassword, setConfirmPassword] = React.useState("")
	const [notificationPrefs, setNotificationPrefs] = React.useState<NotificationPreferences>(
		defaultNotificationPreferences
	)
	const [fontSize, setFontSize] = React.useState<FontSizePreference>(defaultFontSizePreference)
	const [desktopPermission, setDesktopPermission] = React.useState<
		NotificationPermission | "unsupported"
	>("default")
	const [accountErrors, setAccountErrors] = React.useState<SettingsAccountErrors>({})

	function clearAccountError(field: SettingsAccountField) {
		setAccountErrors(previous => {
			if (!previous[field]) return previous
			const next = { ...previous }
			delete next[field]
			return next
		})
	}

	React.useEffect(() => {
		setNotificationPrefs(loadNotificationPreferences())
		setFontSize(loadFontSizePreference())
		setDesktopPermission(getDesktopNotificationPermission())
	}, [])

	React.useEffect(() => {
		if (!profile) return
		setFirstName(profile.firstName?.trim() ?? "")
		setMiddleName(profile.middleName?.trim() ?? "")
		setLastName(profile.lastName?.trim() ?? "")
		setPhone(sanitizePhoneInput(profile.phone ?? ""))
		setOrganization(profile.organization ?? "")
		setPosition(profile.position ?? "")
		setNamePrefix(profile.namePrefix ?? "")
	}, [profile])

	React.useEffect(() => {
		const nextSection = sections.some(section => section.id === initialSection)
			? initialSection
			: "account"
		setActiveSection(current => (current === nextSection ? current : nextSection))
	}, [initialSection, sections])

	const hasCredentialAccount =
		linkedAccountsQuery.data?.some(
			account => account.providerId === "credential" || account.providerId === "email"
		) ?? false

	const accountHasErrors = Object.keys(accountErrors).length > 0

	async function ensureDesktopNotificationPermission() {
		const permission = await requestDesktopNotificationPermission()
		setDesktopPermission(permission)
		if (permission === "granted") {
			toast.success("Desktop notifications enabled")
		} else if (permission === "denied") {
			toast.error("Desktop notifications blocked — allow them in your browser settings.")
		} else if (permission === "unsupported") {
			toast.error("This browser does not support desktop notifications.")
		}
		return permission
	}

	async function handleTestDesktopNotification() {
		const result = await showTestDesktopNotification()
		setDesktopPermission(getDesktopNotificationPermission())
		if (result.ok) {
			toast.success("Test notification sent — check near the Windows system tray (bottom-right).")
			return
		}

		switch (result.reason) {
			case "denied":
				toast.error(
					"Notifications are blocked for this site. Click the lock icon in the address bar → Site settings → Notifications → Allow, then try again."
				)
				break
			case "dismissed":
				toast.error(
					"Permission was not granted. Click Allow (or the browser prompt), choose Allow, then Send test again."
				)
				break
			case "insecure":
				toast.error(
					result.detail ??
						"Use http://localhost or https — desktop notifications are blocked on insecure origins."
				)
				break
			case "unsupported":
				toast.error("This browser does not support desktop notifications.")
				break
			default:
				toast.error(
					result.detail
						? `Desktop notification failed: ${result.detail}`
						: "Could not show a desktop notification. Check Windows notification settings for this browser."
				)
		}
	}

	function updateNotificationPref<K extends keyof NotificationPreferences>(
		key: K,
		value: NotificationPreferences[K]
	) {
		const next = { ...notificationPrefs, [key]: value }
		setNotificationPrefs(next)
		saveNotificationPreferences(next)
		toast.success("Notification preference saved")

		if (key === "documentUpdates" && value === true) {
			void ensureDesktopNotificationPermission()
		}
	}

	function handleSectionChange(section: SettingsSection) {
		setActiveSection(section)
		const params = new URLSearchParams(searchParams.toString())
		params.set("section", section)
		router.replace(`${pathname}?${params.toString()}`, { scroll: false })
	}

	async function handleSaveAccount() {
		const nextErrors = validateAccountForm({
			firstName,
			lastName,
			phone,
		})
		setAccountErrors(nextErrors)

		if (Object.keys(nextErrors).length > 0) {
			const firstField = Object.keys(nextErrors)[0] as SettingsAccountField
			document.getElementById(ACCOUNT_FIELD_IDS[firstField])?.focus()
			toast.error(nextErrors[firstField] ?? "Please fix the highlighted fields.")
			return
		}
		try {
			await updateProfile.mutateAsync({
				firstName: firstName.trim(),
				middleName: middleName.trim(),
				lastName: lastName.trim(),
				phone: phone.trim(),
				...(profile?.role === "client"
					? {
							organization: organization.trim(),
							position: position.trim(),
						}
					: {}),
				...(profile?.role === "enp" ? { namePrefix: namePrefix.trim() } : {}),
			})
			setAccountErrors({})
			toast.success("Account settings saved")
		} catch (error) {
			toast.error(error instanceof Error ? error.message : "Could not save account settings")
		}
	}

	async function handleChangePassword() {
		if (!currentPassword || !newPassword) {
			toast.error("Enter your current and new password")
			return
		}
		const passwordPolicyError = getPasswordPolicyError(newPassword)
		if (passwordPolicyError) {
			toast.error(passwordPolicyError)
			return
		}
		if (newPassword !== confirmPassword) {
			toast.error("New passwords do not match")
			return
		}
		try {
			await changePassword.mutateAsync({ currentPassword, newPassword })
			setCurrentPassword("")
			setNewPassword("")
			setConfirmPassword("")
			toast.success("Password updated")
		} catch (error) {
			toast.error(error instanceof Error ? error.message : "Could not change password")
		}
	}

	if (profileQuery.isPending) {
		return <LoadingState message="Loading settings…" />
	}

	if (profileQuery.isError || !profile) {
		return (
			<ErrorState message="Could not load your settings." onRetry={() => profileQuery.refetch()} />
		)
	}

	const mfaStatus = mfaStatusQuery.data
	const mfaVerified = mfaStatus?.mfaVerified ?? true
	const mfaEnabled = mfaPreferenceQuery.data?.enabled ?? mfaStatus?.enabled ?? false

	return (
		<div className="grid w-full max-w-full min-w-0 gap-6 overflow-x-hidden lg:grid-cols-[220px_minmax(0,1fr)] lg:gap-8">
			<nav className="min-w-0 lg:sticky lg:top-20 lg:self-start">
				<p className="text-muted-foreground mb-2 hidden px-3 text-[0.6875rem] font-semibold tracking-wide uppercase lg:block">
					Settings
				</p>
				<div className="flex w-full max-w-full gap-1 overflow-x-auto pb-1 lg:flex-col lg:overflow-visible lg:pb-0">
					{sections.map(section => (
						<SettingsNavLink
							key={section.id}
							section={section.id}
							label={section.label}
							icon={section.icon}
							active={activeSection === section.id}
							onSelect={handleSectionChange}
						/>
					))}
				</div>
			</nav>

			<div className="max-w-full min-w-0 space-y-6">
				{activeSection === "account" && (
					<Card>
						<CardHeader>
							<CardTitle>Account</CardTitle>
							<CardDescription>
								Update how your name and contact details appear across {brand.shortName}.
							</CardDescription>
						</CardHeader>
						<CardContent className="space-y-4">
							<div className="border-border/60 bg-muted/30 text-muted-foreground rounded-xl border px-4 py-3 text-xs">
								Keep your name and contact details clean and readable. Phone numbers are stored as
								digits only.
							</div>
							<div className="grid gap-4 sm:grid-cols-2">
								<div className="grid gap-4 sm:col-span-2 sm:grid-cols-3">
									<div className="space-y-2">
										<Label htmlFor="settings-first-name">First name</Label>
										<Input
											id="settings-first-name"
											value={firstName}
											onChange={e => {
												setFirstName(sanitizeAccountName(e.target.value))
												clearAccountError("firstName")
											}}
											autoComplete="given-name"
											aria-invalid={accountErrors.firstName ? true : undefined}
											aria-describedby={
												accountErrors.firstName ? getAccountFieldErrorId("firstName") : undefined
											}
										/>
										{accountErrors.firstName ? (
											<p
												id={getAccountFieldErrorId("firstName")}
												className="text-destructive text-xs"
											>
												{accountErrors.firstName}
											</p>
										) : null}
									</div>
									<div className="space-y-2">
										<Label htmlFor="settings-middle-name">Middle name</Label>
										<Input
											id="settings-middle-name"
											value={middleName}
											onChange={e => setMiddleName(sanitizeAccountName(e.target.value))}
											autoComplete="additional-name"
										/>
									</div>
									<div className="space-y-2">
										<Label htmlFor="settings-last-name">Last name</Label>
										<Input
											id="settings-last-name"
											value={lastName}
											onChange={e => {
												setLastName(sanitizeAccountName(e.target.value))
												clearAccountError("lastName")
											}}
											autoComplete="family-name"
											aria-invalid={accountErrors.lastName ? true : undefined}
											aria-describedby={
												accountErrors.lastName ? getAccountFieldErrorId("lastName") : undefined
											}
										/>
										{accountErrors.lastName ? (
											<p
												id={getAccountFieldErrorId("lastName")}
												className="text-destructive text-xs"
											>
												{accountErrors.lastName}
											</p>
										) : null}
									</div>
								</div>
								<div className="space-y-2 sm:col-span-2">
									<Label htmlFor="settings-email">Email</Label>
									<div className="flex min-w-0 items-center gap-2">
										<Input
											id="settings-email"
											value={profile.email}
											readOnly
											className="bg-muted/50 min-w-0"
										/>
										<Badge variant={profile.emailVerified ? "default" : "outline"}>
											{profile.emailVerified ? "Verified" : "Unverified"}
										</Badge>
									</div>
									<p className="text-muted-foreground text-xs">
										Email changes are managed by your sign-in provider. Contact support if you need
										help updating it.
									</p>
								</div>
								<div className="space-y-2">
									<Label htmlFor="settings-phone">Phone</Label>
									<Input
										id="settings-phone"
										type="tel"
										inputMode="tel"
										autoComplete="tel"
										value={phone}
										maxLength={32}
										onChange={e => {
											setPhone(sanitizePhoneInput(e.target.value))
											clearAccountError("phone")
										}}
										placeholder="+63 9XX XXX XXXX"
										pattern="^\+?[\d\s\-()]*$"
										title="Use numbers only. Optional + and spaces or dashes are allowed."
										aria-invalid={accountErrors.phone ? true : undefined}
										aria-describedby={
											accountErrors.phone ? getAccountFieldErrorId("phone") : undefined
										}
									/>
									<p className="text-muted-foreground text-xs">
										Numbers only. Optional + and spaces or dashes are allowed.
									</p>
									{accountErrors.phone ? (
										<p id={getAccountFieldErrorId("phone")} className="text-destructive text-xs">
											{accountErrors.phone}
										</p>
									) : null}
								</div>
								<div className="space-y-2">
									<Label>Account type</Label>
									<Input value={roleLabel(profile)} readOnly className="bg-muted/50" />
								</div>
								{profile.role === "client" ? (
									<>
										<div className="space-y-2">
											<Label htmlFor="settings-organization">Organization</Label>
											<Input
												id="settings-organization"
												value={organization}
												onChange={e => {
													setOrganization(e.target.value)
													clearAccountError("organization")
												}}
												placeholder="Company or institution"
											/>
										</div>
										<div className="space-y-2">
											<Label htmlFor="settings-position">Position</Label>
											<Input
												id="settings-position"
												value={position}
												onChange={e => {
													setPosition(e.target.value)
													clearAccountError("position")
												}}
												placeholder="Your role or title"
											/>
										</div>
									</>
								) : null}
								{profile.role === "enp" ? (
									<div className="space-y-2 sm:col-span-2">
										<Label htmlFor="settings-prefix">Name prefix</Label>
										<Input
											id="settings-prefix"
											value={namePrefix}
											onChange={e => {
												setNamePrefix(e.target.value)
												clearAccountError("namePrefix")
											}}
											placeholder="Atty."
											aria-invalid={accountErrors.namePrefix ? true : undefined}
											aria-describedby={
												accountErrors.namePrefix ? getAccountFieldErrorId("namePrefix") : undefined
											}
										/>
										{accountErrors.namePrefix ? (
											<p
												id={getAccountFieldErrorId("namePrefix")}
												className="text-destructive text-xs"
											>
												{accountErrors.namePrefix}
											</p>
										) : null}
									</div>
								) : null}
							</div>
							<div className="flex justify-end">
								<Button
									onClick={handleSaveAccount}
									disabled={updateProfile.isPending || accountHasErrors}
								>
									{updateProfile.isPending ? "Saving…" : "Save changes"}
								</Button>
							</div>
						</CardContent>
					</Card>
				)}

				{activeSection === "account" &&
				(profile?.role === "enp" || profile?.role === "secretary") ? (
					<GoogleCalendarCard />
				) : null}

				{activeSection === "security" && (
					<div className="space-y-6">
						<ConnectedAppsCard />
						<Card>
							<CardHeader>
								<CardTitle>Email verification (MFA)</CardTitle>
								<CardDescription>
									Require a one-time code by email when you sign in to protect your account.
								</CardDescription>
							</CardHeader>
							<CardContent className="space-y-4">
								<div className="flex flex-col gap-3 rounded-md border p-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
									<div className="min-w-0 space-y-0.5">
										<p className="text-sm font-semibold">
											{mfaEnabled ? "Email MFA is on" : "Email MFA is off"}
										</p>
										<p className="text-muted-foreground text-xs">
											{mfaEnabled
												? "You will be asked for a code on each new sign-in."
												: "Sign-in will not require an email code."}
										</p>
									</div>
									<Switch
										checked={mfaEnabled}
										disabled={mfaPreferenceQuery.isPending || setMfaPreference.isPending}
										onCheckedChange={next => {
											void setMfaPreference
												.mutateAsync({ enabled: next })
												.then(() => {
													toast.success(next ? "Email MFA enabled" : "Email MFA disabled")
												})
												.catch(() => {
													toast.error("Could not update email MFA setting")
												})
										}}
										aria-label="Toggle email MFA"
										className="self-start sm:self-auto"
									/>
								</div>
								{mfaEnabled ? (
									<>
										<div className="flex flex-wrap items-center gap-2">
											<Badge variant={mfaVerified ? "default" : "secondary"}>
												{mfaVerified ? "Verified this session" : "Verification required"}
											</Badge>
											{mfaStatusQuery.isLoading ? (
												<span className="text-muted-foreground text-xs">Checking status…</span>
											) : null}
										</div>
										<p className="text-muted-foreground text-sm">
											If you were redirected to MFA during login, complete verification there. You
											can request a new code from this page if needed.
										</p>
										<div className="grid gap-2 sm:flex sm:flex-wrap">
											<Button
												variant="outline"
												size="sm"
												className="w-full sm:w-auto"
												disabled={requestMfaOtp.isPending}
												onClick={() => {
													requestMfaOtp.mutate(undefined, {
														onSuccess: () => toast.success("Verification code sent to your email"),
														onError: () => toast.error("Could not send verification code"),
													})
												}}
											>
												{requestMfaOtp.isPending ? "Sending…" : "Send verification code"}
											</Button>
											<Button
												variant="outline"
												size="sm"
												className="w-full sm:w-auto"
												nativeButton={false}
												render={<Link href="/mfa" />}
											>
												Open MFA page
											</Button>
										</div>
									</>
								) : null}
							</CardContent>
						</Card>

						<Card>
							<CardHeader>
								<CardTitle>Password</CardTitle>
								<CardDescription>
									{hasCredentialAccount
										? "Update the password you use to sign in with email."
										: "Your account uses Google sign-in. Password changes apply only to email/password accounts."}
								</CardDescription>
							</CardHeader>
							<CardContent className="space-y-4">
								{hasCredentialAccount ? (
									<>
										<div className="space-y-2">
											<Label htmlFor="current-password">Current password</Label>
											<PasswordInput
												id="current-password"
												value={currentPassword}
												onChange={e => setCurrentPassword(e.target.value)}
												autoComplete="current-password"
											/>
										</div>
										<div className="grid gap-4 sm:grid-cols-2">
											<div className="space-y-2">
												<Label htmlFor="new-password">New password</Label>
												<PasswordInput
													id="new-password"
													value={newPassword}
													onChange={e => setNewPassword(e.target.value)}
													autoComplete="new-password"
													aria-describedby="new-password-requirements"
												/>
											</div>
											<div className="space-y-2">
												<Label htmlFor="confirm-password">Confirm new password</Label>
												<PasswordInput
													id="confirm-password"
													value={confirmPassword}
													onChange={e => setConfirmPassword(e.target.value)}
													autoComplete="new-password"
												/>
											</div>
										</div>
										<PasswordRequirements id="new-password-requirements" password={newPassword} />
										<div className="flex justify-end">
											<Button onClick={handleChangePassword} disabled={changePassword.isPending}>
												{changePassword.isPending ? "Updating…" : "Update password"}
											</Button>
										</div>
									</>
								) : (
									<p className="text-muted-foreground text-sm">
										Continue using Google to sign in, or contact support if you need to add a
										password to your account.
									</p>
								)}
							</CardContent>
						</Card>

						<Card>
							<CardHeader>
								<CardTitle>Compliance & identity</CardTitle>
								<CardDescription>
									Manage government ID verification and compliance details on your profile.
								</CardDescription>
							</CardHeader>
							<CardContent className="grid gap-2 sm:flex sm:flex-wrap">
								<Button
									variant="outline"
									size="sm"
									className="w-full sm:w-auto"
									nativeButton={false}
									render={<Link href={profilePath(profile.role, { focus: "kyc" })} />}
								>
									Identity verification
								</Button>
								{isEnp ? (
									<Button
										variant="outline"
										size="sm"
										className="w-full sm:w-auto"
										nativeButton={false}
										render={<Link href={profilePath(profile.role, { focus: "notarial" })} />}
									>
										Notarial credentials
									</Button>
								) : null}
							</CardContent>
						</Card>

						<Card>
							<CardHeader>
								<CardTitle>Sessions</CardTitle>
								<CardDescription>
									Sign out of other devices or end your current session.
								</CardDescription>
							</CardHeader>
							<CardContent className="grid gap-2 sm:flex sm:flex-wrap">
								<Button
									variant="outline"
									size="sm"
									className="w-full sm:w-auto"
									disabled={revokeSessions.isPending}
									onClick={() => {
										revokeSessions.mutate(undefined, {
											onSuccess: () => toast.success("Signed out of other devices"),
											onError: () => toast.error("Could not revoke other sessions"),
										})
									}}
								>
									{revokeSessions.isPending ? "Revoking…" : "Sign out other devices"}
								</Button>
								<Button
									variant="destructive"
									size="sm"
									className="w-full sm:w-auto"
									disabled={signOut.isPending}
									onClick={() => signOut.mutate()}
								>
									<HugeiconsIcon icon={Logout01FreeIcons} className="size-4" strokeWidth={2} />
									{signOut.isPending ? "Signing out…" : "Sign out"}
								</Button>
							</CardContent>
						</Card>
					</div>
				)}

				{activeSection === "appearance" && (
					<Card>
						<CardHeader>
							<CardTitle>Appearance</CardTitle>
							<CardDescription>
								Choose how {brand.shortName} looks on this device. Your preferences are saved
								locally.
							</CardDescription>
						</CardHeader>
						<CardContent className="space-y-4">
							<div className="flex flex-col gap-3 rounded-lg border p-4 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
								<div className="flex items-center gap-3">
									<div className="bg-muted flex size-10 items-center justify-center rounded-lg">
										<HugeiconsIcon icon={Sun01Icon} className="size-5" strokeWidth={2} />
									</div>
									<div>
										<p className="text-sm font-medium">Theme</p>
										<p className="text-muted-foreground text-xs">
											Tap to switch between light and dark
										</p>
									</div>
								</div>
								<div className="self-start sm:self-auto">
									<ThemeSwitcher />
								</div>
							</div>
							<div className="space-y-3 rounded-lg border p-4">
								<div className="flex items-center gap-3">
									<div className="bg-muted flex size-10 items-center justify-center rounded-lg">
										<HugeiconsIcon icon={TextFontIcon} className="size-5" strokeWidth={2} />
									</div>
									<div>
										<p className="text-sm font-medium">Text size</p>
										<p className="text-muted-foreground text-xs">
											Scales text across {brand.shortName}. Documents keep their own zoom.
										</p>
									</div>
								</div>
								<RadioGroup
									value={fontSize}
									onValueChange={value => {
										const next = value as FontSizePreference
										setFontSize(next)
										saveFontSizePreference(next)
									}}
									className="grid gap-2 sm:grid-cols-3"
								>
									{(
										[
											{ value: "small", label: "Small", sampleClassName: "text-xs" },
											{ value: "normal", label: "Normal", sampleClassName: "text-sm" },
											{ value: "large", label: "Large", sampleClassName: "text-base" },
										] as const
									).map(option => (
										<Label
											key={option.value}
											htmlFor={`font-size-${option.value}`}
											className="has-data-checked:border-primary flex cursor-pointer items-center gap-3 rounded-lg border px-3 py-2.5"
										>
											<RadioGroupItem value={option.value} id={`font-size-${option.value}`} />
											<span className={option.sampleClassName}>{option.label}</span>
										</Label>
									))}
								</RadioGroup>
							</div>
						</CardContent>
					</Card>
				)}

				{activeSection === "notifications" && (
					<Card>
						<CardHeader>
							<CardTitle>Notifications</CardTitle>
							<CardDescription>
								Choose which alerts you want to see. Preferences are saved on this browser until
								server-side notification settings are available.
							</CardDescription>
						</CardHeader>
						<CardContent className="divide-y">
							<PreferenceRow
								label="Appointment reminders"
								description="Upcoming sessions, quote payments, confirmations, and schedule changes."
								checked={notificationPrefs.appointmentReminders}
								onCheckedChange={checked => updateNotificationPref("appointmentReminders", checked)}
							/>
							<PreferenceRow
								label="Document updates"
								description="In-app toast, desktop notification (bottom-right), and bell alerts when a client uploads documents."
								checked={notificationPrefs.documentUpdates}
								onCheckedChange={checked => updateNotificationPref("documentUpdates", checked)}
							/>
							{isEnp && notificationPrefs.documentUpdates ? (
								<div className="flex flex-wrap items-center justify-between gap-3 py-3">
									<div className="space-y-0.5">
										<p className="text-sm font-medium">Desktop notifications</p>
										<p className="text-muted-foreground text-xs">
											{desktopPermission === "granted"
												? "Allowed — Windows will show alerts near the system tray."
												: desktopPermission === "denied"
													? "Blocked in this browser. Enable notifications for this site to see desktop alerts."
													: desktopPermission === "unsupported"
														? "Not supported in this browser."
														: "Allow browser permission so alerts appear on your desktop."}
										</p>
									</div>
									<div className="flex flex-wrap gap-2">
										{desktopPermission !== "granted" && desktopPermission !== "unsupported" ? (
											<Button
												type="button"
												variant="outline"
												size="sm"
												onClick={() => void ensureDesktopNotificationPermission()}
											>
												Allow
											</Button>
										) : null}
										<Button
											type="button"
											variant="outline"
											size="sm"
											onClick={() => void handleTestDesktopNotification()}
										>
											Send test
										</Button>
									</div>
								</div>
							) : null}
							{isEnp ? (
								<div className="space-y-3 py-3">
									<div className="space-y-0.5">
										<p className="text-sm font-medium">Upload audio alert</p>
										<p className="text-muted-foreground text-xs">
											Play a sound or short voice with the toast when a principal uploads a document
											or pays a quote.
										</p>
									</div>
									<RadioGroup
										value={notificationPrefs.documentUploadAlert}
										disabled={!notificationPrefs.documentUpdates}
										onValueChange={value =>
											updateNotificationPref(
												"documentUploadAlert",
												value as DocumentUploadAlertMode
											)
										}
										className="gap-2"
									>
										{(
											[
												{
													value: "sound",
													label: "Notification sound",
													description: "Loud chime (default).",
												},
												{
													value: "voice",
													label: "Voice",
													description: 'Says "New upload." or "Quote paid."',
												},
												{
													value: "off",
													label: "Off",
													description: "Toast and bell only — no audio.",
												},
											] as const
										).map(option => (
											<div
												key={option.value}
												className="flex items-start gap-3 rounded-lg border px-3 py-2.5"
											>
												<RadioGroupItem
													value={option.value}
													id={`upload-alert-${option.value}`}
													aria-label={option.label}
													disabled={!notificationPrefs.documentUpdates}
													className="mt-0.5"
												/>
												<div className="space-y-0.5">
													<Label htmlFor={`upload-alert-${option.value}`}>{option.label}</Label>
													<p className="text-muted-foreground text-xs">{option.description}</p>
												</div>
											</div>
										))}
									</RadioGroup>
								</div>
							) : null}
							<PreferenceRow
								label="Session alerts"
								description="Lobby invites, witness joins, and live session events."
								checked={notificationPrefs.sessionAlerts}
								onCheckedChange={checked => updateNotificationPref("sessionAlerts", checked)}
							/>
							<PreferenceRow
								label="Weekly email digest"
								description="A summary of activity sent to your inbox."
								checked={notificationPrefs.emailDigest}
								onCheckedChange={checked => updateNotificationPref("emailDigest", checked)}
							/>
						</CardContent>
					</Card>
				)}

				{activeSection === "practice" && isEnp && (
					<Card>
						<CardHeader>
							<CardTitle>ENP practice</CardTitle>
							<CardDescription>
								Professional notary settings are managed on your profile. Jump to the section you
								need.
							</CardDescription>
						</CardHeader>
						<CardContent className="space-y-3">
							{[
								{
									title: "Notarial credentials",
									description: "Roll number, commission, PTR, IBP, MCLE, and practice addresses.",
									href: "/profile?focus=notarial" as Route,
								},
								{
									title: "Identity verification",
									description: "Government ID and KYC status for notarial sessions.",
									href: "/profile?focus=kyc" as Route,
								},
								{
									title: "Document types & fees",
									description: "Services you offer and booking fee configuration.",
									href: "/profile" as Route,
								},
							].map(item => (
								<Link
									key={item.href + item.title}
									href={item.href}
									className="hover:bg-muted/60 flex items-center justify-between gap-3 rounded-lg border p-4 transition-colors"
								>
									<div>
										<p className="text-sm font-medium">{item.title}</p>
										<p className="text-muted-foreground text-xs">{item.description}</p>
									</div>
									<HugeiconsIcon
										icon={ArrowRight01Icon}
										className="text-muted-foreground size-4 shrink-0"
										strokeWidth={2}
									/>
								</Link>
							))}
						</CardContent>
					</Card>
				)}

				{activeSection === "support" && (
					<Card>
						<CardHeader>
							<CardTitle>Support & legal</CardTitle>
							<CardDescription>Get help or review our platform policies.</CardDescription>
						</CardHeader>
						<CardContent className="space-y-4">
							<div className="flex flex-wrap gap-2">
								<Button
									variant="outline"
									nativeButton={false}
									render={<Link href="/submit-ticket" />}
								>
									<HugeiconsIcon icon={HelpCircleFreeIcons} className="size-4" strokeWidth={2} />
									Submit a support ticket
								</Button>
								<Button variant="outline" nativeButton={false} render={<Link href="/profile" />}>
									<HugeiconsIcon icon={UserCircleFreeIcons} className="size-4" strokeWidth={2} />
									View full profile
								</Button>
							</div>
							<Separator />
							<div className="space-y-2 text-sm">
								<a
									href={env.NEXT_PUBLIC_TERMS_URL || "/terms-of-use"}
									target="_blank"
									rel="noopener noreferrer"
									className="text-primary hover:underline"
								>
									Terms of use
								</a>
								<a
									href={env.NEXT_PUBLIC_PRIVACY_URL || "/privacy-policy"}
									target="_blank"
									rel="noopener noreferrer"
									className="text-primary block hover:underline"
								>
									Privacy policy
								</a>
							</div>
						</CardContent>
					</Card>
				)}
			</div>
		</div>
	)
}
