"use client"

import * as React from "react"
import { LockIcon, ViewIcon, ViewOffIcon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { Alert, AlertDescription } from "@/core/components/ui/alert"
import { Button } from "@/core/components/ui/button"
import {
	Card,
	CardContent,
	CardDescription,
	CardFooter,
	CardHeader,
	CardTitle,
} from "@/core/components/ui/card"
import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
import { Spinner } from "@/core/components/ui/spinner"

import {
	DocumentAccessError,
	unlockDocumentAccess,
	type DocumentAccessChannel,
} from "../lib/document-access-client"
import { BackToViewOptions } from "./qsign-view-document-options"

interface DocumentPasswordCardProps {
	code: string
	channel: DocumentAccessChannel
	/**
	 * `password` is the value just accepted. It stays in memory only (never stored) so the
	 * Document tab can open a password-protected sealed PDF with pdf.js.
	 */
	onUnlocked: (token: string, password: string) => void
	/** Back to the view-document options (public verify page only). */
	onBack?: () => void
}

/**
 * "Password required" gate in front of a sealed qsign document. Used by the public
 * `/verify/document/{code}` page and by the ENB View action. The password is the
 * 12-character one emailed at seal time and shown in the ENP's notarial book.
 */
export function DocumentPasswordCard({
	code,
	channel,
	onUnlocked,
	onBack,
}: DocumentPasswordCardProps) {
	const [password, setPassword] = React.useState("")
	const [visible, setVisible] = React.useState(false)
	const [submitting, setSubmitting] = React.useState(false)
	const [error, setError] = React.useState<string | null>(null)
	const inputId = React.useId()
	const errorId = React.useId()

	async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
		event.preventDefault()
		const value = password.trim()
		if (!value) {
			setError("Enter the document password.")
			return
		}
		setSubmitting(true)
		setError(null)
		try {
			const result = await unlockDocumentAccess(code, value, channel)
			onUnlocked(result.token, value)
		} catch (e) {
			setError(
				e instanceof DocumentAccessError
					? e.message
					: "We could not check the password. Check your connection and try again."
			)
		} finally {
			setSubmitting(false)
		}
	}

	return (
		<Card className="mx-auto w-full max-w-md">
			<form onSubmit={event => void handleSubmit(event)} noValidate>
				<CardHeader className="gap-2">
					{onBack ? <BackToViewOptions onClick={onBack} disabled={submitting} /> : null}
					<div className="bg-primary/10 text-primary mb-1 flex size-10 items-center justify-center rounded-full">
						<HugeiconsIcon icon={LockIcon} strokeWidth={2} className="size-5" aria-hidden />
					</div>
					<CardTitle data-panel-heading tabIndex={-1} className="text-lg outline-none">
						Password required
					</CardTitle>
					<CardDescription>
						This notarized document is protected. Enter the 12-character password sent with the
						notarized copy to open the sealed document, its signing history, signers and certificate
						of completion.
					</CardDescription>
					<p className="text-muted-foreground font-mono text-xs">{code}</p>
				</CardHeader>
				<CardContent className="mt-4 flex flex-col gap-3">
					<div className="flex flex-col gap-1.5">
						<Label htmlFor={inputId}>Document password</Label>
						<div className="relative">
							<Input
								id={inputId}
								type={visible ? "text" : "password"}
								autoComplete="off"
								autoCapitalize="off"
								autoCorrect="off"
								spellCheck={false}
								autoFocus
								maxLength={128}
								value={password}
								onChange={event => setPassword(event.target.value)}
								aria-invalid={error ? true : undefined}
								aria-describedby={error ? errorId : undefined}
								className="pr-9 font-mono"
								disabled={submitting}
							/>
							<Button
								type="button"
								variant="ghost"
								size="icon-sm"
								className="text-muted-foreground absolute top-1/2 right-1 -translate-y-1/2"
								aria-label={visible ? "Hide password" : "Show password"}
								onClick={() => setVisible(v => !v)}
							>
								<HugeiconsIcon icon={visible ? ViewOffIcon : ViewIcon} strokeWidth={2} />
							</Button>
						</div>
					</div>
					{error ? (
						<Alert variant="destructive" id={errorId}>
							<AlertDescription>{error}</AlertDescription>
						</Alert>
					) : null}
				</CardContent>
				<CardFooter className="mt-4">
					<Button type="submit" className="w-full" disabled={submitting}>
						{submitting ? <Spinner /> : null}
						{submitting ? "Checking…" : "Open document"}
					</Button>
				</CardFooter>
			</form>
		</Card>
	)
}
