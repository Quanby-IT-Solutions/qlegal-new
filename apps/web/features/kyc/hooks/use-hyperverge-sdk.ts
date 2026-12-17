"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import type {
	HypervergeSdkConfigResponse,
	HypervergeWorkflowKind,
	StartHypervergeAttemptResponse,
	UserProfile,
} from "@repo/contracts"

import { useIsMobile } from "@/core/hooks/use-mobile"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import {
	syncAuthProfileCaches,
	useAuthProfileMeQuery,
} from "@/features/dashboard/api/dashboard.hooks"
import { openInhouseKycDialog } from "@/features/kyc/components/inhouse-kyc-dialog"
import {
	isIdentityBlockedAsDuplicate,
	isIdentityRenewalPending,
} from "@/features/kyc/lib/identity-renewal-pending"
import {
	IDENTITY_DUPLICATE_BLOCKED_DESCRIPTION,
	IDENTITY_DUPLICATE_BLOCKED_TITLE,
	identityRenewalCopy,
	isKycAlreadyVerifiedMessage,
	isKycAwaitingReviewMessage,
	isKycDuplicateIdentityMessage,
	KYC_ALREADY_VERIFIED_TOAST_DESCRIPTION,
	PENDING_IDENTITY_DESCRIPTION,
} from "@/features/kyc/lib/identity-reverification-copy"
import { loadInhouseKycConfig } from "@/features/kyc/lib/inhouse-kyc"
import {
	KYC_VERIFICATION_COMING_SOON_MESSAGE,
	KYC_VERIFICATION_TEMPORARILY_DISABLED,
} from "@/features/kyc/lib/kyc-verification-gate"
import { pollProfileAfterKycSuccess } from "@/features/kyc/lib/profile-government-id-details-pending"
import {
	useDismissIdentityExpiryNoticeMutation,
	useHypervergeSdkConfigQuery,
	useStartHypervergeAttemptMutation,
	useSyncHypervergeSdkCallbackMutation,
} from "@/features/onboarding/api/onboarding.hooks"

interface HyperKycConfigInstance {
	supportDarkMode?: (v: boolean) => void
	setInputs?: (inputs: Record<string, unknown>) => void
}

declare global {
	interface Window {
		HyperKYCModule?: {
			launch: (
				config: HyperKycConfigInstance,
				callback: (result: { status: string }) => void
			) => Promise<void>
			prefetch?: (appId: string, workflowId: string, callback?: () => void) => void
		}
		HyperKycConfig?: new (authToken: string, showLandingPage?: boolean) => HyperKycConfigInstance
	}
}

export interface UseHyperVergeSdkOptions {
	initialProfile?: UserProfile | null
	/** Only `onboarding` (full KYC); liveness runs on HyperVerge's hosted face-auth page. */
	workflow?: HypervergeWorkflowKind
	/** When true, clears post-expiry notice before launching (quanby profile / dialog parity). Default true. */
	skipExpiryGate?: boolean
	onComplete?: (rawStatus: string) => void
}

const DEFAULT_SDK_VERSION = "11.5.0"

/** Shared per src so a launch during an in-flight prefetch waits for the same script load. */
const scriptLoads = new Map<string, Promise<void>>()

function loadScript(src: string): Promise<void> {
	if (typeof window === "undefined") return Promise.resolve()
	const pending = scriptLoads.get(src)
	if (pending) return pending
	const load = new Promise<void>((resolve, reject) => {
		const script = document.createElement("script")
		script.src = src
		script.async = true
		script.onload = () => resolve()
		script.onerror = () => {
			script.remove()
			scriptLoads.delete(src)
			reject(new Error(`Failed to load script: ${src}`))
		}
		document.head.appendChild(script)
	})
	scriptLoads.set(src, load)
	return load
}

function hypervergeSdkUrl(sdkVersion: string | null | undefined): string {
	const version = sdkVersion?.trim() || DEFAULT_SDK_VERSION
	return `https://hv-web-sdk-cdn.hyperverge.co/hyperverge-web-sdk@${version}/src/sdk.min.js`
}

