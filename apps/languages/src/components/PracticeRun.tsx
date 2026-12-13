import { useEffect, useMemo, useRef, useState } from "react";
import { Button, Card, CardContent, cn, FocusMode, Input, toast, useNarrow } from "@lifeline/ui";
import { recallableDef } from "@lifeline/core";
import { Check, Eye, X } from "lucide-react";
import { practiceQueue, type HeldPrompt, type NewCap } from "../domain/practice";
import { isTypeable, promptText } from "../domain/prompts";
import type { Grade, Recall } from "../domain/types";
import { practiceProgress } from "../domain/practiceProgress";
import { observeSitting, sittingStep, sittingView, startSitting, type SittingEvent } from "../domain/practiceSitting";
import { recordRecall, strikeRecall, useTopics, type MaterialDoc } from "../data/repo";
import { PracticeStrip } from "./PracticeStrip";
import { PracticeEnd } from "./PracticeEnd";

/**
 * A Practice (CONTEXT.md "Practice"): one Prompt at a time — recall it, reveal,
 * grade yourself pass or fail. The queue is re-read from the Recalls after
 * every grade, so a failed Prompt comes back within the sitting and stopping
 * halfway loses nothing. The last grade can be undone: the Recall is struck.
 *
 * It plays in **focus mode** (#752): the Module's chrome steps aside, a strip
 * shows how far it has got overall and per Topic, and on a narrow screen the
 * strip folds to one line on top while the typing field and Pass/Fail sit at the
 * foot, under the thumb. Its grades are kept in memory with their Topics (the
 * sitting, `domain/practiceSitting.ts`): what the strip counts and the end
 * summary reads, and nothing is stored beyond the Recalls.
 */
