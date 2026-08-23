/**
 * Upload alert audio helpers (Web Audio chime + Web Speech voice).
 * Browsers may block audio/speech until the user has interacted with the page once.
 */

const VOICE_PHRASE = "New upload."
const QUOTE_PAID_VOICE_PHRASE = "Quote paid."

let sharedContext: AudioContext | null = null
let unlockBound = false
let preferredVoice: SpeechSynthesisVoice | null = null
let voiceWarmedUp = false

function getAudioContext(): AudioContext | null {
	if (typeof window === "undefined") return null
	const Ctx =
		window.AudioContext ??
		(window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
	if (!Ctx) return null
	if (!sharedContext || sharedContext.state === "closed") {
		sharedContext = new Ctx()
	}
	return sharedContext
}

function getSynthesis(): SpeechSynthesis | null {
	if (typeof window === "undefined") return null
	return window.speechSynthesis ?? null
}

function pickPreferredVoice(voices: SpeechSynthesisVoice[]): SpeechSynthesisVoice | null {
	if (voices.length === 0) return null

	const preferredNames = [
		"Google US English",
		"Microsoft Aria",
		"Microsoft Jenny",
		"Samantha",
		"Alex",
	]

	for (const name of preferredNames) {
		const match = voices.find(voice => voice.name.includes(name))
		if (match) return match
	}

	return (
		voices.find(voice => /^en(-|_|$)/i.test(voice.lang) && voice.localService) ??
		voices.find(voice => /^en(-|_|$)/i.test(voice.lang)) ??
		voices[0] ??
		null
	)
}

function refreshPreferredVoice() {
	const synthesis = getSynthesis()
	if (!synthesis) return
	preferredVoice = pickPreferredVoice(synthesis.getVoices())
}

function buildUtterance(text: string): SpeechSynthesisUtterance {
	const utterance = new SpeechSynthesisUtterance(text)
	utterance.rate = 1.25
	utterance.pitch = 1
	utterance.volume = 1
	utterance.lang = preferredVoice?.lang ?? "en-US"
	if (preferredVoice) {
		utterance.voice = preferredVoice
	}
	return utterance
}

/**
 * Chrome often stalls ~1s after cancel()+speak(). Warm with a silent utterance on
 * first gesture, and only cancel when something is already speaking.
 */
function warmUpSpeechEngine() {
	const synthesis = getSynthesis()
	if (!synthesis || voiceWarmedUp) return
	voiceWarmedUp = true
	refreshPreferredVoice()
	if (synthesis.paused) {
		synthesis.resume()
	}
	const warm = buildUtterance(" ")
	warm.volume = 0
	warm.rate = 2
	synthesis.speak(warm)
	synthesis.cancel()
}

function unlockMedia() {
	if (unlockBound || typeof window === "undefined") return
	unlockBound = true

	const warmUp = () => {
		const ctx = getAudioContext()
		if (ctx?.state === "suspended") {
			void ctx.resume().catch(() => undefined)
		}
		warmUpSpeechEngine()
	}

	window.addEventListener("pointerdown", warmUp, { once: true, passive: true })
	window.addEventListener("keydown", warmUp, { once: true })

	const synthesis = getSynthesis()
	if (synthesis) {
		refreshPreferredVoice()
		synthesis.addEventListener("voiceschanged", refreshPreferredVoice)
	}
}

unlockMedia()

function playLayer(
	ctx: AudioContext,
	{
		frequency,
		type,
		startAt,
		durationSec,
		peakGain,
		attackSec = 0.012,
	}: {
		frequency: number
		type: OscillatorType
		startAt: number
		durationSec: number
		peakGain: number
		attackSec?: number
	}
) {
	const oscillator = ctx.createOscillator()
	const gain = ctx.createGain()
	oscillator.type = type
	oscillator.frequency.setValueAtTime(frequency, startAt)
	gain.gain.setValueAtTime(0.0001, startAt)
	gain.gain.exponentialRampToValueAtTime(peakGain, startAt + attackSec)
	gain.gain.exponentialRampToValueAtTime(0.0001, startAt + durationSec)
	oscillator.connect(gain)
	gain.connect(ctx.destination)
	oscillator.start(startAt)
	oscillator.stop(startAt + durationSec + 0.03)
}

function playAlertPulse(ctx: AudioContext, startAt: number, frequency: number) {
	playLayer(ctx, {
		frequency,
		type: "square",
		startAt,
		durationSec: 0.16,
		peakGain: 0.22,
	})
	playLayer(ctx, {
		frequency,
		type: "sine",
		startAt,
		durationSec: 0.2,
		peakGain: 0.28,
	})
	playLayer(ctx, {
		frequency: frequency * 2,
		type: "triangle",
		startAt,
		durationSec: 0.14,
		peakGain: 0.12,
	})
}

/** Loud triple-pulse chime for new principal document uploads. */
export function playDocumentUploadNotificationSound(): void {
	try {
		const ctx = getAudioContext()
		if (!ctx) return
		if (ctx.state === "suspended") {
			void ctx.resume().catch(() => undefined)
		}
		const now = ctx.currentTime
		playAlertPulse(ctx, now, 880)
		playAlertPulse(ctx, now + 0.22, 1175)
		playAlertPulse(ctx, now + 0.44, 1568)
	} catch {
		// Autoplay / AudioContext failures are non-fatal.
	}
}

function speakNotificationPhrase(phrase: string): void {
	try {
		const synthesis = getSynthesis()
		if (!synthesis) return

		if (synthesis.paused) {
			synthesis.resume()
		}
		if (!preferredVoice) {
			refreshPreferredVoice()
		}

		const utterance = buildUtterance(phrase)

		// Avoid Chrome's cancel→speak stall unless an utterance is already active.
		if (synthesis.speaking || synthesis.pending) {
			synthesis.cancel()
			window.setTimeout(() => {
				synthesis.speak(utterance)
			}, 0)
			return
		}

		synthesis.speak(utterance)
	} catch {
		// SpeechSynthesis / autoplay failures are non-fatal.
	}
}

/** Short immediate voice alert — no network wait. */
export function playDocumentUploadNotificationVoice(): void {
	speakNotificationPhrase(VOICE_PHRASE)
}

/** Same chime as document uploads — used when a client pays a booking quote. */
export function playQuotePaidNotificationSound(): void {
	playDocumentUploadNotificationSound()
}

/** Short voice alert when a client pays a booking quote. */
export function playQuotePaidNotificationVoice(): void {
	speakNotificationPhrase(QUOTE_PAID_VOICE_PHRASE)
}
