/* Minimal service worker for OS desktop notifications (Chrome/Edge/Windows). */

self.addEventListener("install", event => {
	event.waitUntil(self.skipWaiting())
})

self.addEventListener("activate", event => {
	event.waitUntil(self.clients.claim())
})

self.addEventListener("notificationclick", event => {
	event.notification.close()
	const targetUrl = event.notification.data?.url || "/appointments"

	event.waitUntil(
		self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(clientList => {
			for (const client of clientList) {
				if ("focus" in client) {
					const focused = client.focus()
					if ("navigate" in client) {
						return focused.then(() => client.navigate(targetUrl)).catch(() => focused)
					}
					client.postMessage({ type: "qlegal:notification-navigate", url: targetUrl })
					return focused
				}
			}
			if (self.clients.openWindow) {
				return self.clients.openWindow(targetUrl)
			}
			return undefined
		})
	)
})
