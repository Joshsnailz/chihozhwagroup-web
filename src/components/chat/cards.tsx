"use client";

import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { CheckCircleIcon, UsersIcon, XIcon } from "@/icons";
import type { Confirmation } from "./use-chat";

export function ConfirmationCard({
  confirmation,
  onDecide,
}: {
  confirmation: Confirmation;
  onDecide: (approve: boolean) => void;
}) {
  const { state, summary, note } = confirmation;
  const open = state === "open" || state === "sending";
  return (
    <div
      role="group"
      aria-label="Change waiting for your approval"
      className="ms-9 rounded-2xl border border-brand-200 bg-brand-50/60 p-3.5 text-sm"
      data-testid="confirmation-card"
    >
      <p className="text-xs font-medium tracking-wide text-brand-700 uppercase">
        Please confirm
      </p>
      <p className="mt-1 font-medium text-gray-900">{summary}</p>
      {open ? (
        <div className="mt-3 flex gap-2">
          <Button
            size="sm"
            disabled={state === "sending"}
            onClick={() => onDecide(true)}
          >
            {state === "sending" ? <Spinner className="text-white" /> : <CheckCircleIcon />}
            Approve
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={state === "sending"}
            onClick={() => onDecide(false)}
            className="bg-white"
          >
            <XIcon />
            Decline
          </Button>
        </div>
      ) : (
        <p className="mt-2 text-gray-600" role="status">
          {state === "approved" && "You approved this change."}
          {state === "declined" && "You declined this change."}
          {state === "closed" && (note ?? "This has already been decided.")}
        </p>
      )}
      {open && note && (
        <p className="mt-2 text-xs text-red-600" role="alert">
          {note}
        </p>
      )}
    </div>
  );
}

export function HandOverCard({ team }: { team: string }) {
  return (
    <div
      className="ms-9 flex items-start gap-3 rounded-2xl border border-green-200 bg-green-50 p-3.5 text-sm"
      data-testid="handover-card"
    >
      <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-green-100 text-green-700">
        <UsersIcon className="size-4" />
      </span>
      <div>
        <p className="font-medium text-gray-900">
          Passed to our {team}
        </p>
        <p className="mt-0.5 text-gray-600">
          A member of the team has your conversation and will pick it up from
          here. You don&apos;t need to repeat anything.
        </p>
      </div>
    </div>
  );
}
