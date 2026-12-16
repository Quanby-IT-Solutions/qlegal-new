/* Minimal service worker for OS desktop notifications (Chrome/Edge/Windows). */

self.addEventListener("install", event => {
	event.waitUntil(self.skipWaiting())
})

self.addEventListener("activate", event => {
	event.waitUntil(self.clients.claim())
})

function resolveNotificationUrl(raw) {
	const fallback = new URL("/appointments", self.registration.scope).href
	if (!raw || typeof raw !== "string") return fallback
	try {
		return new URL(raw, self.registration.scope).href
	} catch {
		return fallback
	}
}

self.addEventListener("notificationclick", event => {
	event.notification.close()
	const targetUrl = resolveNotificationUrl(event.notification.data?.url)

	event.waitUntil(
		self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(clientList => {
			const preferAvailable = targetUrl.includes("/available-documents")
			const preferred =
				(preferAvailable
					? clientList.find(client => client.url.includes("/available-documents"))
					: null) || clientList[0]

			if (preferred && "focus" in preferred) {
				const focused = preferred.focus()
				if ("navigate" in preferred) {
					return focused.then(() => preferred.navigate(targetUrl)).catch(() => focused)
				}
				preferred.postMessage({ type: "qlegal:notification-navigate", url: targetUrl })
				return focused
			}
			if (self.clients.openWindow) {
				return self.clients.openWindow(targetUrl)
			}
			return undefined
		})
	)
})

self.addEventListener("push", event => {
	let data = {}
	try {
		data = event.data ? event.data.json() : {}
	} catch {
		data = { body: event.data ? event.data.text() : "" }
	}
	const title = typeof data.title === "string" && data.title ? data.title : "New message"
	const body = typeof data.body === "string" ? data.body : ""
	const tag = typeof data.tag === "string" && data.tag ? data.tag : "qchat-message"
	const url = resolveNotificationUrl(typeof data.url === "string" ? data.url : "/qchat")

	event.waitUntil(
		self.registration.showNotification(title, {
			body,
			tag,
			icon: "/apple-touch-icon.png",
			badge: "/apple-touch-icon.png",
			data: { url },
		})
	)
})
