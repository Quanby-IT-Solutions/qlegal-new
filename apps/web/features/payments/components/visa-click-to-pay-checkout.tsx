"use client"

import * as React from "react"
import { toast } from "sonner"

import type { BookingQuotePaymentStatus } from "@repo/contracts"

import { Button } from "@/core/components/ui/button"
import { Checkbox } from "@/core/components/ui/checkbox"
import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
import { RadioGroup, RadioGroupItem } from "@/core/components/ui/radio-group"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import {
	useCompleteVisaSrcPaymentMutation,
	useCreateBookingQuotePaymentMutation,
	useVisaSrcCheckoutMutation,
	useVisaSrcCompleteValidationMutation,
	useVisaSrcEnrollCardMutation,
	useVisaSrcIdentityLookupMutation,
	useVisaSrcInitiateValidationMutation,
	useVisaSrcPrepareProfileMutation,
} from "@/features/appointments/api/appointments.hooks"
import { VISA_CLICK_TO_PAY_CODE } from "@/features/payments/lib/visa-click-to-pay-brand"
import { env } from "@/env"

interface VisaClickToPayCheckoutProps {
	appointmentId: string
	paymentStatus: BookingQuotePaymentStatus | undefined
	onPaid?: () => void
}

type CheckoutMode = "card" | "saved"
type SavedStep = "email" | "otp" | "cards"

type VisaSdkAdapter = new () => {
	init: (input: Record<string, unknown>) => Promise<unknown>
	checkout: (input: Record<string, unknown>) => Promise<Record<string, unknown>>
}

async function loadVisaClickToPaySdk(opts: {
	sandbox: boolean
}): Promise<{ vSrc: InstanceType<VisaSdkAdapter> }> {
	const existing = (window as unknown as { vAdapters?: { VisaSRCI?: VisaSdkAdapter } }).vAdapters
		?.VisaSRCI
	if (existing) return { vSrc: new existing() }

	const src = opts.sandbox
		? "https://sandbox-assets.secure.checkout.visa.com/checkout-widget/resources/js/src-i-adapter/visaSdk.js?v2"
		: "https://assets.secure.checkout.visa.com/checkout-widget/resources/js/src-i-adapter/visaSdk.js?v2"

	await new Promise<void>((resolve, reject) => {
		const tag = document.createElement("script")
		tag.src = src
		tag.async = true
		tag.onload = () => resolve()
		tag.onerror = () => reject(new Error("Could not load Visa Click to Pay SDK"))
		document.head.appendChild(tag)
	})

	const adapter = (window as unknown as { vAdapters?: { VisaSRCI?: VisaSdkAdapter } }).vAdapters
		?.VisaSRCI
	if (!adapter) throw new Error("Visa Click to Pay SDK loaded but adapter was not found")
	return { vSrc: new adapter() }
}

function waitForVisaStepUpAssurance(uri: string): Promise<Record<string, unknown>> {
	return new Promise((resolve, reject) => {
		const opened = window.open(uri, "visa-src-step-up", "width=480,height=720")
		if (!opened) {
			reject(new Error("Popup blocked. Allow popups to complete Visa authentication."))
			return
		}
		const authWindow = opened

		const timeout = window.setTimeout(() => {
			cleanup()
			reject(new Error("Visa authentication timed out. Please try again."))
		}, 5 * 60_000)

		const onMessage = (event: MessageEvent) => {
			const data = event.data
			if (!data || typeof data !== "object") return
			const record = data as Record<string, unknown>
			if (record.assuranceData && typeof record.assuranceData === "object") {
				cleanup()
				resolve(record.assuranceData as Record<string, unknown>)
			}
		}

		const timer = window.setInterval(() => {
			if (authWindow.closed) {
				cleanup()
				reject(new Error("Visa authentication window was closed before completion."))
			}
		}, 500)

		function cleanup() {
			window.clearTimeout(timeout)
			window.clearInterval(timer)
			window.removeEventListener("message", onMessage)
			if (!authWindow.closed) authWindow.close()
		}

		window.addEventListener("message", onMessage)
	})
}

function parseExpiry(expiry: string): { month: string; year: string } | null {
	const digits = expiry.replace(/\D/g, "")
	if (digits.length < 4) return null
	const month = digits.slice(0, 2)
	const year = digits.length >= 6 ? digits.slice(2, 6) : `20${digits.slice(2, 4)}`
	const monthNum = Number(month)
	if (monthNum < 1 || monthNum > 12) return null
	return { month, year }
}

