/**
 * Ask KAAL: conversational coaching.
 * Uses the local model when one is running, otherwise KAAL's built-in
 * rule-based coach, so there is always an answer.
 */

import { useEffect, useRef, useState, type FormEvent } from "react";
import { ArrowUp, Cpu, RotateCcw, Sparkles } from "lucide-react";
import { kaalBrain, type AgentContext, type BrainMessage } from "../services/kaal-brain";
import { agentMemory } from "../services/agent-memory";
import { useLocalAI } from "../hooks/useLocalAI";
import { AISettingsModal } from "./AISettingsModal";

interface ChatMessage {
  id: string;
  role: "user" | "kaal";
  text: string;
  poweredByAI?: boolean;
  suggestions?: string[];
}

const STARTERS = ["What should I do next?", "I'm stuck and can't start", "Plan the rest of my day", "I feel overwhelmed"];

function loadHistory(): ChatMessage[] {
  return agentMemory.getConversationHistory(40).map((m) => ({ id: m.id, role: m.role, text: m.text }));
}

export function AskKaalChat({ context }: { context: AgentContext }) {
  const { status } = useLocalAI();
  const [messages, setMessages] = useState<ChatMessage[]>(loadHistory);
  const [input, setInput] = useState("");
  const [thinking, setThinking] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const aiReady = status.state === "ready";

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, thinking]);

  const send = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || thinking) return;
    const userMsg: ChatMessage = { id: `u-${Date.now()}`, role: "user", text: trimmed };
    setMessages((m) => [...m, userMsg]);
    setInput("");
    agentMemory.addMessage({ id: userMsg.id, role: "user", text: trimmed, timestamp: Date.now() });

    setThinking(true);
    const streamId = `k-${Date.now()}`;
    let streaming = false;
    let reply: BrainMessage;
    try {
      reply = await kaalBrain.respondAsync(trimmed, { ...context, hour: new Date().getHours() }, (textSoFar) => {
        // Show the model's words as they arrive
        if (!streaming) {
          streaming = true;
          setThinking(false);
          setMessages((m) => [...m, { id: streamId, role: "kaal", text: textSoFar }]);
        } else {
          setMessages((m) => m.map((x) => (x.id === streamId ? { ...x, text: textSoFar } : x)));
        }
      });
    } finally {
      setThinking(false);
    }
    const kaalMsg: ChatMessage = {
      id: streaming ? streamId : reply.id,
      role: "kaal",
      text: reply.text,
      poweredByAI: reply.poweredByAI,
      suggestions: reply.suggestions?.slice(0, 3),
    };
    setMessages((m) => (streaming ? m.map((x) => (x.id === streamId ? kaalMsg : x)) : [...m, kaalMsg]));
    agentMemory.addMessage({ id: kaalMsg.id, role: "kaal", text: kaalMsg.text, timestamp: Date.now() });
    inputRef.current?.focus();
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    void send(input);
  };

  const clear = () => {
    agentMemory.clearConversation();
    setMessages([]);
  };

  const last = messages[messages.length - 1];

  return (
    <div className="flex flex-col h-full min-h-[480px]">
      {/* Engine status */}
      <div className="flex items-center justify-between mb-4">
        <button
          onClick={() => setShowSettings(true)}
          className="flex items-center gap-2 px-3 py-1.5 rounded-full border text-xs font-medium transition-colors hover:bg-white"
          style={{ borderColor: "#E5E7EB", color: "#374151" }}
          title="Local AI settings"
        >
          <span className="w-2 h-2 rounded-full" style={{ background: aiReady ? "#10B981" : "#F59E0B" }} />
          {aiReady ? <>Local AI · {status.model}</> : <>Built-in coach · set up local AI for richer answers</>}
        </button>
        {messages.length > 0 && (
          <button onClick={clear} className="flex items-center gap-1.5 text-xs text-[#6B7280] hover:text-[#111827]">
            <RotateCcw className="w-3.5 h-3.5" /> New conversation
          </button>
        )}
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto space-y-4 pr-1" aria-live="polite">
        {messages.length === 0 && (
          <div className="py-10 text-center">
            <div className="w-12 h-12 mx-auto rounded-2xl bg-[#111827] text-white flex items-center justify-center mb-4">
              <Sparkles className="w-5 h-5" />
            </div>
            <p className="text-xl text-[#111827]" style={{ fontFamily: "Playfair Display, serif", fontStyle: "italic" }}>
              What's on your mind?
            </p>
            <p className="text-sm text-[#6B7280] mt-2 max-w-sm mx-auto">
              KAAL knows your tasks, energy and focus today. Ask for a next step, a plan, or just a way to get unstuck.
            </p>
            <div className="flex flex-wrap justify-center gap-2 mt-6">
              {STARTERS.map((s) => (
                <button
                  key={s}
                  onClick={() => send(s)}
                  className="px-3.5 py-2 rounded-full border text-sm bg-white hover:border-[#111827] transition-colors"
                  style={{ borderColor: "#E5E7EB", color: "#374151" }}
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map((m) =>
          m.role === "user" ? (
            <div key={m.id} className="flex justify-end">
              <div className="max-w-[80%] px-4 py-2.5 rounded-2xl rounded-br-md bg-[#111827] text-white text-sm leading-relaxed whitespace-pre-wrap">
                {m.text}
              </div>
            </div>
          ) : (
            <div key={m.id} className="flex justify-start gap-2.5">
              <div className="w-7 h-7 rounded-lg bg-[#111827] text-white flex items-center justify-center flex-shrink-0 text-xs font-semibold">
                K
              </div>
              <div className="max-w-[85%]">
                <div className="px-4 py-3 rounded-2xl rounded-tl-md bg-white border border-[#E5E7EB] text-sm text-[#1F2937] leading-relaxed whitespace-pre-wrap">
                  {m.text}
                </div>
                {m.poweredByAI !== undefined && (
                  <p className="mt-1 ml-1 text-[11px] text-[#9CA3AF] flex items-center gap-1">
                    {m.poweredByAI ? <Sparkles className="w-3 h-3" /> : <Cpu className="w-3 h-3" />}
                    {m.poweredByAI ? "Local model" : "Built-in coach"}
                  </p>
                )}
              </div>
            </div>
          ),
        )}

        {thinking && (
          <div className="flex justify-start gap-2.5" role="status" aria-label="KAAL is thinking">
            <div className="w-7 h-7 rounded-lg bg-[#111827] text-white flex items-center justify-center flex-shrink-0 text-xs font-semibold">
              K
            </div>
            <div className="px-4 py-3.5 rounded-2xl rounded-tl-md bg-white border border-[#E5E7EB] flex gap-1">
              {[0, 1, 2].map((i) => (
                <span
                  key={i}
                  className="w-1.5 h-1.5 rounded-full bg-[#9CA3AF] animate-bounce"
                  style={{ animationDelay: `${i * 150}ms` }}
                />
              ))}
            </div>
          </div>
        )}

        {!thinking && last?.role === "kaal" && last.suggestions && last.suggestions.length > 0 && (
          <div className="flex flex-wrap gap-2 pl-9">
            {last.suggestions.map((s) => (
              <button
                key={s}
                onClick={() => send(s)}
                className="px-3 py-1.5 rounded-full border text-xs bg-white hover:border-[#111827] transition-colors"
                style={{ borderColor: "#E5E7EB", color: "#374151" }}
              >
                {s}
              </button>
            ))}
          </div>
        )}
        <div ref={endRef} />
      </div>

      {/* Composer */}
      <form onSubmit={onSubmit} className="mt-4 flex items-end gap-2 p-2 rounded-2xl bg-white border border-[#E5E7EB] focus-within:border-[#111827] transition-colors">
        <label htmlFor="ask-kaal-input" className="sr-only">
          Message KAAL
        </label>
        <textarea
          id="ask-kaal-input"
          ref={inputRef}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              void send(input);
            }
          }}
          rows={1}
          placeholder="Ask KAAL anything…"
          className="flex-1 resize-none px-3 py-2 text-sm bg-transparent focus:outline-none max-h-32"
        />
        <button
          type="submit"
          disabled={!input.trim() || thinking}
          aria-label="Send"
          className="w-9 h-9 rounded-xl bg-[#111827] text-white flex items-center justify-center disabled:opacity-30 hover:bg-black transition-colors"
        >
          <ArrowUp className="w-4 h-4" />
        </button>
      </form>

      <AISettingsModal isOpen={showSettings} onClose={() => setShowSettings(false)} />
    </div>
  );
}
