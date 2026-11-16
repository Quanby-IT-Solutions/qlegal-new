import { headers } from "next/headers"
import { ImageResponse } from "next/og"

import { brand } from "@/core/brand/brand"
import { SocialCardImage } from "@/core/brand/social-card-image"
import { LANDING_BRAND } from "@/features/home/lib/landing-brand"
import {
	fetchOgPhoto,
	ogCacheControl,
	resolveOgPhotoSource,
	type OgPhotoResult,
} from "@/features/public-profile/lib/og-photo"
import { publicProfileInitials } from "@/features/public-profile/lib/public-profile-format"
import {
	fetchPublicProfile,
	visitorForwardedFor,
} from "@/features/public-profile/server/fetch-public-profile"
import { publicApiBase } from "@/features/public-profile/server/public-api-base"

export const alt = `${brand.name}: book online notarization and consultation`
export const size = { width: 1200, height: 630 }
export const contentType = "image/png"

/**
 * Share card for `/u/{userId}`. It only ever draws the allow-listed public fields (name, role,
 * city, photo). The route always answers 200 with a card: an unknown, ineligible or unreachable
 * profile gets the shared brand card, so the image never reveals whether a page exists.
 */
export default async function PublicProfileOpenGraphImage({
	params,
}: {
	params: Promise<{ userId: string }>
}) {
	const { userId } = await params

	let profile
	try {
		const loaded = await fetchPublicProfile(userId, {
			base: publicApiBase(),
			forwardedFor: visitorForwardedFor(await headers()),
		})
		if (loaded.status === "ok") profile = loaded.profile
	} catch {
		// Backend unreachable or rate limited: brand card, short cache so it recovers.
		return SocialCardImage({ headers: { "Cache-Control": ogCacheControl("failed") } })
	}
	if (!profile) {
		return SocialCardImage({ headers: { "Cache-Control": ogCacheControl("ineligible") } })
	}

	const photo: OgPhotoResult = await fetchOgPhoto(
		resolveOgPhotoSource(profile.photoUrl, publicApiBase())
	).catch(() => ({ status: "failed", reason: "unexpected" }) as const)
	if (photo.status === "failed") {
		// eslint-disable-next-line no-console -- one warning per failed photo fetch, no URL logged
		console.warn(`[public-profile og] photo skipped: ${photo.reason}`)
	}

	const roleLabel = profile.kind === "enp" ? "ENP" : "Lawyer"
	const chip = profile.city ? `${roleLabel} · ${profile.city}` : roleLabel
	const colors = LANDING_BRAND.colors

	return new ImageResponse(
		<div
			style={{
				height: "100%",
				width: "100%",
				display: "flex",
				flexDirection: "column",
				justifyContent: "space-between",
				padding: "56px 72px",
				background: colors.white,
				fontFamily: "system-ui, sans-serif",
			}}
		>
			<div
				style={{
					display: "flex",
					alignItems: "center",
					fontSize: 42,
					fontWeight: 700,
					letterSpacing: "-0.03em",
					color: colors.navy,
				}}
			>
				<span>{brand.lockup.head}</span>
				<span style={{ color: colors.red }}>{brand.lockup.tail}</span>
			</div>
			<div style={{ display: "flex", alignItems: "center", gap: 48 }}>
				{photo.status === "ok" ? (
					<img
						src={photo.dataUrl}
						alt=""
						width={200}
						height={200}
						style={{
							width: 200,
							height: 200,
							borderRadius: 100,
							objectFit: "cover",
							border: `8px solid ${colors.goldSoft}`,
						}}
					/>
				) : (
					<div
						style={{
							width: 200,
							height: 200,
							borderRadius: 100,
							display: "flex",
							alignItems: "center",
							justifyContent: "center",
							background: colors.goldSoft,
							color: colors.darkGray,
							fontSize: 72,
							fontWeight: 700,
							border: `8px solid ${colors.goldSoft}`,
						}}
					>
						{publicProfileInitials(profile.displayName)}
					</div>
				)}
				<div style={{ display: "flex", flexDirection: "column", gap: 16, maxWidth: 800 }}>
					<div
						style={{
							display: "flex",
							alignSelf: "flex-start",
							padding: "8px 20px",
							borderRadius: 999,
							background: colors.navy,
							color: colors.white,
							fontSize: 26,
							fontWeight: 600,
						}}
					>
						{chip}
					</div>
					<div
						style={{
							fontSize: 62,
							fontWeight: 700,
							lineHeight: 1.1,
							letterSpacing: "-0.03em",
							color: colors.navy,
						}}
					>
						{profile.displayName}
					</div>
					<div style={{ fontSize: 28, lineHeight: 1.35, color: colors.darkGray }}>
						Book online notarization and consultation.
					</div>
				</div>
			</div>
			<div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
				<div
					style={{
						display: "flex",
						padding: "14px 32px",
						borderRadius: 999,
						background: colors.royal,
						color: colors.white,
						fontSize: 26,
						fontWeight: 600,
					}}
				>
					Book online
				</div>
				<div style={{ display: "flex", fontSize: 24, fontWeight: 600, color: colors.royal }}>
					{brand.shortName}
				</div>
			</div>
		</div>,
		{
			...size,
			headers: { "Cache-Control": ogCacheControl(photo.status) },
		}
	)
}
