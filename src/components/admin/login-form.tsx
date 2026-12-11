"use client";

import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { EyeCloseIcon, EyeIcon } from "@/icons";
import { adminApi } from "@/lib/api/admin";
import { ApiError } from "@/lib/api/http";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";

const USE_MOCKS = process.env.NEXT_PUBLIC_USE_MOCKS === "1";

/** Only same-site admin paths are followed after sign-in. */
function safeNext(value: string | null) {
  if (value && value.startsWith("/admin") && !value.startsWith("//")) return value;
  return "/admin";
}

const inputClass =
  "h-11 w-full rounded-[10px] border border-gray-300 bg-white px-4 text-sm text-gray-800 shadow-theme-xs outline-hidden placeholder:text-gray-400 focus:border-brand-300 focus:ring-3 focus:ring-brand-500/20 aria-invalid:border-red-500 dark:border-gray-700 dark:bg-gray-900 dark:text-white/90 dark:placeholder:text-white/30";

export function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const onSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await adminApi.login(email.trim(), password);
      router.replace(safeNext(params.get("next")));
    } catch (err) {
      setError(
        err instanceof ApiError && (err.status === 401 || err.status === 400 || err.status === 422)
          ? "That email and password don't match an admin account."
          : err instanceof Error
            ? err.message
            : "Sign-in failed.",
      );
      setBusy(false);
    }
  };

  return (
    <form onSubmit={onSubmit} className="space-y-5" noValidate>
      <div>
        <label htmlFor="email" className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-400">
          Email
        </label>
        <input
          id="email"
          type="email"
          autoComplete="username"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          aria-invalid={error ? true : undefined}
          className={inputClass}
          placeholder="you@example.com"
        />
      </div>
      <div>
        <label htmlFor="password" className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-400">
          Password
        </label>
        <div className="relative">
          <input
            id="password"
            type={show ? "text" : "password"}
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            aria-invalid={error ? true : undefined}
            className={`${inputClass} pe-12`}
          />
          <button
            type="button"
            onClick={() => setShow((s) => !s)}
            aria-label={show ? "Hide password" : "Show password"}
            className="absolute end-3 top-1/2 -translate-y-1/2 text-gray-500 dark:text-gray-400"
          >
            {show ? <EyeIcon className="size-5" /> : <EyeCloseIcon className="size-5" />}
          </button>
        </div>
      </div>
      {error && (
        <p role="alert" className="text-sm text-red-600 dark:text-red-400">
          {error}
        </p>
      )}
      <Button type="submit" size="lg" className="w-full" disabled={busy || !email || !password}>
        {busy && <Spinner className="text-white" />}
        Sign in
      </Button>
      {USE_MOCKS && (
        <p className="rounded-xl border border-dashed border-gray-300 p-3 text-xs text-gray-500 dark:border-gray-700 dark:text-gray-400">
          Mock mode: sign in with <code>admin@chihozhwa.test</code> and{" "}
          <code>demo-password</code>.
        </p>
      )}
    </form>
  );
}