/** Longest a launch waits on an unfinished prefetch before opening the SDK anyway. */
const PREFETCH_WAIT_BEFORE_LAUNCH_MS = 15_000

/**
 * `HyperKYCModule.prefetch` resets and re-caches on every call, so run it once per app + workflow per
 * page load. Each entry settles when the SDK reports prefetch complete (its callback also fires on error).
 */
const prefetchedWorkflows = new Map<string, Promise<void>>()

function prefetchKey(appId: string, workflowId: string): string {
	return `${appId}:${workflowId}`
}

function prefetchHypervergeWorkflow(config: HypervergeSdkConfigResponse): void {
	const appId = config.appId
	if (!appId) return
	const key = prefetchKey(appId, config.workflowId)
	if (prefetchedWorkflows.has(key)) return
	const done = loadScript(hypervergeSdkUrl(config.sdkVersion)).then(
		() =>
			new Promise<void>(resolve => {
				const prefetch = window.HyperKYCModule?.prefetch
				if (!prefetch) {
					resolve()
					return
				}
				prefetch(appId, config.workflowId, () => resolve())
			})
	)
	prefetchedWorkflows.set(key, done)
	done.catch(() => prefetchedWorkflows.delete(key))
}

/**
 * HyperVerge: launching while prefetch is still running can leave the workflow stuck loading, so wait
 * (bounded) for an in-flight prefetch. Never starts one here; prefetch must run well before launch.
 */
async function waitForHypervergePrefetch(appId: string | null, workflowId: string): Promise<void> {
	if (!appId) return
	const pending = prefetchedWorkflows.get(prefetchKey(appId, workflowId))
	if (!pending) return
	let timer: ReturnType<typeof setTimeout> | undefined
	await Promise.race([
		pending.catch(() => undefined),
		new Promise<void>(resolve => {
			timer = setTimeout(resolve, PREFETCH_WAIT_BEFORE_LAUNCH_MS)
		}),
	])
	clearTimeout(timer)
}

