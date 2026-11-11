"use client"

import * as React from "react"
import { toast } from "sonner"

import { brand } from "@/core/brand/brand"
import { LogoIcon } from "@/core/components/logo"
import { Button } from "@/core/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/core/components/ui/card"
import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
import { HEX_COLOR_PATTERN } from "@/core/lib/firm-branding"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { useUpdateAdminSubOrgMutation } from "@/features/admin/api/admin.hooks"
import { uploadOrgLogoFile, validateOrgLogoFile } from "@/features/admin/lib/upload-org-logo"
import { useAuthProfileMeQuery } from "@/features/dashboard/api/dashboard.hooks"
import { LANDING_BRAND } from "@/features/home/lib/landing-brand"

const PLATFORM_PRIMARY = LANDING_BRAND.colors.royal
const PLATFORM_ACCENT = LANDING_BRAND.colors.gold

function normalizeHex(value: string): string | null {
	const trimmed = value.trim()
	if (!trimmed) return null
	const withHash = trimmed.startsWith("#") ? trimmed : `#${trimmed}`
	if (!HEX_COLOR_PATTERN.test(withHash)) return null
	return withHash.toUpperCase()
}

export function AdminFirmBrandingContent() {
	const profileQ = useAuthProfileMeQuery()
	const branding = profileQ.data?.firmBranding ?? null
	const updateM = useUpdateAdminSubOrgMutation()
	const fileInputRef = React.useRef<HTMLInputElement>(null)

	const [primaryColor, setPrimaryColor] = React.useState<string>(PLATFORM_PRIMARY)
	const [accentColor, setAccentColor] = React.useState<string>(PLATFORM_ACCENT)
	const [logoFileObjectId, setLogoFileObjectId] = React.useState<string | null>(null)
	const [logoPreview, setLogoPreview] = React.useState<string | null>(null)
	const [uploading, setUploading] = React.useState(false)

	React.useEffect(() => {
		if (!branding) return
		setPrimaryColor(branding.primaryColor ?? PLATFORM_PRIMARY)
		setAccentColor(branding.accentColor ?? PLATFORM_ACCENT)
		setLogoPreview(branding.logoUrl)
		setLogoFileObjectId(null)
	}, [branding])

	if (profileQ.isLoading) {
		return <p className="text-muted-foreground text-sm">Loading branding…</p>
	}

	if (!branding) {
		return (
			<p className="text-muted-foreground text-sm">
				Branding is available after your law firm organization is set up.
			</p>
		)
	}

	const subOrgId = branding.subOrgId

	async function handleLogoChange(file: File | undefined) {
		if (!file || !branding) return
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
		const primary = normalizeHex(primaryColor)
		const accent = normalizeHex(accentColor)
		if (!primary || !accent) {
			toast.error("Colors must be #RRGGBB")
			return
		}
		try {
			await updateM.mutateAsync({
				id: subOrgId,
				primaryColor: primary,
				accentColor: accent,
				...(logoFileObjectId ? { logoFileObjectId } : {}),
			})
			toast.success("Firm branding saved")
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
			})
			setLogoFileObjectId(null)
			setLogoPreview(null)
			setPrimaryColor(PLATFORM_PRIMARY)
			setAccentColor(PLATFORM_ACCENT)
			toast.success(`Branding reset to ${brand.shortName} defaults`)
		} catch (err) {
			toast.error(getOrpcMutationErrorMessage(err, "Could not reset branding"))
		}
	}

	const previewPrimary = normalizeHex(primaryColor) ?? PLATFORM_PRIMARY
	const previewAccent = normalizeHex(accentColor) ?? PLATFORM_ACCENT
	const brandingUnsaved = !branding.primaryColor && !branding.accentColor && !branding.logoUrl

	return (
		<div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
			<Card>
				<CardHeader>
					<CardTitle>Colors and logo</CardTitle>
				</CardHeader>
				<CardContent className="space-y-5">
					{brandingUnsaved ? (
						<p className="text-muted-foreground text-sm leading-relaxed">
							No custom colors or logo are saved yet. Members still see {brand.name} until you
							choose colors and click Save branding.
						</p>
					) : null}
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
							<p className="text-muted-foreground text-xs">PNG, JPEG, WebP, or SVG. Max 2MB.</p>
						</div>
					</div>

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
				</CardContent>
			</Card>

			<Card>
				<CardHeader>
					<CardTitle>Live preview</CardTitle>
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
							<LogoIcon size="sm" src={logoPreview} alt={`${branding.name} logo`} />
							<div>
								<p className="text-sm font-semibold">{branding.name}</p>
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
		</div>
	)
}
