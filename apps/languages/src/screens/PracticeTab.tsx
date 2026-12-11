import { useMemo, useState } from "react";
import { useSearchParams } from "react-router";
import { Button, Card, CardContent, PhoneDock, cn } from "@lifeline/ui";
import { formatHuman, todayStr, useLiveQuery } from "@lifeline/core";
import { BookOpen, Check, Layers, MessageCircleQuestion, Play, Shapes, TextCursorInput, WholeWord } from "lucide-react";
import { dueAheadOfHeld, heldPrompts, inDecks, introducedByTopic, queueOfHeld, recallsOfLive, retention, type PracticeQueue } from "../domain/practice";
import type { Deck, Topic, Recall } from "../domain/types";
import { useRecalls, useSourceChains, type MaterialDoc } from "../data/repo";
import { FORMAT_LABEL, getPuzzle } from "../data/puzzles";
import { LeechList } from "../components/LeechList";
import { PracticeRun } from "../components/PracticeRun";
import { EverythingPractice, useEverything } from "../components/EverythingPractice";
import { WordDialog } from "../components/WordDialog";
import { SentenceDialog } from "../components/SentenceDialog";
import { FactDialog } from "../components/FactDialog";

/** What a Deck holds that still exists — a deleted Word simply leaves every Deck. */
export function deckItems<T extends { id: string }>(deck: Deck, items: T[]): T[] {
  const ids = new Set(deck.members);
  return items.filter((i) => ids.has(i.id));
}

/** A Practice opened by link — everything, one Source's, or one Puzzle's ("Practise now"). */
export const PRACTICE_PARAM = "practice";

/** The link into a Practice of what a Puzzle drew, on its Topic's page. */
export function practisePuzzle(puzzleId: string): Record<string, string> {
  return { [PRACTICE_PARAM]: `puzzle:${puzzleId}` };
}

/** How many Sources are listed before "show all". */
const SOURCES_SHOWN = 6;

type Run = { kind: "topic" } | { kind: "deck"; deck: Deck } | { kind: "decks"; decks: Deck[] } | { kind: "all" } | { kind: "source"; id: string } | { kind: "puzzle"; id: string };

function runOf(param: string | null): Run | null {
  if (param === "all") return { kind: "all" };
  if (param?.startsWith("source:")) return { kind: "source", id: param.slice("source:".length) };
  if (param?.startsWith("puzzle:")) return { kind: "puzzle", id: param.slice("puzzle:".length) };
  return null;
}

/**
 * A Topic page's Practice section (CONTEXT.md "Practice", "Retention"): what is due and
 * new, one tap into a Practice of the Topic or of one of its Decks —
 * or of everything at once, each Topic's cap still holding, or of what was
 * kept from one Source — then the two readings, Retention and the week ahead.
 * No streak, no score. A Topic with nothing kept offers the three ways to add.
 */
