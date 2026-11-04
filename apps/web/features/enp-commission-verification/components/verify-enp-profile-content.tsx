"use client"

import * as React from "react"
import Image from "next/image"

import { brand } from "@/core/brand/brand"
import { Alert, AlertDescription, AlertTitle } from "@/core/components/ui/alert"
import { Badge } from "@/core/components/ui/badge"
import { Card, CardContent, CardTitle } from "@/core/components/ui/card"

import {
	lookupEnpPublicProfile,
	type VerifyEnpPublicProfileResponse,
} from "../lib/lookup-enp-public-profile"

const QUANBY_LEGAL_SITE = "https://quanbylegal.com"

const STATUS_BADGE: Record<
	NonNullable<VerifyEnpPublicProfileResponse["commissionRecordStatus"]>,
	"default" | "secondary" | "destructive"
> = {
	active: "default",
	expired: "destructive",
	suspended: "destructive",
}

function initials(name: string): string {
	const parts = name.trim().split(/\s+/).filter(Boolean)
	if (parts.length === 0) return "ENP"
	const first = parts[0]?.[0] ?? ""
	const last = parts.length > 1 ? (parts[parts.length - 1]?.[0] ?? "") : ""
	return `${first}${last}`.toUpperCase() || "ENP"
}

function QuanbyLegalWordmark() {
	return (
		<a
			href={QUANBY_LEGAL_SITE}
			target="_blank"
			rel="noopener noreferrer"
			className="flex w-full justify-center bg-black px-6 py-5 transition-opacity hover:opacity-90"
		>
			<Image
				src="/partners/quanby-legal-wordmark.png"
				alt={`${brand.operator} by Quanby Solutions, Inc.`}
				width={692}
				height={263}
				className="h-20 w-auto max-w-full sm:h-24"
			/>
		</a>
	)
}

function CredentialRow({ label, value }: { label: string; value: string | null }) {
	if (!value) return null
	return (
		<div className="border-border/70 flex items-center justify-between gap-4 border-b py-2 text-sm">
			<dt className="text-muted-foreground shrink-0 text-xs">{label}</dt>
			<dd className="text-foreground text-right font-medium [overflow-wrap:anywhere]">{value}</dd>
		</div>
	)
}

