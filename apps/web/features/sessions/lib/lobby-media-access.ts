export type LobbyMediaIssue = "denied" | "missing" | "busy" | "insecure" | "unsupported" | "error"

export function lobbyMediaIssue(error: unknown): LobbyMediaIssue {
	const name = error && typeof error === "object" && "name" in error ? String(error.name) : ""
	if (name === "NotAllowedError" || name === "PermissionDeniedError" || name === "SecurityError") {
		return "denied"
	}
	if (
		name === "NotFoundError" ||
		name === "DevicesNotFoundError" ||
		name === "OverconstrainedError"
	) {
		return "missing"
	}
	if (name === "NotReadableError" || name === "TrackStartError" || name === "AbortError") {
		return "busy"
	}
	return "error"
}

export function lobbyMediaIssueMessage(issue: LobbyMediaIssue): string {
	switch (issue) {
		case "denied":
			return "The browser blocked the camera or microphone. Use the browser button to enable them. If that prompt does not appear, open the lock icon in the address bar and set Camera and Microphone to Allow, then try again."
		case "missing":
			return "No working camera or microphone was found. Connect both devices, then try again."
		case "busy":
			return "The camera or microphone is already in use by another app or tab. Close it, then try again."
		case "insecure":
			return "Camera and microphone access only works on a secure page. Open this lobby over HTTPS, then try again."
		case "unsupported":
			return "This browser cannot use a camera or microphone. Open the lobby in a current Chrome, Edge, Firefox, or Safari."
		default:
			return "Could not start the camera and microphone. Allow both permissions, then try again."
	}
}

function stopStream(stream: MediaStream | undefined) {
	stream?.getTracks().forEach(track => track.stop())
}

/**
 * Ask for camera and microphone together so the browser shows one permission prompt.
 * If that prompt is dismissed or denied, ask for each device again — a click on
 * "Allow camera and microphone" is a user gesture, so the browser can show the prompt again.
 */
export async function requestLobbyCameraAndMicrophone(
	getUserMedia: (constraints: MediaStreamConstraints) => Promise<MediaStream>
): Promise<MediaStream> {
	try {
		return await getUserMedia({ audio: true, video: true })
	} catch (combinedError) {
		if (lobbyMediaIssue(combinedError) !== "denied") throw combinedError

		const [videoResult, audioResult] = await Promise.allSettled([
			getUserMedia({ audio: false, video: true }),
			getUserMedia({ audio: true, video: false }),
		])
		const videoStream = videoResult.status === "fulfilled" ? videoResult.value : undefined
		const audioStream = audioResult.status === "fulfilled" ? audioResult.value : undefined
		const videoTracks = videoStream?.getVideoTracks() ?? []
		const audioTracks = audioStream?.getAudioTracks() ?? []
		if (videoTracks.length > 0 && audioTracks.length > 0) {
			return new MediaStream([...audioTracks, ...videoTracks])
		}
		stopStream(videoStream)
		stopStream(audioStream)
		if (videoResult.status === "rejected") throw videoResult.reason
		if (audioResult.status === "rejected") throw audioResult.reason
		throw combinedError
	}
}
