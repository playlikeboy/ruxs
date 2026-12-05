"use client";

import { useEffect, useState, useTransition } from "react";
import { toast } from "sonner";
import { Check, Copy, Eye, EyeOff, KeyRound, Pencil } from "lucide-react";
import { buttonClass } from "@/components/ui/button";
import { inputClass } from "@/components/ui/field";
import { adminGenerateCredentials, adminSetLoginId, type Credentials } from "@/features/admin/actions";
import { AdminDialog } from "./admin-dialog";

const ICON_BTN =
  "flex h-11 w-11 shrink-0 items-center justify-center rounded-control text-muted transition hover:bg-surface hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent";

/** A copy button that confirms with a tick; falls back to a hint when the clipboard is blocked. */
function CopyButton({ value, label }: { value: string; label: string }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(t);
  }, [copied]);
  return (
    <button
      type="button"
      aria-label={`Copy ${label}`}
      title={`Copy ${label}`}
      className={ICON_BTN}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value);
          setCopied(true);
          toast.success(`${label[0]!.toUpperCase()}${label.slice(1)} copied`);
        } catch {
          toast.error("Copy failed. Select the text instead.");
        }
      }}
    >
      {copied ? <Check className="h-4 w-4 text-good" aria-hidden="true" /> : <Copy className="h-4 w-4" aria-hidden="true" />}
    </button>
  );
}

/**
 * Freshly issued login details. The password lives only in this component's
 * state: it is hidden until revealed, never logged, and gone after a reload.
 */
export function CredentialsView({ credentials, storeName }: { credentials: Credentials; storeName?: string }) {
  const [shown, setShown] = useState(false);
  const text = `RUXs merchant login${storeName ? `\nStore: ${storeName}` : ""}\nLogin page: ${credentials.loginUrl}\nLogin ID: ${credentials.loginId}\nPassword: ${credentials.password}`;
  return (
    <div className="space-y-3 rounded-[12px] border border-good/20 bg-mint p-3 sm:p-4">
      <p className="text-sm font-semibold text-good">Copy these now. The password is not shown again after you leave this page.</p>
      <dl className="divide-y divide-good/15 text-sm">
        <div className="flex items-center gap-2 py-1">
          <dt className="w-20 shrink-0 text-xs text-muted">Login page</dt>
          <dd className="min-w-0 flex-1 break-all font-mono text-xs text-ink">{credentials.loginUrl}</dd>
          <CopyButton value={credentials.loginUrl} label="login page" />
        </div>
        <div className="flex items-center gap-2 py-1">
          <dt className="w-20 shrink-0 text-xs text-muted">Login ID</dt>
          <dd className="min-w-0 flex-1 break-all font-mono font-semibold text-ink">{credentials.loginId}</dd>
          <CopyButton value={credentials.loginId} label="login ID" />
        </div>
        <div className="flex items-center gap-2 py-1">
          <dt className="w-20 shrink-0 text-xs text-muted">Password</dt>
          <dd className="min-w-0 flex-1 break-all font-mono font-semibold text-ink" aria-live="polite">
            {shown ? <span className="select-all">{credentials.password}</span> : <span aria-label="Password hidden">{"•".repeat(12)}</span>}
          </dd>
          <button type="button" onClick={() => setShown((v) => !v)} aria-pressed={shown} aria-label={shown ? "Hide password" : "Show password"} title={shown ? "Hide password" : "Show password"} className={ICON_BTN}>
            {shown ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
          </button>
          <CopyButton value={credentials.password} label="password" />
        </div>
      </dl>
      <button
        type="button"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(text);
            toast.success("Login details copied. Send them to the owner privately.");
          } catch {
            toast.error("Copy failed. Reveal the password and select the text instead.");
          }
        }}
        className={buttonClass("dark", "md", "w-full")}
      >
        <Copy className="h-4 w-4" aria-hidden="true" /> Copy all login details
      </button>
    </div>
  );
}

