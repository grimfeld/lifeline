import { useEffect, useMemo, useState } from "react";
import { Link, Navigate, useNavigate, useSearchParams } from "react-router";
import { Badge, Button, Card, CardContent, COLOR_SLOTS, cn, colorVar, EmptyState, Page, PageHeader, ScreenLoading } from "@lifeline/ui";
import { addDays, formatHuman, todayStr, type DateStr } from "@lifeline/core";
import { Play, Plus } from "lucide-react";
import { useMaterial, useTodayReads, useTopic, useTopicRecalls } from "../data/repo";
import { todayBoard, type TodayBoard, type TopicTile } from "../domain/today";
import type { Topic } from "../domain/types";
import { TopicDialog } from "../components/TopicDialog";
import { EverythingPractice } from "../components/EverythingPractice";
import { PracticeRun } from "../components/PracticeRun";
import { usePuzzleOpener } from "../components/PuzzleShell";
import { FORMAT_LABEL, PLAY_VARIANT, playLabel, useTodaysPuzzles } from "../data/puzzles";
import { PRACTICE_PARAM, practiceOf, practiceQuery, todayHref, topicHref, type PracticeLink } from "../places";

/** How many Topics the strip names before "and N more". */
const NAMED = 3;

/**
 * Knowledge's home, Today (#751's variant B, the Topic board): a strip with
 * what there is to practise and **Practise everything**, a tile per active
 * Topic with its own **Practise**, a dashed **New topic** tile, and today's
 * Puzzles beside them. `?practice=all` runs the practice of everything here
 * (the Due Card's and the Command's); `?practice=topic:<id>` one tile's.
 */
export function TodayPage() {
  const [params, setParams] = useSearchParams();
  // A tile's Practise runs its Topic's Practice here, by link, as Practise everything runs everything.
  const run = practiceOf(params.get(PRACTICE_PARAM));

  if (run?.kind === "all") {
    return (
      <Page>
        <EverythingPractice onDone={() => setParams({})} />
      </Page>
    );
  }
  if (run?.kind === "topic") return <TopicPractice id={run.id} onDone={() => setParams({})} />;
  return <Board />;
}

/**
 * One tile's Practise: its Topic's Practice, as the Topic page's Practise runs
 * it. A link to a Topic since archived or deleted goes back to Today.
 */
function TopicPractice({ id, onDone }: { id: string; onDone: () => void }) {
  const topic = useTopic(id);
  const items = useMaterial(id);
  const recalls = useTopicRecalls(id);
  if (topic === undefined) return <ScreenLoading />;
  if (topic === null || topic.archived) return <Navigate to={todayHref()} replace />;
  return (
    <Page>
      <PracticeRun label={topic.name} items={items} recalls={recalls} newCap={topic.newCap} onDone={onDone} />
    </Page>
  );
}

/** The clock, re-read every minute: Prompts fall due as time passes, not only when something is written. */
function useMinute(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(t);
  }, []);
  return now;
}

function Board() {
  const reads = useTodayReads();
  const now = useMinute();
  const navigate = useNavigate();
  const [, setParams] = useSearchParams();
  const [newOpen, setNewOpen] = useState(false);
  const board = useMemo(() => (reads ? todayBoard(reads.topics, reads.material, reads.recalls, now) : null), [reads, now]);

  const practise = (run: PracticeLink) => setParams(practiceQuery(run));
  const newTopic = () => setNewOpen(true);

  return (
    <Page width="wide">
      <PageHeader title="Today" />
      {!board ? (
        <BoardSkeleton />
      ) : board.tiles.length === 0 ? (
        <EmptyState
          action={
            <Button onClick={newTopic}>
              <Plus /> New topic
            </Button>
          }
        >
          Keep what you learn, a Topic at a time.
        </EmptyState>
      ) : (
        <>
          <Strip board={board} now={now} onPractise={() => practise({ kind: "all" })} />
          {/* The tiles, and a 16rem column of today's Puzzles beside them on a wide page (prototype B's 260px). */}
          <div className="grid items-start gap-4 cq-md:grid-cols-[minmax(0,1fr)_16rem]">
            {/* As many 12rem tiles as fit; one column on a phone. */}
            <ul className="grid gap-3 grid-cols-[repeat(auto-fill,minmax(min(100%,12rem),1fr))]">
              {board.tiles.map((tile, i) => (
                <li key={tile.topic.id} className="grid">
                  <TopicCard tile={tile} slot={COLOR_SLOTS[i % COLOR_SLOTS.length]!} now={now} onPractise={() => practise({ kind: "topic", id: tile.topic.id })} />
                </li>
              ))}
              <li className="grid">
                <button type="button" className="text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:ring-ring flex min-h-44 items-center justify-center gap-1.5 rounded-lg border-2 border-dashed text-sm font-medium focus-visible:ring-2 focus-visible:outline-none" onClick={newTopic}>
                  <Plus className="size-4" /> New topic
                </button>
              </li>
            </ul>
            <PuzzleColumn />
          </div>
        </>
      )}
      <TopicDialog open={newOpen} onOpenChange={setNewOpen} onCreated={(id) => navigate(topicHref(id))} />
    </Page>
  );
}

