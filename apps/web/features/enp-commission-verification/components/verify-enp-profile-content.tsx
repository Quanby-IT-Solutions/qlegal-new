"use client"

import * as React from "react"
import Image from "next/image"

import { brand } from "@/core/brand/brand"
import { Alert, AlertDescription, AlertTitle } from "@/core/components/ui/alert"
import { Badge } from "@/core/components/ui/badge"
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/core/components/ui/card"
import { Separator } from "@/core/components/ui/separator"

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
		<>
			<div className="flex justify-between gap-4">
				<span className="text-muted-foreground shrink-0">{label}</span>
				<span className="text-right font-medium [overflow-wrap:anywhere]">{value}</span>
			</div>
			<Separator />
		</>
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
		<Card className="gap-0">
			<CardHeader className="items-center pb-4 text-center">
				<div className="bg-primary/10 text-primary flex size-28 items-center justify-center overflow-hidden rounded-full text-3xl font-semibold">
					{showPhoto ? (
						<Image
							src={result.avatarUrl ?? ""}
							alt={`${name} profile photo`}
							width={112}
							height={112}
							unoptimized
							className="size-full object-cover"
							onError={() => setPhotoFailed(true)}
						/>
					) : (
						<span aria-hidden>{initials(name)}</span>
					)}
				</div>
				<CardTitle className="text-2xl">{name}</CardTitle>
				<p className="text-muted-foreground text-sm">Electronic Notary Public</p>
				{result.commissionRecordStatus ? (
					<Badge variant={STATUS_BADGE[result.commissionRecordStatus]} className="capitalize">
						{result.commissionRecordStatus}
					</Badge>
				) : null}
			</CardHeader>
			<CardContent className="space-y-4 pb-5">
				{result.headline ? <p className="text-sm font-medium">{result.headline}</p> : null}
				{result.message ? (
					<p className="text-muted-foreground text-sm leading-relaxed">{result.message}</p>
				) : null}
				<div className="grid gap-3 text-sm">
					<CredentialRow label="Commission no." value={result.commissionNo} />
					<CredentialRow label="Commission valid until" value={result.commissionValidUntil} />
					<CredentialRow label="Roll of Attorneys no." value={result.rollNo} />
					<CredentialRow label="Date admitted" value={result.rollDate} />
					<CredentialRow label="PTR no." value={result.ptrNo} />
					<CredentialRow label="PTR date" value={result.ptrDate} />
					<CredentialRow label="PTR place of issuance" value={result.ptrLocation} />
					<CredentialRow label="IBP no." value={result.ibpNo} />
					<CredentialRow label="IBP chapter" value={result.ibpChapter} />
					<CredentialRow label="IBP date" value={result.ibpDate} />
					<CredentialRow label="MCLE no." value={result.mcleNo} />
					<CredentialRow label="MCLE period" value={result.mclePeriod} />
					<CredentialRow label="MCLE date" value={result.mcleDate} />
					<CredentialRow label="ULAS compliance" value={result.ulasCompliance} />
					<CredentialRow label="Notarial office" value={result.officeAddress} />
					<CredentialRow label="Supreme Court registry" value={result.scCommissionStatus} />
				</div>
			</CardContent>
			<CardFooter className="border-0 bg-black p-0">
				<QuanbyLegalWordmark />
			</CardFooter>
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
		<div className="mx-auto max-w-lg space-y-6">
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
