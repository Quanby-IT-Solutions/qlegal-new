export default function PublicLayout({
	children,
}: Readonly<{
	children: React.ReactNode
}>) {
	// Do not wrap in <main> — public pages own their landmark (avoids nested mains).
	return <div className="min-h-screen">{children}</div>
}