export function useHyperVergeSdk(options: UseHyperVergeSdkOptions = {}) {
	const workflow = options.workflow ?? "onboarding"
	const skipExpiryGate = options.skipExpiryGate ?? true
	const onCompleteRef = useRef(options.onComplete)
	useEffect(() => {
		onCompleteRef.current = options.onComplete
	}, [options.onComplete])
	// Toasts are hidden below md, so a declined or failed check also shows in the flow's error text.
	const isMobile = useIsMobile()
	const isMobileRef = useRef(isMobile)
	useEffect(() => {
		isMobileRef.current = isMobile
	}, [isMobile])

	const sdkConfigQ = useHypervergeSdkConfigQuery(workflow)
	const sdkConfig = sdkConfigQ.data
	useEffect(() => {
		if (sdkConfig) prefetchHypervergeWorkflow(sdkConfig)
	}, [sdkConfig])

	const profileQ = useAuthProfileMeQuery(options.initialProfile)
	const queryClient = useQueryClient()
	const startMut = useStartHypervergeAttemptMutation()
	const syncMut = useSyncHypervergeSdkCallbackMutation()
	const dismissMut = useDismissIdentityExpiryNoticeMutation()
	const [status, setStatus] = useState<"idle" | "loading" | "launching" | "done">("idle")
	const [error, setError] = useState<string | null>(null)
	const busyRef = useRef(false)
	const profile = profileQ.data as UserProfile | undefined
	const refetchProfileAndSyncCaches = useCallback(async () => {
		const result = await profileQ.refetch()
		if (result.data) syncAuthProfileCaches(queryClient, result.data as UserProfile)
		return result
	}, [profileQ, queryClient])
	// Verified identity means any prior launch error is stale — derive, don't clear in an effect.
	const displayError = profile?.identityStatus === "verified" ? null : error

	const launch = useCallback(async () => {
		if (busyRef.current) return

		if (KYC_VERIFICATION_TEMPORARILY_DISABLED && workflow === "onboarding") {
			toast.message("Coming soon", { description: KYC_VERIFICATION_COMING_SOON_MESSAGE })
			setError(KYC_VERIFICATION_COMING_SOON_MESSAGE)
			onCompleteRef.current?.("blocked")
			return
		}

		busyRef.current = true
		setStatus("loading")
		setError(null)

		if (!profile) {
			const msg = "Could not load your profile. Try refreshing the page."
			setError(msg)
			toast.error(msg)
			busyRef.current = false
			setStatus("done")
			onCompleteRef.current?.("error")
			return
		}

		if (workflow === "onboarding" && isIdentityBlockedAsDuplicate(profile)) {
			toast.error(IDENTITY_DUPLICATE_BLOCKED_TITLE, {
				description: IDENTITY_DUPLICATE_BLOCKED_DESCRIPTION,
			})
			setError(IDENTITY_DUPLICATE_BLOCKED_DESCRIPTION)
			busyRef.current = false
			setStatus("done")
			onCompleteRef.current?.("blocked")
			return
		}

		if (workflow === "onboarding" && profile.identityStatus === "pending") {
			toast.message("Verification in progress", { description: PENDING_IDENTITY_DESCRIPTION })
			busyRef.current = false
			setStatus("done")
			onCompleteRef.current?.("blocked")
			return
		}

		if (workflow === "onboarding" && profile.identityStatus === "verified") {
			toast.message("Identity already verified", {
				description: KYC_ALREADY_VERIFIED_TOAST_DESCRIPTION,
			})
			busyRef.current = false
			setStatus("done")
			onCompleteRef.current?.("auto_approved")
			return
		}

		const renewalPending = workflow === "onboarding" && isIdentityRenewalPending(profile)

		if (renewalPending && !skipExpiryGate) {
			toast.error(
				`${identityRenewalCopy(profile).bannerMessage} Open Profile → Identity verification to continue.`
			)
			busyRef.current = false
			setStatus("done")
			onCompleteRef.current?.("blocked")
			return
		}

		if (workflow === "onboarding" && renewalPending && skipExpiryGate) {
			try {
				await dismissMut.mutateAsync()
			} catch {
				toast.error("Could not continue. Please try again.")
				busyRef.current = false
				setStatus("done")
				onCompleteRef.current?.("error")
				return
			}
		}

		// KYC_PROVIDER=inhouse on the API: profile KYC runs on Quanby's own eKYC (qkyc), not HyperVerge.
		if (workflow === "onboarding") {
			const kycConfig = await loadInhouseKycConfig()
			if (kycConfig.provider === "inhouse") {
				setStatus("launching")
				try {
					const outcome = await openInhouseKycDialog(kycConfig.idTypes)
					const refreshed = await refetchProfileAndSyncCaches()
					const next = refreshed.data as UserProfile | undefined
					const s = outcome.status
					if (s === "approved") {
						setError(null)
						if (next?.identityStatus === "verified")
							toast.success("Identity verification completed.")
						else toast.message("Verification is still being finalized.")
					} else if (s === "needs_review") {
						toast.message("Verification is under review.")
					} else if (s === "declined") {
						const expired = outcome.result?.nextAction === "select_different_id"
						const msg = expired
							? (outcome.result?.userMessage ??
								"This ID has expired. Please choose a different valid ID to continue.")
							: "Verification was declined. You can try again with clearer photos."
						toast.error(msg)
						if (isMobileRef.current) setError(msg)
					} else if (s === "user_cancelled") {
						toast.message("Verification cancelled.")
					}
					onCompleteRef.current?.(s)
				} catch (e) {
					const msg = e instanceof Error ? e.message : "Verification failed to open"
					setError(msg)
					toast.error(msg)
					onCompleteRef.current?.("error")
				}
				busyRef.current = false
				setStatus("done")
				return
			}
		}

		let attempt: StartHypervergeAttemptResponse
		try {
			const startMutate = startMut.mutateAsync as unknown as (vars: {
				workflow: HypervergeWorkflowKind
			}) => Promise<StartHypervergeAttemptResponse>
			attempt = await startMutate({ workflow })
		} catch (e) {
			const msg = getOrpcMutationErrorMessage(e, "Could not start verification")
			if (isKycDuplicateIdentityMessage(msg)) {
				await refetchProfileAndSyncCaches()
				toast.error(IDENTITY_DUPLICATE_BLOCKED_TITLE, {
					description: IDENTITY_DUPLICATE_BLOCKED_DESCRIPTION,
				})
				setError(IDENTITY_DUPLICATE_BLOCKED_DESCRIPTION)
				busyRef.current = false
				setStatus("done")
				onCompleteRef.current?.("blocked")
				return
			}
			if (isKycAwaitingReviewMessage(msg)) {
				await refetchProfileAndSyncCaches()
				setError(null)
				toast.message("Verification in progress", { description: PENDING_IDENTITY_DESCRIPTION })
				busyRef.current = false
				setStatus("done")
				onCompleteRef.current?.("blocked")
				return
			}
			if (isKycAlreadyVerifiedMessage(msg)) {
				const refreshed = await refetchProfileAndSyncCaches()
				const next = refreshed.data as UserProfile | undefined
				if (next?.identityStatus === "verified") {
					setError(null)
					toast.message("Identity already verified", {
						description: KYC_ALREADY_VERIFIED_TOAST_DESCRIPTION,
					})
					busyRef.current = false
					setStatus("done")
					onCompleteRef.current?.("auto_approved")
					return
				}
				setError(msg)
				toast.message("Identity already verified", {
					description: "Refresh the page if your verification status does not update.",
				})
				busyRef.current = false
				setStatus("done")
				onCompleteRef.current?.("error")
				return
			}
			setError(msg)
			toast.error(msg)
			busyRef.current = false
			setStatus("done")
			onCompleteRef.current?.("error")
			return
		}

		if (!attempt.sdkToken) {
			const msg =
				"HyperVerge could not mint an SDK token. Check API logs for the auth error (often a regional outage). Confirm HYPERVERGE_APP_ID, HYPERVERGE_APP_KEY, and HYPERVERGE_API_URL on the API."
			setError(msg)
			toast.error(msg)
			busyRef.current = false
			setStatus("done")
			onCompleteRef.current?.("error")
			return
		}

		try {
			await loadScript(hypervergeSdkUrl(attempt.sdkVersion))
		} catch (err) {
			const msg = err instanceof Error ? err.message : "Failed to load verification SDK"
			setError(msg)
			toast.error(msg)
			busyRef.current = false
			setStatus("done")
			onCompleteRef.current?.("error")
			return
		}

		const HyperKycConfig = window.HyperKycConfig
		const HyperKYCModule = window.HyperKYCModule
		if (!HyperKycConfig || !HyperKYCModule) {
			const msg = "Verification SDK not available. Please refresh and try again."
			setError(msg)
			toast.error(msg)
			busyRef.current = false
			setStatus("done")
			onCompleteRef.current?.("error")
			return
		}

		setStatus("launching")
		await waitForHypervergePrefetch(attempt.appId, attempt.workflowId)
		const config = new HyperKycConfig(attempt.sdkToken, false)
		if (typeof config.supportDarkMode === "function") {
			config.supportDarkMode(true)
		}

		try {
			const previousDisplayName =
				[
					profile.firstName?.trim() ?? "",
					profile.middleName?.trim() ?? "",
					profile.lastName?.trim() ?? "",
				]
					.filter(Boolean)
					.join(" ") ||
				profile.name?.trim() ||
				""

			const finishedStatus = await new Promise<string>((resolve, reject) => {
				void HyperKYCModule.launch(config, (result: { status: string }) => {
					const raw = (result?.status ?? "").trim()
					void (
						syncMut.mutateAsync as unknown as (input: {
							transactionId: string
							status: string
						}) => Promise<unknown>
					)({
						transactionId: attempt.transactionId,
						status: raw || "unknown",
					})
						.then(async () => {
							const s = raw.toLowerCase().replace(/\s+/g, "_")
							if (workflow === "onboarding" && s !== "user_cancelled" && s !== "user_canceled") {
								const refreshed = await refetchProfileAndSyncCaches()
								if (isIdentityBlockedAsDuplicate(refreshed.data as UserProfile | undefined)) {
									toast.error(IDENTITY_DUPLICATE_BLOCKED_TITLE, {
										description: IDENTITY_DUPLICATE_BLOCKED_DESCRIPTION,
									})
									setError(IDENTITY_DUPLICATE_BLOCKED_DESCRIPTION)
									resolve("blocked")
									return
								}
							}
							if (s === "auto_approved" || s === "approved" || s === "success") {
								setError(null)
								if (workflow !== "onboarding") {
									toast.success("Identity verification completed.")
								} else {
									const finishing = toast.loading("Finishing your verification…", {
										description:
											"Confirming your identity with HyperVerge. This can take up to a minute.",
									})
									// Identity stays pending until the HyperVerge webhook confirms it and dedupe passes.
									const next = await pollProfileAfterKycSuccess(() => refetchProfileAndSyncCaches())
									toast.dismiss(finishing)
									if (isIdentityBlockedAsDuplicate(next)) {
										toast.error(IDENTITY_DUPLICATE_BLOCKED_TITLE, {
											description: IDENTITY_DUPLICATE_BLOCKED_DESCRIPTION,
										})
										setError(IDENTITY_DUPLICATE_BLOCKED_DESCRIPTION)
										resolve("blocked")
										return
									}
									if (next?.identityStatus === "verified") {
										toast.success("Identity verification completed.")
									} else {
										toast.message("Verification is still being finalized.", {
											description:
												"Your profile will update as soon as HyperVerge confirms your result.",
										})
									}
									const nextDisplayName = next
										? [
												next.firstName?.trim() ?? "",
												next.middleName?.trim() ?? "",
												next.lastName?.trim() ?? "",
											]
												.filter(Boolean)
												.join(" ") ||
											next.name?.trim() ||
											""
										: ""
									if (
										!next?.kycNameReviewRequired &&
										nextDisplayName &&
										previousDisplayName &&
										nextDisplayName.replace(/\s+/g, " ").toLowerCase() !==
											previousDisplayName.replace(/\s+/g, " ").toLowerCase()
									) {
										toast.success("Your name was updated from your verified ID.")
									}
								}
							} else if (s === "auto_declined" || s === "declined") {
								toast.error("Verification was declined. You can try again with clearer documents.")
								if (isMobileRef.current) setError("Verification was declined.")
							} else if (s === "needs_review" || s === "manual_review") {
								toast.message("Verification is under review.")
							} else if (s === "user_cancelled" || s === "user_canceled") {
								toast.message("Verification cancelled.")
							} else if (s === "error") {
								toast.error("Something went wrong during verification.")
								if (isMobileRef.current) setError("Something went wrong during verification.")
							}
							resolve(s)
						})
						.catch(async err => {
							const next = await pollProfileAfterKycSuccess(() => refetchProfileAndSyncCaches(), {
								maxAttempts: 20,
								intervalMs: 1500,
							})
							if (next?.identityStatus === "verified") {
								toast.success("Identity verification completed.")
								setError(null)
								resolve(raw.toLowerCase().replace(/\s+/g, "_"))
								return
							}
							const msg = getOrpcMutationErrorMessage(
								err,
								"Could not save verification result. Check your connection and try again."
							)
							toast.error(msg)
							reject(new Error(msg))
						})
				}).catch((err: unknown) => {
					reject(err instanceof Error ? err : new Error("Verification failed to open"))
				})
			})

			onCompleteRef.current?.(finishedStatus)
			busyRef.current = false
			setStatus("done")
		} catch (e) {
			const msg = getOrpcMutationErrorMessage(e, "Verification failed to open")
			setError(msg)
			toast.error(msg)
			busyRef.current = false
			setStatus("done")
			onCompleteRef.current?.("error")
		}
	}, [
		dismissMut,
		profile,
		profileQ,
		refetchProfileAndSyncCaches,
		skipExpiryGate,
		startMut,
		syncMut,
		workflow,
	])

	const isLoading =
		status === "loading" || status === "launching" || startMut.isPending || dismissMut.isPending

	return { launch, isLoading, error: displayError, status }
}