function EnpProfileResult({ result }: { result: VerifyEnpPublicProfileResponse }) {
	const [photoFailed, setPhotoFailed] = React.useState(false)
	const name = result.enpName?.trim() || "Electronic Notary Public"
	const showPhoto = Boolean(result.avatarUrl) && !photoFailed

	if (!result.found) {
		return (
			<div className="space-y-4">
				<Alert variant="destructive">
					<AlertTitle>{result.headline ?? "Not found"}</AlertTitle>
					<AlertDescription>
						{result.message ?? "No Electronic Notary Public matches this verification link."}
					</AlertDescription>
				</Alert>
				<div className="overflow-hidden rounded-xl">
					<QuanbyLegalWordmark />
				</div>
			</div>
		)
	}

	return (
		<Card className="bg-card ring-border/60 gap-0 overflow-hidden border-0 shadow-lg ring-1">
			<div className="grid">
				<div className="bg-primary/5 relative flex min-w-0 flex-row items-center gap-5 overflow-hidden border-b p-8">
					<Image
						src={brand.emailLogoPath}
						alt=""
						width={180}
						height={64}
						className="pointer-events-none absolute top-5 right-8 h-28 w-auto object-contain opacity-15"
					/>
					<div className="bg-primary/10 text-primary ring-background relative flex size-20 shrink-0 items-center justify-center overflow-hidden rounded-2xl text-2xl font-semibold ring-4 sm:size-24">
						{showPhoto ? (
							<Image
								src={result.avatarUrl ?? ""}
								alt={`${name} profile photo`}
								width={96}
								height={96}
								unoptimized
								className="size-full object-cover"
								onError={() => setPhotoFailed(true)}
							/>
						) : (
							<span aria-hidden>{initials(name)}</span>
						)}
					</div>
					<div className="relative flex min-w-0 flex-nowrap items-center gap-2">
						<CardTitle className="min-w-0 truncate text-xl">{name}</CardTitle>
						{result.commissionRecordStatus ? (
							<Badge variant={STATUS_BADGE[result.commissionRecordStatus]} className="capitalize">
								{result.commissionRecordStatus}
							</Badge>
						) : null}
					</div>
				</div>
				<CardContent className="space-y-5 p-8">
					<p className="text-muted-foreground text-[0.7rem] font-medium tracking-[0.2em] uppercase">
						Notarial credentials
					</p>
					{result.headline ? <p className="text-sm font-medium">{result.headline}</p> : null}
					{result.message ? (
						<p className="text-muted-foreground text-sm leading-relaxed">{result.message}</p>
					) : null}
					<dl className="grid gap-3 text-sm sm:grid-cols-2">
						<CredentialRow label="Commission start date" value={result.rollDate} />
						<CredentialRow label="NPN" value={result.commissionNo} />
						<CredentialRow label="Commission valid until" value={result.commissionValidUntil} />
						<CredentialRow label="PTR no." value={result.ptrNo} />
						<CredentialRow label="PTR place" value={result.ptrLocation} />
						<CredentialRow label="PTR date" value={result.ptrDate} />
						<CredentialRow label="IBP membership no." value={result.ibpNo} />
						<CredentialRow label="IBP date" value={result.ibpDate} />
						<CredentialRow label="Member of IBP chapter" value={result.ibpChapter} />
						<CredentialRow
							label="MCLE compliance"
							value={
								result.mcleStatus === "newly_admitted" ? "Newly Admitted Lawyer" : result.mcleStatus
							}
						/>
						<CredentialRow label="MCLE compliance note" value={result.mclePeriod} />
						<CredentialRow
							label={
								result.mcleStatus === "newly_admitted"
									? "Date of admission"
									: "Date of MCLE Compliance"
							}
							value={result.mcleDate}
						/>
						<CredentialRow label="MCLE compliance no." value={result.mcleNo} />
						<CredentialRow label="Business / notary address" value={result.officeAddress} />
						<CredentialRow label="Commission area" value={result.commissionArea} />
						<CredentialRow label="ULAS compliance no." value={result.ulasCompliance} />
						<CredentialRow label="ULAS compliance note" value={result.ulasNote} />
						<CredentialRow label="Date of ULAS Compliance" value={result.ulasDate} />
					</dl>
				</CardContent>
			</div>
			<p className="text-muted-foreground px-8 pb-7 text-xs">
				Verified by <span className="text-primary font-medium">{brand.operator}</span> · Record
				checked{" "}
				{new Intl.DateTimeFormat("en-US", {
					month: "short",
					day: "numeric",
					year: "numeric",
				}).format(new Date())}
			</p>
		</Card>
	)
}

export function VerifyEnpProfileContent({ userId }: { userId: string }) {
	const [loading, setLoading] = React.useState(true)
	const [error, setError] = React.useState<string | null>(null)
	const [result, setResult] = React.useState<VerifyEnpPublicProfileResponse | null>(null)

	React.useEffect(() => {
		let cancelled = false
		setLoading(true)
		setError(null)
		setResult(null)
		void lookupEnpPublicProfile(userId)
			.then(data => {
				if (!cancelled) setResult(data)
			})
			.catch(err => {
				if (!cancelled) {
					setError(err instanceof Error ? err.message : "Could not load this ENP.")
				}
			})
			.finally(() => {
				if (!cancelled) setLoading(false)
			})
		return () => {
			cancelled = true
		}
	}, [userId])

	const profileVisible = Boolean(result) && !loading && !error

	return (
		<div className="mx-auto max-w-4xl space-y-6">
			<div className="space-y-2 text-center">
				<h1 className="text-2xl font-semibold tracking-tight">ENP verification</h1>
				<p className="text-muted-foreground text-sm">
					Photo and notarial credentials for the Electronic Notary Public on this seal.
				</p>
			</div>

			{loading ? <p className="text-muted-foreground text-center text-sm">Loading…</p> : null}

			{error ? (
				<Alert variant="destructive">
					<AlertTitle>Verification failed</AlertTitle>
					<AlertDescription>{error}</AlertDescription>
				</Alert>
			) : null}

			{profileVisible && result ? <EnpProfileResult result={result} /> : null}

			{profileVisible ? null : (
				<div className="overflow-hidden rounded-xl">
					<QuanbyLegalWordmark />
				</div>
			)}
		</div>
	)
}
