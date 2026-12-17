export default function NotFound() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-4 p-6 text-center">
      <p className="text-sm font-medium text-brand-500">404</p>
      <h1 className="text-2xl font-semibold text-gray-900">Page not found</h1>
      <p className="max-w-sm text-sm text-gray-500">
        The page you were looking for doesn&apos;t exist or has moved.
      </p>
      {/* A plain link, so that /help always loads as a page of its own. This
          page is served with the microphone turned off, and a page changed in
          place keeps the header it was loaded with, which would block the
          chat's microphone. */}
      <a href="/help" className="text-sm font-medium text-brand-600 underline underline-offset-4">
        Go to help and support
      </a>
    </main>
  );
}
