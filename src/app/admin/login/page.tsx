import { LoginForm } from "@/components/admin/login-form";
import { Logo } from "@/components/brand/logo";
import type { Metadata } from "next";
import { Suspense } from "react";

export const metadata: Metadata = { title: "Sign in" };

export default function LoginPage() {
  return (
    <div className="flex min-h-dvh">
      <div className="flex w-full flex-col justify-center px-6 py-10 lg:w-1/2">
        <div className="mx-auto w-full max-w-md">
          <Logo subtitle="Support admin" className="mb-10" />
          <h1 className="text-title-sm font-semibold text-gray-800 sm:text-title-lg dark:text-white/90">
            Sign in
          </h1>
          <p className="mt-2 mb-8 text-sm text-gray-500 dark:text-gray-400">
            Review conversations, audit what the assistant did on each turn,
            and look up test customers.
          </p>
          <Suspense>
            <LoginForm />
          </Suspense>
        </div>
      </div>
      <div className="relative hidden w-1/2 items-center justify-center overflow-hidden bg-brand-950 lg:flex dark:bg-white/5">
        <div
          aria-hidden
          className="absolute inset-0 opacity-20 [background-image:linear-gradient(to_right,rgba(255,255,255,0.15)_1px,transparent_1px),linear-gradient(to_bottom,rgba(255,255,255,0.15)_1px,transparent_1px)] [background-size:48px_48px]"
        />
        <div className="relative max-w-sm px-8 text-center">
          <p className="text-2xl font-semibold text-white">Every turn, on the record.</p>
          <p className="mt-3 text-sm text-white/60">
            Each reply is shown with the searches, tool calls and model
            requests behind it, exactly as they were made.
          </p>
        </div>
      </div>
    </div>
  );
}