export function PracticeRun({ label, items, recalls, newCap, onDone }: {
  /** What this Practice covers, as its header says it: "Spanish · Kitchen", "Everything". */
  label: string;
  items: MaterialDoc[];
  /** Every Recall of each Topic it touches — the cap counts across the whole Topic. */
  recalls: Recall[];
  newCap: NewCap;
  onDone: () => void;
}) {
  const [now, setNow] = useState(() => new Date());
  const [revealed, setRevealed] = useState(false);
  // What was typed before revealing (ADR 0116): optional, kept with the Recall, never checked.
  const [typed, setTyped] = useState("");
  const [lastItem, setLastItem] = useState("");
  // This practice's own grades, the Prompts it met, and whether it has ended; Undo takes a grade back out.
  const [sitting, setSitting] = useState(startSitting);
  const step = (e: SittingEvent) => setSitting((s) => sittingStep(s, e));
  // Set before the Recall is written and cleared by the next reveal: a double tap grades once.
  const graded = useRef(false);
  useEffect(() => {
    if (revealed) graded.current = false;
  }, [revealed]);

  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(t);
  }, []);

  const live = useMemo(() => items.filter((i) => i.live), [items]);
  const q = useMemo(() => practiceQueue(live, recalls, { now, newCap }), [live, recalls, now, newCap]);
  // The sitting as the queue and the Recalls now stand: a Recall just written is not in `recalls` until the
  // live query catches up, and its Prompt is held back until then; the summary stays once the queue has run
  // out, even if a Prompt falls due while it is read.
  const observed = observeSitting(sitting, q.queue, recalls);
  if (observed !== sitting) setSitting(observed);
  const { results, met, pending } = observed;
  const candidates = q.queue.filter((p) => p.key !== pending?.key);
  const current: HeldPrompt | undefined = candidates.find((p) => p.itemId !== lastItem) ?? candidates[0];
  const item = current ? live.find((i) => i.id === current.itemId) : undefined;
  // Each Prompt is drawn by the App that owns its Document (ADR 0073).
  const Face = item ? recallableDef(item.type)?.face : undefined;
  const typeable = !!current && !!item && isTypeable(item.type, current.slot);
  const attempt = typed.trim();
  const answer = revealed && item && current && typeable && attempt ? promptText(item, current.slot).answer : null;

  const view = sittingView(observed, !!(current && item && Face));
  const playing = view === "playing";
  const progress = useMemo(() => practiceProgress(met, results), [met, results]);
  const topics = useTopics();
  const names = useMemo(() => new Map(topics.map((t) => [t.id, t.name])), [topics]);
  const topicName = (id: string) => names.get(id) ?? "A topic";
  const narrow = useNarrow();

  async function grade(g: Grade) {
    if (!playing || !current || !item || !revealed || graded.current) return;
    graded.current = true;
    const key = current.key;
    let r: Awaited<ReturnType<typeof recordRecall>>;
    try {
      r = await recordRecall(item, current.slot, g, typed);
    } catch (e) {
      graded.current = false;
      toast.error((e as Error).message);
      return;
    }
    step({ type: "graded", result: { key, itemId: item.id, topicId: current.topicId, grade: g, recallId: r.id } });
    setLastItem(item.id);
    setRevealed(false);
    setTyped("");
    setNow(new Date());
    if (r.tallyError) toast.error(r.tallyError);
    toast(g === "pass" ? "Passed" : "Failed", {
      duration: 4000,
      action: {
        label: "Undo",
        onClick: () => {
          void strikeRecall(r.id);
          // An ended practice takes the struck Prompt up again (#752).
          step({ type: "undone", recallId: r.id });
          setLastItem("");
        },
      },
    });
  }

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      // Only a Prompt in play takes keys: not the summary, nor the moment a Recall takes to be read back.
      if (!playing) return;
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === " " || e.key === "Enter") {
        e.preventDefault();
        if (!revealed) setRevealed(true);
      } else if (revealed && (e.key === "1" || e.key.toLowerCase() === "f")) void grade("fail");
      else if (revealed && (e.key === "2" || e.key.toLowerCase() === "j")) void grade("pass");
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  // The typed field or the Show answer button unmounts on reveal; focus follows to the grade buttons rather than falling to the body.
  const firstGrade = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (revealed) firstGrade.current?.focus();
  }, [revealed]);
  // Back from the summary (Practise more, or Undo of the last grade), focus goes to the Prompt's first control.
  const controls = useRef<HTMLDivElement>(null);
  const wasEnded = useRef(false);
  useEffect(() => {
    if (playing && wasEnded.current) controls.current?.querySelector<HTMLElement>("input, button")?.focus();
    if (view !== "waiting") wasEnded.current = view === "ended";
  }, [view, playing]);

  const byId = useMemo(() => new Map(items.map((i) => [i.id, i])), [items]);
  function practiseMore() {
    step({ type: "more" });
    setLastItem("");
    setRevealed(false);
    setTyped("");
  }

  return (
    <FocusMode>
      {/* The strip stays put; only the card's column scrolls. */}
      <div className={cn("flex h-full min-h-0", narrow ? "flex-col" : "flex-row")}>
        <PracticeStrip progress={progress} topicName={topicName} narrow={narrow} onStop={onDone} />
        <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto p-4 cq-md:p-6">
          <div className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-4">
            <p className="text-muted-foreground truncate text-sm">
              {label} · {q.due} due · {q.newToday} new
            </p>
            {playing && current && item && Face ? (
              <>
                <Card className="min-h-48 py-0 cq-md:min-h-72">
                  <CardContent className="grid min-h-48 place-items-center px-6 py-10 cq-md:min-h-72">
                    <Face key={current.key} doc={item.doc} slot={current.slot} revealed={revealed} />
                  </CardContent>
                </Card>
                {answer !== null && (
                  <div className="grid grid-cols-2 gap-3 text-center" data-testid="attempt-vs-answer">
                    <div className="grid min-w-0 content-start gap-1 rounded-lg border p-3">
                      <span className="text-muted-foreground text-xs">You typed</span>
                      <span className="px-1 text-lg break-words whitespace-pre-wrap">{attempt}</span>
                    </div>
                    <div className="grid min-w-0 content-start gap-1 rounded-lg border p-3">
                      <span className="text-muted-foreground text-xs">Answer</span>
                      <span className="text-primary px-1 text-lg break-words whitespace-pre-wrap">{answer}</span>
                    </div>
                  </div>
                )}
                {/* Narrow, the answer field and the buttons sit at the foot, above the Phone bar and the keyboard: under the thumb. */}
                <div ref={controls} data-testid="practice-controls" className={cn("grid gap-3", narrow && "mt-auto")}>
                  {typeable && !revealed && (
                    <Input
                      // Focused on every Prompt, so typing then Enter needs no click; keyed so a new Prompt refocuses it.
                      key={current.key}
                      autoFocus
                      value={typed}
                      onChange={(e) => setTyped(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          setRevealed(true);
                        }
                      }}
                      placeholder="Type your answer (optional)"
                      aria-label="Your answer"
                      autoCapitalize="off"
                      autoCorrect="off"
                      spellCheck={false}
                      enterKeyHint="go"
                    />
                  )}
                  {revealed ? (
                    <div className="grid grid-cols-2 gap-3">
                      {/* ui-allow: control-size — the grade buttons are the big thumb targets, as before */}
                      <Button ref={firstGrade} size="lg" variant="outline" className="h-14 text-base" onClick={() => void grade("fail")}>
                        <X /> Fail
                      </Button>
                      {/* ui-allow: control-size — the grade buttons are the big thumb targets, as before */}
                      <Button size="lg" className="h-14 text-base" onClick={() => void grade("pass")}>
                        <Check /> Pass
                      </Button>
                    </div>
                  ) : (
                    // ui-allow: control-size — as big a thumb target as the grade buttons it turns into
                    <Button size="lg" variant="secondary" className="h-14 text-base" onClick={() => setRevealed(true)}>
                      <Eye /> Show answer
                    </Button>
                  )}
                  <p className="text-muted-foreground hidden text-center text-xs cq-md:block">Space to reveal · 1 or F to fail · 2 or J to pass</p>
                </div>
              </>
            ) : view === "waiting" ? null : (
              <PracticeEnd
                results={results}
                items={live}
                recalls={recalls}
                topicName={topicName}
                leechText={(id, slot) => {
                  const m = byId.get(id);
                  return m ? promptText(m, slot).question : "A prompt";
                }}
                now={now}
                newWaiting={q.newWaiting}
                canPractiseMore={q.due + q.newToday > 0}
                onMore={practiseMore}
                onDone={onDone}
              />
            )}
          </div>
        </div>
      </div>
    </FocusMode>
  );
}
