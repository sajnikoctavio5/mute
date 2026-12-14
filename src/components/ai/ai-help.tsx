"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type FormEvent,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { ArrowUp, Loader2, RotateCcw, Sparkles, Square } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Drawer, DrawerContent, DrawerDescription, DrawerHeader, DrawerTitle } from "@/components/ui/drawer";
import { Textarea } from "@/components/ui/textarea";
import { AYUDA_LIMITES, type AyudaMensaje } from "@/lib/ayuda-ia";
import { cn } from "@/lib/utils";

const LG = "(min-width: 1024px)";
const KEY = "mute:ayuda-ia";

const SUGERENCIAS = [
  "¿Cómo subo un beat?",
  "¿Cómo bajo el tono de un tema para practicar?",
  "Dame ideas para la letra de un trap triste",
  "¿Qué BPM se usa en el RKT?",
];

type Ctx = { open: () => void };
const AyudaCtx = createContext<Ctx>({ open: () => {} });

/** Abre la ayuda con IA desde cualquier lado (barra lateral, menú de 3 puntitos). */
export function useAiHelp() {
  return useContext(AyudaCtx);
}

function subscribeLg(cb: () => void) {
  const mq = window.matchMedia(LG);
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
}

function readSaved(): AyudaMensaje[] {
  try {
    const raw = typeof window === "undefined" ? null : sessionStorage.getItem(KEY);
    const parsed = raw ? (JSON.parse(raw) as AyudaMensaje[]) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function AiHelpProvider({ children }: { children: ReactNode }) {
  const [isOpen, setOpen] = useState(false);
  const value = useMemo(() => ({ open: () => setOpen(true) }), []);
  return (
    <AyudaCtx.Provider value={value}>
      {children}
      <AiHelpPanel open={isOpen} onOpenChange={setOpen} />
    </AyudaCtx.Provider>
  );
}

/** Panel de charla: al costado en la compu, desde abajo en el celu. */
function AiHelpPanel({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const isDesktop = useSyncExternalStore(subscribeLg, () => window.matchMedia(LG).matches, () => false);
  const [messages, setMessages] = useState<AyudaMensaje[]>(readSaved);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const abort = useRef<AbortController | null>(null);
  const list = useRef<HTMLDivElement>(null);

  // La charla dura mientras la pestaña esté abierta.
  useEffect(() => {
    try {
      sessionStorage.setItem(KEY, JSON.stringify(messages));
    } catch {
      /* sin sessionStorage: no se guarda */
    }
    list.current?.scrollTo({ top: list.current.scrollHeight });
  }, [messages]);

  const send = useCallback(
    async (question: string) => {
      const q = question.trim().slice(0, AYUDA_LIMITES.maxLargo);
      if (!q || busy) return;
      const history: AyudaMensaje[] = [...messages, { role: "user", content: q }];
      setMessages([...history, { role: "assistant", content: "" }]);
      setText("");
      setError(null);
      setBusy(true);
      const ctrl = new AbortController();
      abort.current = ctrl;
      try {
        const res = await fetch("/api/ayuda", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ messages: history.slice(-AYUDA_LIMITES.maxMensajes) }),
          signal: ctrl.signal,
        });
        if (!res.ok || !res.body) {
          const msg = (await res.text().catch(() => "")) || "No pude responder ahora. Probá de nuevo en un rato.";
          throw new Error(res.status === 429 ? "Hiciste muchas preguntas seguidas. Esperá un ratito." : msg);
        }
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let answer = "";
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          answer += decoder.decode(value, { stream: true });
          setMessages([...history, { role: "assistant", content: answer }]);
        }
        if (!answer.trim()) throw new Error("No pude responder esa pregunta. Probá contarla de otra forma.");
      } catch (e) {
        if (ctrl.signal.aborted) {
          // Cortada a mano: queda lo que llegó a escribir (o nada).
          setMessages((m) => (m[m.length - 1]?.content ? m : m.slice(0, -1)));
        } else {
          setMessages(history.slice(0, -1));
          setText(q);
          setError(e instanceof Error ? e.message : "No pude responder ahora.");
        }
      } finally {
        setBusy(false);
        abort.current = null;
      }
    },
    [busy, messages],
  );

  function submit(e: FormEvent) {
    e.preventDefault();
    void send(text);
  }

  function onKey(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      void send(text);
    }
  }

  return (
    <Drawer open={open} onOpenChange={onOpenChange} direction={isDesktop ? "right" : "bottom"}>
      <DrawerContent
        className={cn(
          "flex flex-col",
          isDesktop ? "w-full sm:max-w-md" : "h-[85dvh] max-h-[85dvh]",
        )}
      >
        <DrawerHeader className="flex flex-row items-center gap-3 border-b border-border text-left">
          <Sparkles className="size-5 shrink-0 text-primary" strokeWidth={1.5} />
          <div className="flex min-w-0 flex-1 flex-col text-left">
            <DrawerTitle>Ayuda con IA</DrawerTitle>
            <DrawerDescription className="text-xs">Preguntale cómo usar MUTE o lo que quieras.</DrawerDescription>
          </div>
          {messages.length > 0 && !busy && (
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="Empezar de nuevo"
              onClick={() => {
                setMessages([]);
                setError(null);
              }}
            >
              <RotateCcw strokeWidth={1.5} />
            </Button>
          )}
        </DrawerHeader>

        <div ref={list} className="flex flex-1 flex-col gap-3 overflow-y-auto px-4 py-4" aria-live="polite">
          {messages.length === 0 ? (
            <div className="flex flex-col gap-2">
              <p className="pb-1 text-sm text-muted-foreground">Algunas ideas para arrancar:</p>
              {SUGERENCIAS.map((s) => (
                <button
                  key={s}
                  type="button"
                  className="rounded-md border border-border bg-card px-3 py-2.5 text-left text-sm transition-colors hover:border-wave"
                  onClick={() => void send(s)}
                >
                  {s}
                </button>
              ))}
            </div>
          ) : (
            messages.map((m, i) => (
              <div
                key={i}
                className={cn(
                  "max-w-[88%] rounded-lg px-3.5 py-2.5 text-sm leading-relaxed whitespace-pre-wrap",
                  m.role === "user" ? "self-end bg-primary text-white" : "self-start bg-card",
                )}
              >
                {m.content ||
                  (busy && i === messages.length - 1 ? (
                    <Loader2 className="size-4 animate-spin text-muted-foreground" aria-label="Pensando" />
                  ) : null)}
              </div>
            ))
          )}
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
        </div>

        <form
          onSubmit={submit}
          className="flex items-end gap-2 border-t border-border p-3"
          style={{ paddingBottom: "max(0.75rem, env(safe-area-inset-bottom))" }}
        >
          <Textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={onKey}
            placeholder="Escribí tu pregunta…"
            aria-label="Tu pregunta"
            rows={1}
            maxLength={AYUDA_LIMITES.maxLargo}
            className="max-h-32 min-h-11 resize-none text-base md:text-sm"
          />
          {busy ? (
            <Button type="button" size="icon" variant="outline" aria-label="Cortar la respuesta" onClick={() => abort.current?.abort()}>
              <Square strokeWidth={1.5} />
            </Button>
          ) : (
            <Button type="submit" size="icon" aria-label="Enviar" disabled={!text.trim()}>
              <ArrowUp strokeWidth={2} />
            </Button>
          )}
        </form>
      </DrawerContent>
    </Drawer>
  );
}
