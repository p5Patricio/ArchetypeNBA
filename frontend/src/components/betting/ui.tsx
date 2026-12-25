"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { Icon } from "@/components/icons/registry";
import { clock } from "@/lib/betting/format";
import type { useResource } from "@/lib/betting/useResource";
import { useCopy } from "./useCopy";

const TONE = { plane: "bg-plane", plane2: "bg-plane-2", deep: "bg-plane" } as const;

/** A solid block of the page. Planes touch each other; tone is what separates them. */
export function Plane({
  tone = "plane",
  title,
  level = 2,
  note,
  action,
  className = "",
  children,
}: {
  tone?: keyof typeof TONE;
  title?: ReactNode;
  level?: 1 | 2;
  note?: ReactNode;
  action?: ReactNode;
  className?: string;
  children?: ReactNode;
}) {
  const Heading = level === 1 ? "h1" : "h2";
  return (
    <section data-tone={tone} className={`min-w-0 px-5 py-6 text-ink lg:p-8 ${TONE[tone]} ${className}`}>
      {title ? (
        <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
          <Heading className={level === 1 ? "bt-title" : "bt-head"}>{title}</Heading>
          {action}
        </div>
      ) : null}
      {note ? <p className="mt-1.5 max-w-[68ch] text-mut">{note}</p> : null}
      {children}
    </section>
  );
}

export function TextLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="bt-link inline-flex min-h-11 items-center font-semibold lg:min-h-0">
      {children}
    </Link>
  );
}

/** Solid placeholder rows with the height of the content they stand for. */
export function Loading({ rows = 3, height = "2.75rem", slow = false }: { rows?: number; height?: string; slow?: boolean }) {
  const { c } = useCopy();
  return (
    <div role="status" className="mt-5">
      <span className={slow ? "bt-small text-mut" : "sr-only"}>{slow ? c.common.slow : c.common.loading}</span>
      <div aria-hidden="true" className={`grid gap-2 ${slow ? "mt-3" : ""}`}>
        {Array.from({ length: rows }, (_, i) => (
          <div key={i} className="bg-rule opacity-60" style={{ height }} />
        ))}
      </div>
    </div>
  );
}

export function Failure({ message, onRetry }: { message?: string; onRetry: () => void }) {
  const { c } = useCopy();
  return (
    <div role="alert" className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-3 bg-plane-2 p-4">
      <p className="flex min-w-0 items-start gap-2 font-semibold">
        <Icon name="statusError" size={20} className="mt-0.5 shrink-0" />
        <span className="min-w-0">
          {c.common.failed}
          {message ? <span className="bt-small block break-words font-normal text-mut">{message}</span> : null}
        </span>
      </p>
      <button type="button" className="bt-button" data-strong="" onClick={onRetry}>
        {c.common.retry}
      </button>
    </div>
  );
}

type State<T> = ReturnType<typeof useResource<T>>;

/** Loading, failure and "old but usable" for one resource; the page writes only the good case. */
export function Async<T>({ of, fallback, children }: { of: State<T>; fallback?: ReactNode; children: (data: T) => ReactNode }) {
  const { c } = useCopy();
  if (of.data === undefined) {
    return of.error && !of.loading ? <Failure message={of.error} onRetry={of.retry} /> : (fallback ?? <Loading />);
  }
  return (
    <>
      {of.error && of.fetchedAt ? (
        <p role="status" className="bt-small mt-3 flex flex-wrap items-center gap-x-3 text-mut">
          {c.common.staleData(clock(new Date(of.fetchedAt).toISOString()))}
          <button type="button" className="bt-link min-h-11 cursor-pointer font-semibold text-ink lg:min-h-0" onClick={of.retry}>
            {c.common.retry}
          </button>
        </p>
      ) : null}
      {children(of.data)}
    </>
  );
}

/** Coloured only by outcome; the sign already says it without colour. */
export function toneOf(value: number | null | undefined): string {
  return !value ? "" : value > 0 ? "text-win" : "text-loss";
}
