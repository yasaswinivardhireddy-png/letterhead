"use client";
import { useEffect } from "react";
import { onCLS, onINP, onLCP } from "web-vitals";
import { flush, report, whenLeaving } from "./events";

/** Measures loading, responsiveness and visual stability as real users experience them. */
export function Vitals({ page }: { page: string }) {
  useEffect(() => {
    const send = ({ name, value }: { name: string; value: number }) => report({ kind: "vital", name, value, page });
    onLCP(send); onINP(send); onCLS(send);
    return whenLeaving(flush);
  }, [page]);
  return null;
}
