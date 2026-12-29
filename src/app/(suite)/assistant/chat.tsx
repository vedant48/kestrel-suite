"use client";

import { useRef, useState } from "react";
import { ArrowUp, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, Input } from "@/components/ui/primitives";
import { cn } from "@/lib/cn";

interface Message {
  role: "user" | "assistant";
  content: string;
}

const suggestions = [
  "Which products will run out first?",
  "Show pending orders above 50,000",
  "How many orders are in each status?",
  "What sold the most this month?",
];

export function AssistantChat({ name }: { name: string }) {
  const [messages, setMessages] = useState<Message[]>([
    {
      role: "assistant",
      content: `Hi ${name.split(" ")[0]}. Ask me about stock, orders or customers. I read the same database the apps write to, and I can only see your company.`,
    },
  ]);
  const [input, setInput] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const scroller = useRef<HTMLDivElement>(null);

  async function send(question: string) {
    const trimmed = question.trim();
    if (!trimmed || streaming) return;

    const next: Message[] = [...messages, { role: "user", content: trimmed }];
    setMessages([...next, { role: "assistant", content: "" }]);
    setInput("");
    setStreaming(true);
    setError(null);

    try {
      const response = await fetch("/api/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: next }),
      });

      if (!response.ok) {
        const payload = await response.json().catch(() => ({}));
        throw new Error(payload.error ?? "The assistant is not available right now.");
      }

      const reader = response.body!.getReader();
      const decoder = new TextDecoder();
      let answer = "";
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        answer += decoder.decode(value, { stream: true });
        setMessages([...next, { role: "assistant", content: answer }]);
        scroller.current?.scrollTo({ top: scroller.current.scrollHeight });
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Something went wrong.");
      setMessages(next);
    } finally {
      setStreaming(false);
      requestAnimationFrame(() => scroller.current?.scrollTo({ top: scroller.current.scrollHeight, behavior: "smooth" }));
    }
  }

  return (
    <Card className="flex h-[calc(100dvh-220px)] min-h-[420px] flex-col overflow-hidden">
      <div ref={scroller} className="flex-1 space-y-4 overflow-y-auto px-4 py-5 sm:px-6">
        {messages.map((message, index) => (
          <div key={index} className={cn("flex gap-3", message.role === "user" ? "justify-end" : "justify-start")}>
            {message.role === "assistant" ? (
              <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-lg border border-line bg-panel-2 text-amber">
                <Sparkles className="h-3.5 w-3.5" />
              </span>
            ) : null}
            <div
              className={cn(
                "max-w-[85%] whitespace-pre-wrap rounded-2xl px-4 py-2.5 text-[13px] leading-relaxed",
                message.role === "user"
                  ? "bg-amber text-[#171006]"
                  : "border border-line-soft bg-panel-2/60 text-chalk",
              )}
            >
              {message.content || (streaming && message.role === "assistant" ? <span className="text-dim">thinking...</span> : null)}
            </div>
          </div>
        ))}
        {error ? <p className="text-center text-xs text-rose">{error}</p> : null}
      </div>

      <div className="border-t border-line-soft px-4 py-3 sm:px-6">
        {messages.length <= 1 ? (
          <div className="mb-2 flex flex-wrap gap-1.5">
            {suggestions.map((suggestion) => (
              <button
                key={suggestion}
                onClick={() => send(suggestion)}
                className="rounded-full border border-line px-3 py-1 text-[11px] text-mist transition-colors hover:border-[#3a4350] hover:text-chalk"
              >
                {suggestion}
              </button>
            ))}
          </div>
        ) : null}
        <form
          className="flex gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            send(input);
          }}
        >
          <Input
            value={input}
            onChange={(event) => setInput(event.target.value)}
            placeholder="Ask about stock, orders or customers"
            disabled={streaming}
          />
          <Button type="submit" variant="primary" disabled={streaming || !input.trim()} aria-label="Send">
            <ArrowUp className="h-4 w-4" />
          </Button>
        </form>
      </div>
    </Card>
  );
}
