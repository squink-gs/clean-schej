"use client";

import { LocalIdentity } from "@/types/domain";

const KEY = "clean-schej-identity";

export function getLocalIdentity(): LocalIdentity | null {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as LocalIdentity) : null;
  } catch {
    return null;
  }
}

export function setLocalIdentity(identity: LocalIdentity): void {
  localStorage.setItem(KEY, JSON.stringify(identity));
}

export function clearLocalIdentity(): void {
  localStorage.removeItem(KEY);
}
