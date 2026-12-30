import { copyText } from "@/lib/clipboard";
import { useState } from "react";

const SHOWN_MS = 1200;

/** Copy text, with a flag that stays true briefly for "copied" feedback. */
export function useCopy(): [copied: boolean, copy: (text: string) => Promise<void>] {
  const [copied, setCopied] = useState(false);
  const copy = async (text: string) => {
    if (!(await copyText(text))) return;
    setCopied(true);
    setTimeout(() => setCopied(false), SHOWN_MS);
  };
  return [copied, copy];
}
