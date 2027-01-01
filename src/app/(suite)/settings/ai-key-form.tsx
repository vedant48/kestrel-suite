"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input, Label, Select } from "@/components/ui/primitives";
import type { PublicAiSettings } from "@/lib/server/ai-settings";

type Status = { tone: "ok" | "error"; text: string } | null;

export function AiKeyForm({ initial, company }: { initial: PublicAiSettings; company: string }) {
  const [settings, setSettings] = useState(initial);
  const [apiKey, setApiKey] = useState("");
  const [model, setModel] = useState(initial.model);
  const [customModel, setCustomModel] = useState(!initial.options.includes(initial.model));
  const [busy, setBusy] = useState<string | null>(null);
  const [status, setStatus] = useState<Status>(null);

  async function send(method: "PUT" | "POST" | "DELETE", body?: unknown, label = "save") {
    setBusy(label);
    setStatus(null);
    try {
      const response = await fetch("/api/settings/assistant", {
        method,
        headers: body ? { "Content-Type": "application/json" } : undefined,
        body: body ? JSON.stringify(body) : undefined,
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error ?? "That did not work.");
      if (method === "POST") {
        setStatus({ tone: "ok", text: payload.message ?? "The saved key works." });
      } else {
        setSettings(payload as PublicAiSettings);
        setApiKey("");
        setModel((payload as PublicAiSettings).model);
        const saved = payload as PublicAiSettings;
        setStatus({
          tone: "ok",
          text:
            method === "DELETE"
              ? "Company key removed. The assistant is back on the app key."
              : apiKey.trim()
                ? "Saved. The assistant now uses this key for this company."
                : saved.configured
                  ? "Model saved. The assistant keeps using the key already on file."
                  : "Saved. The assistant is on the app's shared key.",
        });
      }
    } catch (error) {
      setStatus({ tone: "error", text: error instanceof Error ? error.message : "That did not work." });
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-5 p-4">
      <div>
        <p className="text-[13px] text-chalk">
          {settings.configured ? (
            <>
              Using {company}&apos;s own key ending <span className="tabular">{settings.keyLast4}</span>
              {settings.keySavedAt ? `, saved ${new Date(settings.keySavedAt).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })}` : ""}.
            </>
          ) : (
            <>No company key yet. The assistant is using the app&apos;s shared key.</>
          )}
        </p>
        <p className="mt-1 text-[11px] text-dim">
          Keys are encrypted before they are stored and cannot be read back from here, only replaced.
        </p>
      </div>

      <div>
        <Label htmlFor="model">Model</Label>
        <Select
          id="model"
          value={customModel ? "__custom" : model}
          onChange={(event) => {
            if (event.target.value === "__custom") {
              setCustomModel(true);
              return;
            }
            setCustomModel(false);
            setModel(event.target.value);
          }}
        >
          {settings.options.map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
          <option value="__custom">Another model id…</option>
        </Select>
        {customModel ? (
          <Input
            className="mt-2"
            value={model}
            onChange={(event) => setModel(event.target.value)}
            placeholder="vendor/model-name"
            aria-label="Custom model id"
          />
        ) : null}
        <p className="mt-1 text-[11px] text-dim">
          Defaults to the app&apos;s chain. If the model is not available to your key, saving will say so.
        </p>
      </div>

      <div>
        <Label htmlFor="apiKey">OpenRouter API key</Label>
        <Input
          id="apiKey"
          type="password"
          value={apiKey}
          onChange={(event) => setApiKey(event.target.value)}
          placeholder={settings.configured ? "Paste a new key to replace the saved one" : "sk-or-v1-…"}
          autoComplete="off"
        />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          variant="primary"
          size="sm"
          disabled={busy !== null}
          onClick={() => send("PUT", { apiKey: apiKey.length ? apiKey : undefined, model }, "save")}
        >
          {busy === "save" ? "Checking with OpenRouter…" : "Save and test"}
        </Button>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          disabled={busy !== null || !settings.configured}
          onClick={() => send("POST", undefined, "test")}
        >
          {busy === "test" ? "Testing…" : "Test saved key"}
        </Button>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          disabled={busy !== null || !settings.configured}
          onClick={() => send("DELETE", undefined, "remove")}
        >
          Remove key
        </Button>
      </div>

      {status ? (
        <p className={status.tone === "ok" ? "text-[12px] text-mint" : "text-[12px] text-rose"} role="status">
          {status.text}
        </p>
      ) : null}
    </div>
  );
}