function LoginIdEditor({ vendorId, loginId, onSaved }: { vendorId: string; loginId: string; onSaved: (id: string) => void }) {
  const [value, setValue] = useState(loginId);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  return (
    <form
      className="space-y-1.5"
      onSubmit={(e) => {
        e.preventDefault();
        setError(null);
        startTransition(async () => {
          const res = await adminSetLoginId({ vendorId, loginId: value });
          if (!res.ok) setError(res.error);
          else {
            toast.success("Login ID changed. Send the new ID to the owner; the password is the same.");
            onSaved(res.loginId);
          }
        });
      }}
    >
      <label className="block text-xs font-medium text-ink" htmlFor={`login-${vendorId}`}>
        New login ID
      </label>
      <div className="flex gap-2">
        <input
          id={`login-${vendorId}`}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          autoCapitalize="none"
          autoComplete="off"
          spellCheck={false}
          aria-invalid={error ? true : undefined}
          aria-describedby={`login-hint-${vendorId}`}
          className={inputClass + " min-w-0 flex-1 font-mono"}
        />
        <button type="submit" disabled={pending || value.trim() === loginId} className={buttonClass("dark", "md")}>
          {pending ? "Saving…" : "Save"}
        </button>
      </div>
      <p id={`login-hint-${vendorId}`} role={error ? "alert" : undefined} className={error ? "text-sm font-medium text-bad" : "text-xs text-muted"}>
        {error ?? "Lowercase letters, numbers, dots or hyphens. The password stays the same."}
      </p>
    </form>
  );
}

export function CredentialsPanel({ vendorId, loginId: initialLoginId, storeName }: { vendorId: string; loginId: string | null; storeName?: string }) {
  const [pending, startTransition] = useTransition();
  const [issued, setIssued] = useState<Credentials | null>(null);
  const [loginId, setLoginId] = useState(initialLoginId);
  const [editing, setEditing] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const generate = () => {
    setError(null);
    startTransition(async () => {
      const res = await adminGenerateCredentials({ vendorId });
      setConfirming(false);
      if (!res.ok) setError(res.error);
      else {
        setIssued(res.credentials);
        setLoginId(res.credentials.loginId);
      }
    });
  };

  return (
    <div className="space-y-3">
      {loginId ? (
        <>
          <div className="flex items-center gap-2 rounded-[12px] border border-line bg-bg px-3 py-1">
            <span className="w-20 shrink-0 text-xs text-muted">Login ID</span>
            <span className="min-w-0 flex-1 break-all font-mono text-sm font-semibold text-ink">{loginId}</span>
            <CopyButton value={loginId} label="login ID" />
            <button type="button" onClick={() => setEditing((v) => !v)} aria-expanded={editing} aria-label={editing ? "Cancel changing login ID" : "Change login ID"} title={editing ? "Cancel" : "Change login ID"} className={ICON_BTN}>
              <Pencil className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
          {editing && (
            <LoginIdEditor
              vendorId={vendorId}
              loginId={loginId}
              onSaved={(id) => {
                setLoginId(id);
                setEditing(false);
              }}
            />
          )}
          <p className="text-sm text-muted">RUXs never stores passwords, so a forgotten one cannot be looked up: it is replaced with a new one.</p>
        </>
      ) : (
        <p className="text-sm text-muted">No login yet. Generate one to let the owner sign in to the merchant panel.</p>
      )}

      {error && (
        <p role="alert" className="rounded-[12px] border border-bad/20 bg-bad/5 px-3 py-2 text-sm font-medium text-bad">
          {error}
        </p>
      )}

      {issued ? (
        <CredentialsView credentials={issued} storeName={storeName} />
      ) : (
        <button type="button" disabled={pending} onClick={() => (loginId ? setConfirming(true) : generate())} className={buttonClass(loginId ? "secondary" : "primary", "md")}>
          <KeyRound className="h-4 w-4" aria-hidden="true" />
          {pending ? "Generating…" : loginId ? "Reset password" : "Generate login ID & password"}
        </button>
      )}

      <AdminDialog
        open={confirming}
        onClose={() => setConfirming(false)}
        busy={pending}
        tone="accent"
        icon={<KeyRound className="h-5 w-5" />}
        title="Reset this store's password?"
        description="The owner's current password stops working straight away. You get a new one to send them."
      >
        <div className="flex flex-wrap items-center justify-end gap-2">
          <button type="button" disabled={pending} onClick={() => setConfirming(false)} className={buttonClass("secondary", "md")}>
            Cancel
          </button>
          <button type="button" disabled={pending} onClick={generate} className={buttonClass("primary", "md")}>
            {pending ? "Generating…" : "Reset password"}
          </button>
        </div>
      </AdminDialog>
    </div>
  );
}
