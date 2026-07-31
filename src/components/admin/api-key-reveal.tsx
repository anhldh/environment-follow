"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";

import { Button } from "@/components/ui/button";

/**
 * Hien API key vua sinh. DB chi luu SHA-256 nen day la lan duy nhat doc duoc
 * ban tho -- mat thi phai xoay key moi.
 */
export function ApiKeyReveal({ apiKey }: { apiKey: string }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(apiKey);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard can HTTPS hoac localhost; that bai thi nguoi dung boi den chep tay.
      setCopied(false);
    }
  }

  return (
    <div className="space-y-2 rounded-lg border border-warning/40 bg-warning/5 p-3">
      <p className="text-xs font-medium text-warning">
        Chép ngay — key này không hiển thị lại lần nào nữa
      </p>
      <div className="flex items-center gap-2">
        <code className="min-w-0 flex-1 truncate rounded bg-muted px-2 py-1.5 font-mono text-xs">
          {apiKey}
        </code>
        <Button size="sm" variant="outline" onClick={copy}>
          {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
          {copied ? "Đã chép" : "Chép"}
        </Button>
      </div>
    </div>
  );
}