export function VisaClickToPayCheckout({
	appointmentId,
	paymentStatus,
	onPaid,
}: VisaClickToPayCheckoutProps) {
	const createPayment = useCreateBookingQuotePaymentMutation(appointmentId)
	const enrollCard = useVisaSrcEnrollCardMutation(appointmentId)
	const identityLookup = useVisaSrcIdentityLookupMutation(appointmentId)
	const initiateValidation = useVisaSrcInitiateValidationMutation(appointmentId)
	const completeValidation = useVisaSrcCompleteValidationMutation(appointmentId)
	const prepareProfile = useVisaSrcPrepareProfileMutation(appointmentId)
	const checkout = useVisaSrcCheckoutMutation(appointmentId)
	const completePayment = useCompleteVisaSrcPaymentMutation(appointmentId)

	const bootstrap = paymentStatus?.visaSrcCheckout ?? null
	const [mode, setMode] = React.useState<CheckoutMode>("card")
	const [savedStep, setSavedStep] = React.useState<SavedStep>("email")

	const [email, setEmail] = React.useState(bootstrap?.consumerEmail ?? "")
	const [cardholderName, setCardholderName] = React.useState(bootstrap?.consumerName ?? "")
	const [cardNumber, setCardNumber] = React.useState("")
	const [cardExpiry, setCardExpiry] = React.useState("")
	const [cardCvv, setCardCvv] = React.useState("")
	const [acceptedTerms, setAcceptedTerms] = React.useState(false)

	const [otp, setOtp] = React.useState("")
	const [idValidationSessionId, setIdValidationSessionId] = React.useState<string | null>(null)
	const [maskedChannel, setMaskedChannel] = React.useState<string | null>(null)
	const [cards, setCards] = React.useState<
		Array<{ srcDigitalCardId: string; panLastFour?: string; presentationName?: string }>
	>([])
	const [selectedCardId, setSelectedCardId] = React.useState("")
	const [stepError, setStepError] = React.useState<string | null>(null)
	const [sdkError, setSdkError] = React.useState<string | null>(null)

	const sdkEnabled = env.NEXT_PUBLIC_VISA_CTP_USE_SDK !== "false"
	const shouldUseSdk = sdkEnabled && bootstrap?.liveApi === true
	const showRestCheckout = !shouldUseSdk
	const savedCardsEnabled = bootstrap?.liveApi === true && bootstrap?.devSimulate !== true

	React.useEffect(() => {
		if (bootstrap?.consumerEmail) setEmail(bootstrap.consumerEmail)
		if (bootstrap?.consumerName) setCardholderName(bootstrap.consumerName)
	}, [bootstrap?.consumerEmail, bootstrap?.consumerName])

	React.useEffect(() => {
		if (paymentStatus?.paid) onPaid?.()
	}, [onPaid, paymentStatus?.paid])

	React.useEffect(() => {
		if (mode === "saved" && !savedCardsEnabled) {
			setMode("card")
			setSavedStep("email")
			setStepError(null)
		}
	}, [mode, savedCardsEnabled])

	const ensureBootstrap = React.useCallback(async () => {
		if (bootstrap) return bootstrap
		const result = (await createPayment.mutateAsync({
			paymentOptionCode: VISA_CLICK_TO_PAY_CODE,
		})) as BookingQuotePaymentStatus
		return result.visaSrcCheckout ?? null
	}, [bootstrap, createPayment])

	const handleSdkCheckout = async () => {
		setStepError(null)
		setSdkError(null)
		try {
			const session = bootstrap ?? (await ensureBootstrap())
			if (!session) {
				setStepError("Checkout session is not ready.")
				return
			}

			// Docs: Visa Click to Pay JS SDK v2 (VisaSRCI adapter) renders Visa-hosted UI (DCF) in a popup/iframe.
			// Sandbox assets are used unless explicitly running production.
			const { vSrc } = await loadVisaClickToPaySdk({
				sandbox: env.NODE_ENV !== "production",
			})

			// Visa docs: srciTransactionId is unique per checkout attempt (distinct from srcCorrelationId).
			const srciTransactionId = crypto.randomUUID()

			await vSrc.init({
				srciTransactionId,
				srciDpaId: session.srcDpaId,
				srcInitiatorId: session.srcClientId,
				dpaTransactionOptions: {
					dpaLocale: "en_US",
					paymentOptions: {
						dynamicDataType: "CARD_APPLICATION_CRYPTOGRAM_LONG_FORM",
						dpaPanRequested: false,
					},
					transactionType: "PURCHASE",
					payloadTypeIndicator: "FULL",
					transactionAmount: {
						transactionAmount: String(session.amountPhp),
						transactionCurrencyCode: session.currency ?? "PHP",
					},
					customInputData: {
						checkoutOrchestrator: "merchant",
					},
				},
			})

			// Visa docs recommend passing a popup windowRef for authenticated payload flows.
			const popup = window.open("", "visa-click-to-pay", "width=480,height=720")
			if (!popup) {
				setStepError("Popup blocked. Allow popups to continue with Visa Click to Pay.")
				return
			}

			const result = await vSrc.checkout({
				srciTransactionId,
				srcCorrelationId: session.srcCorrelationId,
				windowRef: popup,
				// Keep the flow email-first. Visa-hosted UI handles add-card and step-up when needed.
				consumer: {
					emailAddress: email.trim(),
				},
				dpaTransactionOptions: {
					authenticationPreferences: {
						payloadRequested: "AUTHENTICATED",
					},
				},
			})

			if (!popup.closed) popup.close()

			await completePayment.mutateAsync({
				intentId: session.intentId,
				srcCorrelationId: session.srcCorrelationId,
				checkoutPayload: {
					...result,
					srcCorrelationId: session.srcCorrelationId,
					srciTransactionId:
						typeof result.srciTransactionId === "string" && result.srciTransactionId.trim()
							? result.srciTransactionId
							: srciTransactionId,
				},
			})
			toast.success("Payment complete.")
		} catch (error) {
			const message = getOrpcMutationErrorMessage(
				error,
				"Could not complete Visa Click to Pay checkout."
			)
			setSdkError(message)
			toast.error(message)
		}
	}

	const runCheckout = async (
		session: NonNullable<typeof bootstrap>,
		srcDigitalCardId: string,
		assuranceData?: Record<string, unknown>
	) => {
		const checkoutResult = await checkout.mutateAsync({
			intentId: session.intentId,
			srcCorrelationId: session.srcCorrelationId,
			srcDigitalCardId,
			assuranceData,
		})

		if (checkoutResult.status === "step_up_required" && checkoutResult.stepUpAuth?.uri) {
			const assurance = await waitForVisaStepUpAssurance(checkoutResult.stepUpAuth.uri)
			return checkout.mutateAsync({
				intentId: session.intentId,
				srcCorrelationId: session.srcCorrelationId,
				srcDigitalCardId,
				assuranceData: assurance,
			})
		}

		return checkoutResult
	}

	const finalizePayment = async (
		session: NonNullable<typeof bootstrap>,
		srcDigitalCardId: string,
		checkoutResult: {
			checkoutPayload?: Record<string, unknown>
		},
		maskedPanLastFour?: string
	) => {
		await completePayment.mutateAsync({
			intentId: session.intentId,
			srcCorrelationId: session.srcCorrelationId,
			checkoutPayload: checkoutResult.checkoutPayload,
			srcDigitalCardId,
			maskedPanLastFour,
			assuranceData:
				checkoutResult.checkoutPayload &&
				typeof checkoutResult.checkoutPayload.assuranceData === "object"
					? (checkoutResult.checkoutPayload.assuranceData as Record<string, unknown>)
					: undefined,
		})
		toast.success("Payment complete.")
	}

	const handlePayWithNewCard = async () => {
		setStepError(null)
		try {
			const session = bootstrap ?? (await ensureBootstrap())
			if (!session) {
				setStepError("Checkout session is not ready.")
				return
			}

			const expiry = parseExpiry(cardExpiry)
			const pan = cardNumber.replace(/\s+/g, "")
			if (
				!email.trim() ||
				!cardholderName.trim() ||
				pan.length < 12 ||
				!expiry ||
				cardCvv.trim().length < 3
			) {
				setStepError(
					"Enter a valid email, cardholder name, card number, expiry (MM/YY), and security code."
				)
				return
			}
			if (!acceptedTerms) {
				setStepError("Accept Visa Click to Pay terms to continue.")
				return
			}

			const enrolled = await enrollCard.mutateAsync({
				intentId: session.intentId,
				srcCorrelationId: session.srcCorrelationId,
				email: email.trim(),
				acceptedTerms: true,
				card: {
					primaryAccountNumber: pan,
					panExpirationMonth: expiry.month,
					panExpirationYear: expiry.year,
					cardSecurityCode: cardCvv.trim(),
					cardholderFullName: cardholderName.trim(),
				},
			})

			const checkoutResult = await runCheckout(session, enrolled.srcDigitalCardId)
			if (checkoutResult.status === "step_up_required") {
				setStepError("Additional Visa authentication is still required.")
				return
			}

			await finalizePayment(
				session,
				enrolled.srcDigitalCardId,
				checkoutResult,
				enrolled.panLastFour
			)
		} catch (error) {
			const message = getOrpcMutationErrorMessage(error, "Could not complete Click to Pay payment.")
			setStepError(message)
			toast.error(message)
		}
	}

	const handleStartValidation = async () => {
		setStepError(null)
		try {
			const session = await ensureBootstrap()
			if (!session) {
				setStepError("Could not start Visa Click to Pay checkout.")
				return
			}
			if (!savedCardsEnabled) {
				setStepError(
					"Saved cards verification is unavailable in local simulate mode. Configure Visa SRC sandbox credentials on the backend to enable real OTP delivery."
				)
				return
			}

			const lookup = await identityLookup.mutateAsync(email.trim())
			if (!lookup.consumerPresent) {
				setStepError(
					"No saved Click to Pay profile for this email. Enter your card details instead."
				)
				setMode("card")
				return
			}

			const initiated = await initiateValidation.mutateAsync({
				email: email.trim(),
				idLookupSessionId: lookup.idLookupSessionId ?? undefined,
			})
			if (!initiated.idValidationSessionId) {
				setStepError("Visa did not start identity validation. Check sandbox credentials.")
				return
			}

			setIdValidationSessionId(initiated.idValidationSessionId)
			setMaskedChannel(initiated.maskedValidationChannel ?? null)
			setSavedStep("otp")
		} catch (error) {
			const message = getOrpcMutationErrorMessage(
				error,
				"Could not start Visa identity validation."
			)
			setStepError(message)
			toast.error(message)
		}
	}

	const handleVerifyOtp = async () => {
		setStepError(null)
		try {
			const session = await ensureBootstrap()
			if (!session || !idValidationSessionId) {
				setStepError("Validation session expired. Start again.")
				setSavedStep("email")
				return
			}
			if (!savedCardsEnabled) {
				setStepError(
					"Saved cards verification is unavailable in local simulate mode. Configure Visa SRC sandbox credentials on the backend to enable real OTP delivery."
				)
				return
			}

			const verified = await completeValidation.mutateAsync({
				idValidationSessionId,
				otp: otp.trim(),
			})
			if (!verified.idToken) {
				setStepError("Invalid or expired code. Request a new code and try again.")
				return
			}

			const profile = await prepareProfile.mutateAsync({
				srcCorrelationId: session.srcCorrelationId,
				idToken: verified.idToken,
			})
			if (!profile.maskedCards.length) {
				setStepError("No eligible Visa cards were returned for this profile.")
				return
			}

			setCards(profile.maskedCards)
			setSelectedCardId(profile.maskedCards[0]!.srcDigitalCardId)
			setSavedStep("cards")
		} catch (error) {
			const message = getOrpcMutationErrorMessage(error, "Could not verify the Visa one-time code.")
			setStepError(message)
			toast.error(message)
		}
	}

	const handlePayWithSavedCard = async () => {
		setStepError(null)
		try {
			const session = bootstrap ?? (await ensureBootstrap())
			if (!session) {
				setStepError("Checkout session is not ready.")
				return
			}
			if (!savedCardsEnabled) {
				setStepError(
					"Saved cards verification is unavailable in local simulate mode. Configure Visa SRC sandbox credentials on the backend to enable real OTP delivery."
				)
				return
			}

			const checkoutResult = await runCheckout(session, selectedCardId)
			if (checkoutResult.status === "step_up_required") {
				setStepError("Additional Visa authentication is still required.")
				return
			}

			const card = cards.find(item => item.srcDigitalCardId === selectedCardId)
			await finalizePayment(session, selectedCardId, checkoutResult, card?.panLastFour)
		} catch (error) {
			const message = getOrpcMutationErrorMessage(error, "Could not complete Click to Pay payment.")
			setStepError(message)
			toast.error(message)
		}
	}

	const busy =
		createPayment.isPending ||
		enrollCard.isPending ||
		identityLookup.isPending ||
		initiateValidation.isPending ||
		completeValidation.isPending ||
		prepareProfile.isPending ||
		checkout.isPending ||
		completePayment.isPending

	return (
		<div className="space-y-3 rounded-lg border border-dashed p-3">
			<p className="text-muted-foreground text-xs">
				{shouldUseSdk
					? "Connected to Visa sandbox — checkout opens in Visa-hosted Click to Pay (DCF)."
					: bootstrap?.liveApi
						? "Connected to Visa sandbox — card details are encrypted before enrollment."
						: "Local simulate mode — add Visa sandbox credentials to apps/backend/.env for live SRC calls."}
			</p>
			{!bootstrap?.liveApi ? (
				<p className="text-muted-foreground text-xs leading-relaxed">
					For local simulation, we can simulate approvals, but Visa will not send verification
					codes. Use “Enter card” to test the UI, or configure Visa SRC credentials to enable real
					saved-card OTP flows.
				</p>
			) : null}

			{shouldUseSdk ? (
				<div className="border-foreground/10 bg-muted/20 space-y-2 rounded-md border p-3">
					<p className="text-muted-foreground text-xs leading-relaxed">
						Visa-recommended flow: use the Visa Click to Pay JavaScript SDK so card entry and
						authentication happen in a Visa-hosted UI (DCF) via popup/iframe.
					</p>
					<div className="space-y-2">
						<Label htmlFor={`visa-c2p-sdk-email-${appointmentId}`}>Email</Label>
						<Input
							id={`visa-c2p-sdk-email-${appointmentId}`}
							type="email"
							autoComplete="email"
							value={email}
							onChange={event => setEmail(event.target.value)}
							disabled={busy}
							placeholder="you@example.com"
						/>
					</div>
					<Button
						type="button"
						className="w-full"
						disabled={busy || !email.trim()}
						onClick={() => void handleSdkCheckout()}
					>
						{busy ? "Starting Visa checkout…" : "Continue with Click to Pay"}
					</Button>
					{sdkError ? (
						<p className="text-destructive text-xs" role="alert">
							{sdkError}
						</p>
					) : null}
				</div>
			) : null}

			{showRestCheckout ? (
				<div className="flex gap-2">
					<Button
						type="button"
						variant={mode === "card" ? "default" : "outline"}
						size="sm"
						className="flex-1"
						onClick={() => {
							setMode("card")
							setStepError(null)
						}}
					>
						Enter card
					</Button>
					<Button
						type="button"
						variant={mode === "saved" ? "default" : "outline"}
						size="sm"
						className="flex-1"
						onClick={() => {
							setMode("saved")
							setSavedStep("email")
							setStepError(null)
						}}
						disabled={!savedCardsEnabled}
					>
						Saved cards
					</Button>
				</div>
			) : null}

			{/* Legacy REST-based flow: dev simulate or when SDK is explicitly disabled. */}
			{mode === "card" && showRestCheckout ? (
				<div className="space-y-2">
					<div className="space-y-2">
						<Label htmlFor={`visa-c2p-email-${appointmentId}`}>Email</Label>
						<Input
							id={`visa-c2p-email-${appointmentId}`}
							type="email"
							autoComplete="email"
							value={email}
							onChange={event => setEmail(event.target.value)}
							disabled={busy}
							placeholder="you@example.com"
						/>
					</div>
					<div className="space-y-2">
						<Label htmlFor={`visa-c2p-name-${appointmentId}`}>Name on card</Label>
						<Input
							id={`visa-c2p-name-${appointmentId}`}
							autoComplete="cc-name"
							value={cardholderName}
							onChange={event => setCardholderName(event.target.value)}
							disabled={busy}
							placeholder="Jane Doe"
						/>
					</div>
					<div className="space-y-2">
						<Label htmlFor={`visa-c2p-pan-${appointmentId}`}>Card number</Label>
						<Input
							id={`visa-c2p-pan-${appointmentId}`}
							inputMode="numeric"
							autoComplete="cc-number"
							value={cardNumber}
							onChange={event => setCardNumber(event.target.value)}
							disabled={busy}
							placeholder="4111 1111 1111 1111"
						/>
					</div>
					<div className="grid grid-cols-2 gap-2">
						<div className="space-y-2">
							<Label htmlFor={`visa-c2p-exp-${appointmentId}`}>Expiry</Label>
							<Input
								id={`visa-c2p-exp-${appointmentId}`}
								inputMode="numeric"
								autoComplete="cc-exp"
								value={cardExpiry}
								onChange={event => setCardExpiry(event.target.value)}
								disabled={busy}
								placeholder="MM/YY"
							/>
						</div>
						<div className="space-y-2">
							<Label htmlFor={`visa-c2p-cvv-${appointmentId}`}>Security code</Label>
							<Input
								id={`visa-c2p-cvv-${appointmentId}`}
								inputMode="numeric"
								autoComplete="cc-csc"
								value={cardCvv}
								onChange={event => setCardCvv(event.target.value)}
								disabled={busy}
								placeholder="123"
							/>
						</div>
					</div>
					<div className="flex items-start gap-2">
						<Checkbox
							id={`visa-c2p-terms-${appointmentId}`}
							checked={acceptedTerms}
							onCheckedChange={value => setAcceptedTerms(value === true)}
							disabled={busy}
						/>
						<Label htmlFor={`visa-c2p-terms-${appointmentId}`} className="leading-snug font-normal">
							I agree to Visa Click to Pay terms and privacy policy for card enrollment.
						</Label>
					</div>
					<Button
						type="button"
						className="w-full"
						disabled={busy || !acceptedTerms}
						onClick={handlePayWithNewCard}
					>
						{checkout.isPending || completePayment.isPending || enrollCard.isPending
							? "Processing with Visa…"
							: "Pay with Visa"}
					</Button>
				</div>
			) : null}

			{mode === "saved" && savedStep === "email" && showRestCheckout ? (
				<div className="space-y-2">
					<Label htmlFor={`visa-c2p-saved-email-${appointmentId}`}>
						Email on your Click to Pay profile
					</Label>
					<Input
						id={`visa-c2p-saved-email-${appointmentId}`}
						type="email"
						autoComplete="email"
						value={email}
						onChange={event => setEmail(event.target.value)}
						disabled={busy}
						placeholder="you@example.com"
					/>
					<Button
						type="button"
						className="w-full"
						disabled={busy || !email.trim()}
						onClick={handleStartValidation}
					>
						{busy ? "Contacting Visa…" : "Send verification code"}
					</Button>
				</div>
			) : null}

			{mode === "saved" && savedStep === "otp" && showRestCheckout ? (
				<div className="space-y-2">
					<p className="text-muted-foreground text-xs">
						Enter the one-time code Visa sent
						{maskedChannel ? ` to ${maskedChannel}` : ""}.
					</p>
					<Label htmlFor={`visa-c2p-otp-${appointmentId}`}>Verification code</Label>
					<Input
						id={`visa-c2p-otp-${appointmentId}`}
						inputMode="numeric"
						autoComplete="one-time-code"
						value={otp}
						onChange={event => setOtp(event.target.value)}
						disabled={busy}
						placeholder="123456"
					/>
					<div className="flex gap-2">
						<Button
							type="button"
							variant="outline"
							className="flex-1"
							onClick={() => setSavedStep("email")}
						>
							Back
						</Button>
						<Button
							type="button"
							className="flex-1"
							disabled={busy || otp.trim().length < 4}
							onClick={handleVerifyOtp}
						>
							{busy ? "Verifying…" : "Verify & load cards"}
						</Button>
					</div>
				</div>
			) : null}

			{mode === "saved" && savedStep === "cards" && showRestCheckout ? (
				<div className="space-y-3">
					<RadioGroup
						value={selectedCardId}
						onValueChange={value => setSelectedCardId(String(value))}
					>
						{cards.map(card => {
							const id = `visa-card-${card.srcDigitalCardId}`
							const label =
								card.presentationName ??
								(card.panLastFour ? `Visa ·••• ${card.panLastFour}` : "Visa card")
							return (
								<div key={card.srcDigitalCardId} className="flex items-center gap-2">
									<RadioGroupItem id={id} value={card.srcDigitalCardId} />
									<Label htmlFor={id} className="font-normal">
										{label}
									</Label>
								</div>
							)
						})}
					</RadioGroup>
					<Button
						type="button"
						className="w-full"
						disabled={busy || !selectedCardId}
						onClick={handlePayWithSavedCard}
					>
						{checkout.isPending || completePayment.isPending
							? "Processing with Visa…"
							: "Pay with saved card"}
					</Button>
				</div>
			) : null}

			{stepError ? (
				<p className="text-destructive text-xs" role="alert">
					{stepError}
				</p>
			) : null}
		</div>
	)
}
