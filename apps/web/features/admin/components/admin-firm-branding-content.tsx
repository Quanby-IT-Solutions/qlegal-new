"use client"

import * as React from "react"
import { toast } from "sonner"

import type { SubOrg } from "@repo/contracts"

import { brand } from "@/core/brand/brand"
import { LogoIcon } from "@/core/components/logo"
import { Button } from "@/core/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/core/components/ui/card"
import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
import { Textarea } from "@/core/components/ui/textarea"
import { HEX_COLOR_PATTERN } from "@/core/lib/firm-branding"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import {
	useAdminSubOrgsQuery,
	useUpdateAdminSubOrgMutation,
} from "@/features/admin/api/admin.hooks"
import { uploadOrgLogoFile, validateOrgLogoFile } from "@/features/admin/lib/upload-org-logo"
import { useAuthProfileMeQuery } from "@/features/dashboard/api/dashboard.hooks"
import { LANDING_BRAND } from "@/features/home/lib/landing-brand"

const PLATFORM_PRIMARY = LANDING_BRAND.colors.royal
const PLATFORM_ACCENT = LANDING_BRAND.colors.gold
const DEFAULT_CLIENT_TAGLINE = "Manage your notarizations, documents, and appointments in one place."

function normalizeHex(value: string): string | null {
	const trimmed = value.trim()
	if (!trimmed) return null
	const withHash = trimmed.startsWith("#") ? trimmed : `#${trimmed}`
	if (!HEX_COLOR_PATTERN.test(withHash)) return null
	return withHash.toUpperCase()
}

function pickFirmOrg(
	orgs: SubOrg[] | undefined,
	preferredId: string | null | undefined
): SubOrg | null {
	const firms = (orgs ?? []).filter(org => org.kind === "firm" && org.isActive)
	if (!firms.length) return null
	if (preferredId) {
		const match = firms.find(org => org.id === preferredId)
		if (match) return match
	}
	return firms[0] ?? null
}

