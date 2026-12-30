"use client";

import type { ReactNode } from "react";
import { useRouter } from "next/navigation";

import { Modal } from "./modal";

/** A window with its own address: closing it goes back to the list. */
export function RouteModal({ title, closeHref, children }: { title: ReactNode; closeHref: string; children: ReactNode }) {
  const router = useRouter();
  return (
    <Modal title={title} onClose={() => router.push(closeHref, { scroll: false })}>
      {children}
    </Modal>
  );
}