export function PracticeTab({ topic, items, decks, recalls }: { topic: Topic; items: MaterialDoc[]; decks: Deck[]; recalls: Recall[] }) {
  const [params, setParams] = useSearchParams();
  const [local, setLocal] = useState<Run | null>(null);
  const running = runOf(params.get(PRACTICE_PARAM)) ?? local;
  const [allSources, setAllSources] = useState(false);
  // Mixing: Decks ticked to practise together.
  const [mixing, setMixing] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);
  // An empty Topic's add dialogs, kept here so "Save & add another" outlives the first save emptying it.
  const [adding, setAdding] = useState<Adding | null>(null);
  // One object per Topic: the dialogs refill their form whenever `initial` changes.
  const initial = useMemo(() => ({ topic: topic.id }), [topic.id]);
  const closeAdding = (open: boolean) => !open && setAdding(null);

  // Everything: every live Topic's material, each Topic held to its own cap.
  const allRecalls = useRecalls();
  const { liveTopics, capOf, everything } = useEverything();
  const { chains, titleOf } = useSourceChains(everything);

  // eslint-disable-next-line react-hooks/exhaustive-deps -- re-read the clock whenever practice changes something
  const now = useMemo(() => new Date(), [allRecalls]);
  const live = useMemo(() => items.filter((i) => i.live), [items]);
  const liveAll = useMemo(() => everything.filter((i) => i.live), [everything]);
  // The Recalls are replayed once per change; the Topic's queue, each Deck's, each Source's and the week ahead all read these.
  const held = useMemo(() => heldPrompts(live, recalls), [live, recalls]);
  const heldAll = useMemo(() => heldPrompts(liveAll, allRecalls), [liveAll, allRecalls]);
  const introduced = useMemo(() => introducedByTopic(allRecalls, todayStr(now)), [allRecalls, now]);
  const q = useMemo(() => queueOfHeld(held, introduced, { now, newCap: topic.newCap }), [held, introduced, now, topic.newCap]);
  const qAll = useMemo(() => queueOfHeld(heldAll, introduced, { now, newCap: capOf }), [heldAll, introduced, now, capOf]);
  const deckQueues = useMemo(() => {
    const out = new Map<string, PracticeQueue>();
    for (const d of decks) {
      const ids = new Set(d.members);
      out.set(d.id, queueOfHeld(held.filter((p) => ids.has(p.itemId)), introduced, { now, newCap: topic.newCap }));
    }
    return out;
  }, [decks, held, introduced, now, topic.newCap]);
  const ret = useMemo(() => retention(recallsOfLive(live, recalls), now), [live, recalls, now]);
  const retAll = useMemo(() => (liveTopics.length > 1 ? retention(recallsOfLive(liveAll, allRecalls), now) : null), [liveTopics.length, liveAll, allRecalls, now]);
  const week = useMemo(() => dueAheadOfHeld(held, now), [held, now]);
  const peak = Math.max(1, ...week.map((d) => d.count));

  // Every Source something was kept from, with what is ready from it — a Source's count includes its parts'.
  const sources = useMemo(() => {
    const bySource = new Map<string, MaterialDoc[]>();
    for (const m of liveAll) for (const s of chains.get(m.id) ?? []) bySource.set(s, [...(bySource.get(s) ?? []), m]);
    return [...bySource]
      .map(([id, ms]) => {
        const ids = new Set(ms.map((m) => m.id));
        return { id, title: titleOf(id), items: ms, q: queueOfHeld(heldAll.filter((p) => ids.has(p.itemId)), introduced, { now, newCap: capOf }) };
      })
      .sort((a, b) => b.q.due + b.q.newToday - (a.q.due + a.q.newToday) || a.title.localeCompare(b.title));
  }, [liveAll, chains, titleOf, heldAll, introduced, now, capOf]);

  const pickedDecks = decks.filter((d) => picked.includes(d.id));
  const mixQueue = useMemo(() => {
    const ids = new Set(inDecks(pickedDecks, live).map((i) => i.id));
    return queueOfHeld(held.filter((p) => ids.has(p.itemId)), introduced, { now, newCap: topic.newCap });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- pickedDecks is derived from picked and decks
  }, [picked, decks, live, held, introduced, now, topic.newCap]);
  function start(run: Run) {
    if (run.kind === "all") setParams({ [PRACTICE_PARAM]: "all" });
    else if (run.kind === "source") setParams({ [PRACTICE_PARAM]: `source:${run.id}` });
    else setLocal(run);
  }

  function stop() {
    setLocal(null);
    if (params.has(PRACTICE_PARAM)) setParams({});
  }

  if (running) {
    if (running.kind === "all") return <EverythingPractice onDone={stop} />;
    if (running.kind === "source") {
      const from = everything.filter((m) => chains.get(m.id)?.includes(running.id));
      return <PracticeRun label={`From ${titleOf(running.id)}`} items={from} recalls={allRecalls} newCap={capOf} onDone={stop} />;
    }
    if (running.kind === "puzzle") return <PuzzlePractice id={running.id} topic={topic} items={items} recalls={recalls} onDone={stop} />;
    if (running.kind === "decks") {
      const names = running.decks.map((d) => d.name).join(" + ");
      return <PracticeRun label={`${topic.name} · ${names}`} items={inDecks(running.decks, items)} recalls={recalls} newCap={topic.newCap} onDone={stop} />;
    }
    const scope = running.kind === "deck" ? deckItems(running.deck, items) : items;
    return <PracticeRun label={running.kind === "deck" ? `${topic.name} · ${running.deck.name}` : topic.name} items={scope} recalls={recalls} newCap={topic.newCap} onDone={stop} />;
  }

  const toggleMix = () => {
    setMixing(!mixing);
    setPicked([]);
  };

  const ready = q.due + q.newToday;
  const shownSources = allSources ? sources : sources.slice(0, SOURCES_SHOWN);

  return (
    <div className="grid gap-4">
      {liveTopics.length > 1 && (
        <button type="button" className="hover:bg-accent/50 focus-visible:ring-ring flex items-center gap-3 rounded-md border px-3 py-2.5 text-left text-sm focus-visible:ring-2 focus-visible:outline-none disabled:opacity-60" onClick={() => start({ kind: "all" })} disabled={liveAll.length === 0}>
          <Shapes className="text-muted-foreground size-4 shrink-0" />
          <span className="min-w-0 flex-1 truncate font-medium">Everything</span>
          <span className="text-muted-foreground shrink-0 text-xs tabular-nums">
            {qAll.due} due · {qAll.newToday} new · {liveTopics.length} topics
          </span>
          <Play className="size-4 shrink-0" />
        </button>
      )}

      <Card className="py-0">
        <CardContent className="grid justify-items-center gap-3 px-4 py-8 text-center">
          <span className="text-4xl font-semibold tabular-nums">{ready}</span>
          <span className="text-muted-foreground text-sm">
            {q.due} due · {q.newToday} new today{q.newWaiting > q.newToday ? ` · ${q.newWaiting - q.newToday} more new waiting` : ""}
          </span>
          {items.length > 0 ? (
            <PhoneDock>
              <Button size="lg" className="mt-1 max-w-full px-8 text-base" onClick={() => start({ kind: "topic" })}>
                <Play /> <span className="truncate">Practise {topic.name}</span>
              </Button>
            </PhoneDock>
          ) : (
            <AddFirst onAdd={setAdding} />
          )}
        </CardContent>
      </Card>

      {decks.length > 0 && (
        <section className="grid gap-1.5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-muted-foreground text-sm font-medium">Decks</h2>
            {decks.length > 1 && (
              <Button size="sm" variant="ghost" onClick={toggleMix}>
                {mixing ? "Cancel" : "Mix decks"}
              </Button>
            )}
          </div>
          <div className="grid gap-2 cq-sm:grid-cols-2">
            {decks.map((d) => {
              const di = deckItems(d, live);
              const dq = deckQueues.get(d.id)!;
              return (
                <button
                  type="button"
                  key={d.id}
                  className={cn("hover:bg-accent/50 focus-visible:ring-ring flex items-center gap-3 rounded-md border px-3 py-2 text-left text-sm focus-visible:ring-2 focus-visible:outline-none disabled:opacity-60", mixing && picked.includes(d.id) && "bg-accent border-primary")}
                  aria-pressed={mixing ? picked.includes(d.id) : undefined}
                  onClick={() => (mixing ? setPicked(picked.includes(d.id) ? picked.filter((x) => x !== d.id) : [...picked, d.id]) : start({ kind: "deck", deck: d }))}
                  disabled={di.length === 0}
                >
                  {mixing && picked.includes(d.id) ? <Check className="size-4 shrink-0" /> : <Layers className="text-muted-foreground size-4 shrink-0" />}
                  <span className="min-w-0 flex-1 truncate font-medium">{d.name}</span>
                  <span className="text-muted-foreground shrink-0 text-xs tabular-nums">
                    {dq.due} due{dq.newToday ? ` · ${dq.newToday} new` : ""}
                  </span>
                </button>
              );
            })}
          </div>
          {mixing && (
            <Button size="lg" className="mt-1 max-w-full" disabled={pickedDecks.length < 2} onClick={() => start({ kind: "decks", decks: pickedDecks })}>
              <Play /> <span className="truncate">Practise {pickedDecks.length} decks together</span>
              <span className="text-xs tabular-nums opacity-80">
                {mixQueue.due} due · {mixQueue.newToday} new
              </span>
            </Button>
          )}
        </section>
      )}

      {sources.length > 0 && (
        <section className="grid gap-1.5">
          <h2 className="text-muted-foreground text-sm font-medium">From a source</h2>
          <div className="grid gap-2 cq-sm:grid-cols-2">
            {shownSources.map((s) => (
              <button type="button" key={s.id} className="hover:bg-accent/50 focus-visible:ring-ring flex items-center gap-3 rounded-md border px-3 py-2 text-left text-sm focus-visible:ring-2 focus-visible:outline-none" onClick={() => start({ kind: "source", id: s.id })}>
                <BookOpen className="text-muted-foreground size-4 shrink-0" />
                <span className="min-w-0 flex-1 truncate font-medium">{s.title}</span>
                <span className="text-muted-foreground shrink-0 text-xs tabular-nums">
                  {s.q.due} due{s.q.newToday ? ` · ${s.q.newToday} new` : ""}
                </span>
              </button>
            ))}
          </div>
          {sources.length > SOURCES_SHOWN && (
            <Button size="sm" variant="ghost" className="justify-self-start" onClick={() => setAllSources(!allSources)}>
              {allSources ? "Fewer" : `All ${sources.length} sources`}
            </Button>
          )}
        </section>
      )}

      <LeechList items={live} recalls={recalls} />

      <div className="grid gap-4 cq-sm:grid-cols-[12rem_1fr]">
        <section className="grid content-start gap-1.5">
          <h2 className="text-muted-foreground text-sm font-medium">Retention</h2>
          <Card className="py-0">
            <CardContent className="grid gap-0.5 px-4 py-3">
              <span className="text-2xl font-semibold tabular-nums">{ret ? `${Math.round(ret.share * 100)}%` : "—"}</span>
              <span className="text-muted-foreground text-xs">{ret ? `${ret.passed} of ${ret.total} recalls passed, last 30 days` : "Not enough recalls yet"}</span>
              {retAll && <span className="text-muted-foreground text-xs">All topics: {Math.round(retAll.share * 100)}%</span>}
            </CardContent>
          </Card>
        </section>
        <section className="grid content-start gap-1.5">
          <h2 className="text-muted-foreground text-sm font-medium">The week ahead</h2>
          <Card className="py-0">
            <CardContent className="grid grid-cols-7 items-end gap-1.5 px-3 py-3">
              {week.map((d, i) => (
                <div key={d.day} className="grid justify-items-center gap-1" title={`${formatHuman(d.day)} · ${d.count} due`}>
                  <span className="text-muted-foreground text-[10px] tabular-nums">{d.count || ""}</span>
                  <div className={cn("w-full rounded-sm", i === 0 ? "bg-primary" : "bg-primary/40")} style={{ height: `${4 + (d.count / peak) * 44}px` }} />
                  <span className="text-muted-foreground text-[10px]">{i === 0 ? "Today" : new Date(`${d.day}T12:00:00`).toLocaleDateString(undefined, { weekday: "short" })}</span>
                </div>
              ))}
            </CardContent>
          </Card>
        </section>
      </div>

      <WordDialog open={adding === "word"} onOpenChange={closeAdding} initial={initial} />
      <SentenceDialog open={adding === "sentence"} onOpenChange={closeAdding} initial={initial} />
      <FactDialog open={adding === "fact"} onOpenChange={closeAdding} initial={initial} />
    </div>
  );
}

