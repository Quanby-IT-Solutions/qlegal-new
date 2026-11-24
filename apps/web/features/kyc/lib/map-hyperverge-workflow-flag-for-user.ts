type FlagMapping = {
	pattern: RegExp
	message: string
}

/** User-facing copy for HyperVerge workflow flags (`Module: technical message`). */
const FLAG_MAPPINGS: FlagMapping[] = [
	{
		pattern: /face match failed/i,
		message:
			"Your selfie did not match the photo on your ID. Take a clear selfie in good lighting and make sure your face is fully visible.",
	},
	{
		pattern: /face match/i,
		message:
			"We could not confirm that your selfie matches your ID photo. Retake both with your face centered and well lit.",
	},
	{
		pattern: /no live face|live face.*fail|liveness.*fail/i,
		message:
			"We could not confirm you were physically present. Retake your selfie in good lighting, facing the camera directly.",
	},
	{
		pattern: /eyes closed|eye(s)? closed/i,
		message: "Your eyes appeared closed in the selfie. Keep your eyes open and look at the camera.",
	},
	{
		pattern: /face occlud|occlusion|face covered|mask/i,
		message:
			"Part of your face was hidden. Remove hats, masks, or anything covering your face and try again.",
	},
	{
		pattern: /multiple face/i,
		message: "More than one face was detected. Retake the photo with only you in the frame.",
	},
	{
		pattern: /blur|poor quality|low quality|image quality/i,
		message:
			"The photo was too blurry or dark. Use a steady hand, good lighting, and a plain background.",
	},
	{
		pattern: /expir(ed|y)|invalid.*expiry|invalidDateOfExpiry/i,
		message: "Your government ID appears expired. Use a valid, unexpired ID and try again.",
	},
	{
		pattern: /document.*not supported|unsupported.*document|invalid document/i,
		message:
			"That ID type could not be verified. Use a clear photo of a supported government-issued ID.",
	},
	{
		pattern: /name.*mismatch|name.*does not match/i,
		message:
			"The name on your ID did not match your account details. Use an ID that matches your profile name.",
	},
	{
		pattern: /age|minor|below.*threshold/i,
		message: "You must meet the minimum age requirement to complete identity verification.",
	},
	{
		pattern: /spoof|fake|manipulation|screen capture|printed photo/i,
		message:
			"The verification could not confirm a live photo. Retake your selfie in person—do not use a photo of a photo or screen.",
	},
	{
		pattern: /id.*not readable|ocr.*fail|could not read|text.*not found/i,
		message:
			"We could not read your ID clearly. Retake a flat, well-lit photo with all text and edges visible.",
	},
	{
		pattern: /glare|reflection|flash/i,
		message:
			"Glare on your ID made it hard to read. Retake the photo without flash or strong reflections.",
	},
	{
		pattern: /cropp|cut off|partial/i,
		message: "Part of your ID was cut off. Include the full front of your ID in the photo.",
	},
]

function splitWorkflowFlag(flag: string): { moduleLabel: string; message: string } {
	const trimmed = flag.trim()
	const colonIdx = trimmed.indexOf(":")
	if (colonIdx < 0) {
		return { moduleLabel: "", message: trimmed }
	}
	return {
		moduleLabel: trimmed.slice(0, colonIdx).trim(),
		message: trimmed.slice(colonIdx + 1).trim(),
	}
}

function fallbackFromModule(moduleLabel: string): string | null {
	const moduleName = moduleLabel.toLowerCase()
	if (
		moduleName.includes("facematch") ||
		moduleName.includes("selfie") ||
		moduleName.includes("face match")
	) {
		return "We could not match your selfie with your ID. Retake both photos in good lighting."
	}
	if (moduleName.includes("liveness")) {
		return "We could not confirm a live selfie. Retake your photo facing the camera in good lighting."
	}
	if (moduleName.includes("ocr") || moduleName.includes(" id") || moduleName.endsWith("id")) {
		return "We could not verify your government ID. Retake a clear, well-lit photo of the full ID."
	}
	return null
}

export function mapHypervergeWorkflowFlagForUser(flag: string): string {
	const { moduleLabel, message } = splitWorkflowFlag(flag)
	const haystack = `${moduleLabel} ${message}`.trim()
	if (!haystack) return flag

	for (const { pattern, message: userMessage } of FLAG_MAPPINGS) {
		if (pattern.test(haystack) || pattern.test(message)) {
			return userMessage
		}
	}

	const moduleFallback = moduleLabel ? fallbackFromModule(moduleLabel) : null
	if (moduleFallback) return moduleFallback

	return "We could not complete verification with the photos provided. Retake clear photos of your ID and selfie, then try again."
}

export function mapHypervergeWorkflowFlagsForUser(flags: string[]): string[] {
	const seen = new Set<string>()
	const mapped: string[] = []
	for (const flag of flags) {
		const userMessage = mapHypervergeWorkflowFlagForUser(flag)
		if (seen.has(userMessage)) continue
		seen.add(userMessage)
		mapped.push(userMessage)
	}
	return mapped
}
