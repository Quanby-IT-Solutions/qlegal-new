"use client"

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
import { Spinner } from "@/core/components/ui/spinner"

import type { SignerPayload } from "../lib/fixtures"

interface StepAddSignerProps {
	signer: SignerPayload
	projectRef: string
	isLoading: boolean
	error: string | null
	onUpdate: (s: Partial<SignerPayload>) => void
	onSubmit: () => void
	onBack?: () => void
}

export function StepAddSigner({
	signer,
	projectRef,
	isLoading,
	error,
	onUpdate,
	onSubmit,
	onBack,
}: StepAddSignerProps) {
	const canSubmit =
		signer.email.trim().length > 0 &&
		signer.firstName.trim().length > 0 &&
		signer.lastName.trim().length > 0 &&
		!isLoading

	return (
		<Card className="mx-auto max-w-lg">
			<CardHeader>
				<CardTitle>Add Signer</CardTitle>
				<CardDescription>
					Project: {projectRef} — registered in DocOnChain as Signer (GUEST).
				</CardDescription>
			</CardHeader>
			<CardContent className="space-y-4">
				<div className="space-y-1.5">
					<Label htmlFor="qs-signer-email">Email</Label>
					<Input
						id="qs-signer-email"
						type="email"
						placeholder="signer@example.com"
						value={signer.email}
						onChange={e => onUpdate({ email: e.target.value })}
					/>
				</div>

				<div className="grid grid-cols-2 gap-3">
					<div className="space-y-1.5">
						<Label htmlFor="qs-signer-first">First Name</Label>
						<Input
							id="qs-signer-first"
							placeholder="Juan"
							value={signer.firstName}
							onChange={e => onUpdate({ firstName: e.target.value })}
						/>
					</div>
					<div className="space-y-1.5">
						<Label htmlFor="qs-signer-last">Last Name</Label>
						<Input
							id="qs-signer-last"
							placeholder="Dela Cruz"
							value={signer.lastName}
							onChange={e => onUpdate({ lastName: e.target.value })}
						/>
					</div>
				</div>

				{error && (
					<div className="bg-destructive/10 text-destructive rounded-md p-3 text-sm">
						<p>{error}</p>
						<p className="mt-1 text-xs">Edit the signer details above and try again.</p>
					</div>
				)}

				<div className="flex gap-2">
					{onBack ? (
						<Button variant="outline" onClick={onBack} disabled={isLoading}>
							Back
						</Button>
					) : null}
					<Button className="flex-1" disabled={!canSubmit} onClick={onSubmit}>
						{isLoading && <Spinner className="mr-2" />}
						Add Signer
					</Button>
				</div>
			</CardContent>
		</Card>
	)
}