export function AdminFirmBrandingContent() {
	const profileQ = useAuthProfileMeQuery()
	const subOrgsQ = useAdminSubOrgsQuery()
	const updateM = useUpdateAdminSubOrgMutation()
	const fileInputRef = React.useRef<HTMLInputElement>(null)

	const preferredFirmId =
		profileQ.data?.firmBranding?.subOrgId ??
		profileQ.data?.availableContexts?.firm?.subOrgId ??
		null
	const firm = pickFirmOrg(subOrgsQ.data, preferredFirmId)

	const [firmName, setFirmName] = React.useState("")
	const [primaryColor, setPrimaryColor] = React.useState<string>(PLATFORM_PRIMARY)
	const [accentColor, setAccentColor] = React.useState<string>(PLATFORM_ACCENT)
	const [dashboardHeadline, setDashboardHeadline] = React.useState("")
	const [dashboardTagline, setDashboardTagline] = React.useState("")
	const [logoFileObjectId, setLogoFileObjectId] = React.useState<string | null>(null)
	const [logoPreview, setLogoPreview] = React.useState<string | null>(null)
	const [uploading, setUploading] = React.useState(false)

	React.useEffect(() => {
		if (!firm) return
		setFirmName(firm.name)
		setPrimaryColor(firm.primaryColor ?? PLATFORM_PRIMARY)
		setAccentColor(firm.accentColor ?? PLATFORM_ACCENT)
		setDashboardHeadline(firm.dashboardHeadline ?? "")
		setDashboardTagline(firm.dashboardTagline ?? "")
		setLogoPreview(firm.logoUrl)
		setLogoFileObjectId(null)
	}, [firm])

	if (profileQ.isLoading || subOrgsQ.isLoading) {
		return <p className="text-muted-foreground text-sm">Loading branding…</p>
	}

	if (!firm) {
		return (
			<Card>
				<CardHeader>
					<CardTitle>Firm branding</CardTitle>
					<CardDescription>
						Branding is available after your law firm organization is set up. Ask a platform admin
						to create your firm workspace, then return here to set colors, logo, and client
						dashboard copy.
					</CardDescription>
				</CardHeader>
			</Card>
		)
	}

	const subOrgId = firm.id

	async function handleLogoChange(file: File | undefined) {
		if (!file) return
		const error = validateOrgLogoFile(file)
		if (error) {
			toast.error(error)
			return
		}
		setUploading(true)
		try {
			const uploaded = await uploadOrgLogoFile({ file, subOrgId })
			setLogoFileObjectId(uploaded.fileObjectId)
			setLogoPreview(`/v1/org-logos/${uploaded.fileObjectId}`)
			toast.success("Logo uploaded. Save to apply it.")
		} catch (err) {
			toast.error(err instanceof Error ? err.message : "Could not upload logo")
		} finally {
			setUploading(false)
		}
	}

	async function handleSave() {
		const trimmedName = firmName.trim()
		if (!trimmedName) {
			toast.error("Firm name is required")
			return
		}
		const primary = normalizeHex(primaryColor)
		const accent = normalizeHex(accentColor)
		if (!primary || !accent) {
			toast.error("Colors must be #RRGGBB")
			return
		}
		try {
			await updateM.mutateAsync({
				id: subOrgId,
				name: trimmedName,
				primaryColor: primary,
				accentColor: accent,
				dashboardHeadline: dashboardHeadline.trim() || null,
				dashboardTagline: dashboardTagline.trim() || null,
				...(logoFileObjectId ? { logoFileObjectId } : {}),
			})
			toast.success("Firm branding saved. Onboarded accounts will see the update.")
		} catch (err) {
			toast.error(getOrpcMutationErrorMessage(err, "Could not save branding"))
		}
	}

	async function handleReset() {
		try {
			await updateM.mutateAsync({
				id: subOrgId,
				primaryColor: null,
				accentColor: null,
				logoFileObjectId: null,
				dashboardHeadline: null,
				dashboardTagline: null,
			})
			setLogoFileObjectId(null)
			setLogoPreview(null)
			setPrimaryColor(PLATFORM_PRIMARY)
			setAccentColor(PLATFORM_ACCENT)
			setDashboardHeadline("")
			setDashboardTagline("")
			toast.success(`Branding reset to ${brand.shortName} defaults`)
		} catch (err) {
			toast.error(getOrpcMutationErrorMessage(err, "Could not reset branding"))
		}
	}

	const previewName = firmName.trim() || firm.name
	const previewPrimary = normalizeHex(primaryColor) ?? PLATFORM_PRIMARY
	const previewAccent = normalizeHex(accentColor) ?? PLATFORM_ACCENT
	const previewHeadline = dashboardHeadline.trim() || `Welcome to ${previewName}`
	const previewTagline = dashboardTagline.trim() || DEFAULT_CLIENT_TAGLINE
	const hasSavedBranding = Boolean(
		firm.primaryColor || firm.accentColor || firm.logoUrl || firm.dashboardHeadline || firm.dashboardTagline
	)

	return (
		<div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_24rem]">
			<div className="space-y-6">
				<Card>
					<CardHeader>
						<CardTitle>Colors and logo</CardTitle>
						<CardDescription>
							These appear in the sidebar, theme accents, and headers for {previewName} notaries,
							secretaries, and invited clients after they sign in.
						</CardDescription>
					</CardHeader>
					<CardContent className="space-y-5">
						{!hasSavedBranding ? (
							<p className="text-muted-foreground text-sm leading-relaxed">
								No custom branding is saved yet. Members still see {brand.name} until you choose
								colors or a logo and click Save branding.
							</p>
						) : null}
						<div className="space-y-2">
							<Label htmlFor="firm-name">Firm name</Label>
							<Input
								id="firm-name"
								value={firmName}
								onChange={e => setFirmName(e.target.value)}
								placeholder="Your firm name"
								maxLength={255}
								required
							/>
						</div>
						<div className="grid gap-4 sm:grid-cols-2">
							<div className="space-y-2">
								<Label htmlFor="firm-primary-color">Primary</Label>
								<div className="flex items-center gap-2">
									<Input
										id="firm-primary-color"
										type="color"
										className="h-10 w-14 cursor-pointer p-1"
										value={previewPrimary}
										onChange={e => setPrimaryColor(e.target.value)}
									/>
									<Input
										value={primaryColor}
										onChange={e => setPrimaryColor(e.target.value)}
										placeholder={PLATFORM_PRIMARY}
									/>
								</div>
							</div>
							<div className="space-y-2">
								<Label htmlFor="firm-accent-color">Accent</Label>
								<div className="flex items-center gap-2">
									<Input
										id="firm-accent-color"
										type="color"
										className="h-10 w-14 cursor-pointer p-1"
										value={previewAccent}
										onChange={e => setAccentColor(e.target.value)}
									/>
									<Input
										value={accentColor}
										onChange={e => setAccentColor(e.target.value)}
										placeholder={PLATFORM_ACCENT}
									/>
								</div>
							</div>
						</div>

						<div className="space-y-2">
							<Label htmlFor="firm-logo">Logo</Label>
							<input
								ref={fileInputRef}
								id="firm-logo"
								type="file"
								accept="image/png,image/jpeg,image/webp,image/svg+xml"
								className="hidden"
								onChange={e => void handleLogoChange(e.target.files?.[0])}
							/>
							<div className="flex flex-wrap items-center gap-3">
								<Button
									type="button"
									variant="outline"
									disabled={uploading}
									onClick={() => fileInputRef.current?.click()}
								>
									{uploading ? "Uploading…" : "Upload logo"}
								</Button>
								<p className="text-muted-foreground text-xs">
									PNG, JPEG, WebP, or SVG. Max 2MB.
								</p>
							</div>
						</div>
					</CardContent>
				</Card>

				<Card>
					<CardHeader>
						<CardTitle>Client dashboard copy</CardTitle>
						<CardDescription>
							Customize the welcome section onboarded firm clients see on their dashboard. Leave
							blank to keep the default welcome message.
						</CardDescription>
					</CardHeader>
					<CardContent className="space-y-4">
						<div className="space-y-2">
							<Label htmlFor="firm-dashboard-headline">Headline</Label>
							<Input
								id="firm-dashboard-headline"
								value={dashboardHeadline}
								onChange={e => setDashboardHeadline(e.target.value)}
								placeholder={`Welcome to ${previewName}`}
								maxLength={120}
							/>
						</div>
						<div className="space-y-2">
							<Label htmlFor="firm-dashboard-tagline">Supporting line</Label>
							<Textarea
								id="firm-dashboard-tagline"
								value={dashboardTagline}
								onChange={e => setDashboardTagline(e.target.value)}
								placeholder={DEFAULT_CLIENT_TAGLINE}
								maxLength={240}
								rows={3}
							/>
						</div>
					</CardContent>
				</Card>

				<div className="flex flex-wrap gap-2">
					<Button onClick={() => void handleSave()} disabled={updateM.isPending || uploading}>
						{updateM.isPending ? "Saving…" : "Save branding"}
					</Button>
					<Button
						type="button"
						variant="outline"
						onClick={() => void handleReset()}
						disabled={updateM.isPending}
					>
						Reset
					</Button>
				</div>
			</div>

			<div className="space-y-6">
				<Card>
					<CardHeader>
						<CardTitle>Sidebar preview</CardTitle>
					</CardHeader>
					<CardContent>
						<div
							className="rounded-xl border p-4"
							style={{
								borderColor: previewPrimary,
								background: `color-mix(in oklab, ${previewPrimary} 12%, transparent)`,
							}}
						>
							<div className="flex items-center gap-2">
								<LogoIcon size="sm" src={logoPreview} alt={`${previewName} logo`} />
								<div>
									<p className="text-sm font-semibold">{previewName}</p>
									<p className="text-xs" style={{ color: previewAccent }}>
										Admin Portal
									</p>
								</div>
							</div>
							<Button className="mt-4 w-full" style={{ backgroundColor: previewPrimary }}>
								Primary action
							</Button>
						</div>
					</CardContent>
				</Card>

				<Card>
					<CardHeader>
						<CardTitle>Client dashboard preview</CardTitle>
						<CardDescription>How invited clients see their home page welcome.</CardDescription>
					</CardHeader>
					<CardContent>
						<div className="rounded-xl border p-4">
							<div className="flex items-start gap-3">
								<LogoIcon size="sm" src={logoPreview} alt={`${previewName} logo`} />
								<div className="min-w-0 space-y-1">
									<p className="text-base font-semibold break-words">{previewHeadline}</p>
									<p className="text-muted-foreground text-sm leading-relaxed break-words">
										{previewTagline}
									</p>
									<p className="text-muted-foreground text-sm">
										Client of <span className="text-foreground font-medium">{previewName}</span>
									</p>
								</div>
							</div>
						</div>
					</CardContent>
				</Card>
			</div>
		</div>
	)
}