type Adding = "word" | "sentence" | "fact";

/** An empty Topic's way in: a Word, a Sentence or a Fact, kept in it (the dialogs are the Practice section's). */
function AddFirst({ onAdd: setAdding }: { onAdd: (adding: Adding) => void }) {
  return (
    <>
      <span className="text-muted-foreground text-xs">Add a word, a sentence or a fact to begin.</span>
      <div className="flex flex-wrap justify-center gap-2">
        <Button variant="outline" onClick={() => setAdding("word")}>
          <WholeWord /> Add word
        </Button>
        <Button variant="outline" onClick={() => setAdding("sentence")}>
          <TextCursorInput /> Add sentence
        </Button>
        <Button variant="outline" onClick={() => setAdding("fact")}>
          <MessageCircleQuestion /> Keep a fact
        </Button>
      </div>
    </>
  );
}

/**
 * A Practice of what one Puzzle drew (its "Practise now"), as a Deck's run is
 * of the Deck: only those items, as kept now. The whole Topic once none of
 * them is kept any more.
 */
function PuzzlePractice({ id, topic, items, recalls, onDone }: { id: string; topic: Topic; items: MaterialDoc[]; recalls: Recall[]; onDone: () => void }) {
  // Undefined while it loads, null once known gone.
  const puzzle = useLiveQuery(async () => (await getPuzzle(id)) ?? null, [id]);
  const drawn = useMemo(() => new Set(puzzle?.drawn.map((d) => d.itemId)), [puzzle]);
  if (puzzle === undefined) return null;
  const kept = items.filter((i) => drawn.has(i.id));
  if (!puzzle || !kept.length) return <PracticeRun label={topic.name} items={items} recalls={recalls} newCap={topic.newCap} onDone={onDone} />;
  return <PracticeRun label={`${topic.name} · ${FORMAT_LABEL[puzzle.format]}`} items={kept} recalls={recalls} newCap={topic.newCap} onDone={onDone} />;
}