/** A day as Today says it: "later today", "tomorrow", or "Sat, Sep 12". */
function dayLabel(day: DateStr, now: Date): string {
  const today = todayStr(now);
  if (day <= today) return "later today";
  if (day === addDays(today, 1)) return "tomorrow";
  return formatHuman(day);
}

/** The strip: the number to practise and Practise everything, or "All done for today" with when more comes. */
function Strip({ board, now, onPractise }: { board: TodayBoard; now: Date; onPractise: () => void }) {
  const named = board.readyTopics.slice(0, NAMED).join(", ") + (board.readyTopics.length > NAMED ? ` and ${board.readyTopics.length - NAMED} more` : "");
  const done = board.ready === 0;
  const later = [board.nextDay ? `Next due ${dayLabel(board.nextDay, now)}` : "Nothing due yet", board.newWaiting ? `${board.newWaiting} new waiting` : ""].filter(Boolean).join(" · ");
  return (
    <section aria-label="To practise today" className="bg-primary text-primary-foreground flex min-h-20 flex-wrap items-center gap-x-4 gap-y-3 rounded-lg px-4 py-3">
      <div className="grid min-w-0 flex-1 gap-0.5">
        <p className="text-lg font-semibold">{done ? "All done for today" : <><span className="tabular-nums">{board.ready}</span> to practise today</>}</p>
        <p className="text-primary-foreground/80 text-sm">{done ? later : `${board.due} due · ${board.fresh} new · ${named}`}</p>
      </div>
      {!done && (
        <Button size="lg" variant="secondary" className="cq-max-md:w-full" onClick={onPractise}>
          <Play /> Practise everything
        </Button>
      )}
    </section>
  );
}

/** The week ahead in seven bars, today's solid — the Practice section's chart, small. */
function WeekBars({ week }: { week: TopicTile["week"] }) {
  const peak = Math.max(1, ...week.map((d) => d.count));
  return (
    <div role="img" aria-label={`Due this week: ${week.map((d) => d.count).join(", ")}`} className="flex h-7 items-end gap-1">
      {week.map((d, i) => (
        // A bar's height is its share of the week's peak, in the 28px the chart has (2px at least, so an empty day still shows).
        <div key={d.day} className={cn("flex-1 rounded-sm", i === 0 ? "bg-primary" : "bg-primary/40")} style={{ height: `${Math.max(2, (d.count / peak) * 28)}px` }} />
      ))}
    </div>
  );
}

/** A Topic's tile: it opens the Topic page; its own Practise, or Open once nothing is ready. */
function TopicCard({ tile, slot, now, onPractise }: { tile: TopicTile; slot: string; now: Date; onPractise: () => void }) {
  const { topic } = tile;
  const ready = tile.due + tile.fresh > 0;
  const kept = tile.retention === null ? "" : `${Math.round(tile.retention * 100)}% kept`;
  const foot = ready ? kept : [kept, tile.nextDay ? `next ${dayLabel(tile.nextDay, now)}` : ""].filter(Boolean).join(" · ");
  return (
    <Card className="relative min-h-44 gap-0 border-t-4 py-0 hover:bg-accent" style={{ borderTopColor: colorVar(slot) }}>
      <CardContent className="grid h-full content-between gap-3 px-4 py-3">
        <TopicLink topic={topic} />
        {ready ? (
          <p className="text-muted-foreground text-sm">
            <span className="text-foreground text-3xl font-semibold tabular-nums">{tile.due}</span> due · <span className="tabular-nums">{tile.fresh}</span> new
          </p>
        ) : (
          <p className="text-muted-foreground flex min-h-9 items-end text-sm">{tile.live ? "All done for today" : "Nothing kept yet"}</p>
        )}
        <WeekBars week={tile.week} />
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <span className="text-muted-foreground min-w-0 flex-1 text-xs">{foot}</span>
          {ready ? (
            <Button size="sm" variant="secondary" className="relative" onClick={onPractise}>
              <Play /> Practise<span className="sr-only"> {topic.name}</span>
            </Button>
          ) : (
            <Button size="sm" variant="ghost" className="relative" asChild>
              <Link to={topicHref(topic.id)}>
                Open<span className="sr-only"> {topic.name}</span>
              </Link>
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

/** The Topic's name, a link whose hit area covers the whole tile (the tile's buttons sit above it). */
function TopicLink({ topic }: { topic: Topic }) {
  return (
    <Link to={topicHref(topic.id)} className="focus-visible:after:ring-ring min-w-0 font-semibold break-words after:absolute after:inset-0 after:rounded-lg focus-visible:outline-none focus-visible:after:ring-2">
      {topic.name}
    </Link>
  );
}

/** Today's Puzzles, per Topic and format: Play, Resume, or Solved and See. */
function PuzzleColumn() {
  const navigate = useNavigate();
  const { rows } = useTodaysPuzzles();
  const { open, busy } = usePuzzleOpener((p) => navigate(topicHref(p.languageId, "puzzles", { puzzle: p.id })));
  return (
    <section aria-labelledby="todays-puzzles" className="grid gap-1.5">
      <h2 id="todays-puzzles" className="text-muted-foreground text-sm font-medium">
        Today's Puzzles
      </h2>
      <Card className="py-0">
        <CardContent className="grid gap-1 px-3 py-2">
          {rows.length === 0 && <p className="text-muted-foreground py-1 text-sm">No puzzles today.</p>}
          {rows.map((row) => {
            const label = playLabel(row);
            const outcome = row.puzzle?.outcome;
            return (
              <div key={`${row.topic.id}|${row.format}`} className="flex min-w-0 items-center gap-2 py-1 text-sm">
                <span className="min-w-0 flex-1">
                  {row.topic.name} · {FORMAT_LABEL[row.format]}
                </span>
                {outcome === "solved" && (
                  <Badge variant="outline" className="text-success shrink-0">
                    Solved
                  </Badge>
                )}
                {outcome === "unsolved" && <span className="text-muted-foreground shrink-0 text-xs">Unsolved</span>}
                <Button size="sm" variant={PLAY_VARIANT[label]} className="shrink-0" onClick={() => void open(row)} disabled={busy(row)}>
                  {label}
                  <span className="sr-only">
                    {" "}
                    {row.topic.name} · {FORMAT_LABEL[row.format]}
                  </span>
                </Button>
              </div>
            );
          })}
        </CardContent>
      </Card>
    </section>
  );
}

/** While Today's reads load: the strip's and three tiles' shapes, at their sizes, so nothing moves when they come. */
function BoardSkeleton() {
  return (
    <div role="status" aria-label="Loading" className="grid gap-4">
      <div className="bg-muted min-h-20 rounded-lg motion-safe:animate-pulse" />
      <div className="grid items-start gap-4 cq-md:grid-cols-[minmax(0,1fr)_16rem]">
        <div className="grid gap-3 grid-cols-[repeat(auto-fill,minmax(min(100%,12rem),1fr))]">
          {[0, 1, 2].map((i) => (
            <div key={i} className="bg-muted min-h-44 rounded-lg motion-safe:animate-pulse" />
          ))}
        </div>
        <div className="bg-muted min-h-32 rounded-lg motion-safe:animate-pulse" />
      </div>
    </div>
  );
}
