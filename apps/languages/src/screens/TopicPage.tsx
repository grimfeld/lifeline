import { useEffect, useMemo } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { Button, EmptyState, Page, PageHeader, PhoneDock, ScreenLoading, Tabs, TabsContent, TabsList, TabsTrigger, toast } from "@lifeline/ui";
import { ArrowLeft } from "lucide-react";
import { setActiveTopic, setTopicArchived, sweepClipOrphans, useDecks, useItems, useMaterial, useTopic, useTopicRecalls } from "../data/repo";
import { FACT, SENTENCE, WORD, type Topic } from "../domain/types";
import { sectionOf, topicHref, topicsHref, type Section } from "../places";
import { PracticeTab } from "./PracticeTab";
import { WordsTab } from "./WordsTab";
import { DecksTab } from "./DecksTab";
import { PuzzlesTab } from "./PuzzlesTab";
import { SettingsSection } from "./SettingsSection";

/** Knowledge's own Recallable types; everything else kept in a Topic belongs to another App. */
const OWN_TYPES = new Set<string>([WORD, SENTENCE, FACT]);

/**
 * A Topic page (CONTEXT.md "Topic"): the Topic's name, and its sections —
 * Practice, Kept, Decks, Puzzles and Settings — one at a time, each at its own
 * path (`places.ts`). Opening it makes it the active Topic, the add forms'
 * default. On a phone the section select sits in the Phone dock's line, with
 * the section's main action beside it (ADR 0064).
 */
export function TopicPage() {
  const { id = "", section: segment } = useParams<{ id: string; section?: string }>();
  const topic = useTopic(id);
  // Clips a closed tab or a lapsed Undo left behind (ADR 0116).
  useEffect(() => void sweepClipOrphans().catch((err) => console.warn("[knowledge] sweeping orphaned clips failed", err)), []);
  useEffect(() => {
    if (topic && !topic.archived) setActiveTopic(topic.id);
  }, [topic]);

  if (topic === undefined) return <ScreenLoading />;
  if (topic === null)
    return (
      <Page>
        <EmptyState action={<Link to={topicsHref()} className="underline underline-offset-2">All topics</Link>}>This topic is gone.</EmptyState>
      </Page>
    );
  return <TopicSections topic={topic} section={sectionOf(segment)} />;
}

function TopicSections({ topic, section }: { topic: Topic; section: Section }) {
  const navigate = useNavigate();
  const items = useItems(topic.id);
  const material = useMaterial(topic.id);
  // Kept here by other Apps — a kept Quote — read only through the Contract (ADR 0073).
  const others = useMemo(() => material.filter((m) => !OWN_TYPES.has(m.type)), [material]);
  const recalls = useTopicRecalls(topic.id);
  const allDecks = useDecks();
  const decks = useMemo(() => allDecks.filter((d) => d.languageId === topic.id), [allDecks, topic.id]);

  async function bringBack() {
    await setTopicArchived(topic.id, false);
    toast.success(`${topic.name} is back`);
  }

  return (
    <Page>
      <Link to={topicsHref()} className="text-muted-foreground hover:text-foreground flex items-center gap-1 justify-self-start text-sm">
        <ArrowLeft className="size-4" /> Topics
      </Link>
      <PageHeader title={topic.name} />
      {topic.archived && (
        <div className="text-muted-foreground flex flex-wrap items-center gap-2 rounded-lg border px-3 py-2 text-sm">
          <span className="min-w-0 flex-1">Archived: out of practice, everything kept.</span>
          <Button size="sm" variant="outline" onClick={() => void bringBack()}>
            Bring back
          </Button>
        </div>
      )}

      <Tabs value={section} onValueChange={(v) => navigate(topicHref(topic.id, v as Section))}>
        <PhoneDock order={1}>
          <TabsList>
            <TabsTrigger value="practice">Practice</TabsTrigger>
            <TabsTrigger value="kept">Kept ({items.length + others.length})</TabsTrigger>
            <TabsTrigger value="decks">Decks ({decks.length})</TabsTrigger>
            <TabsTrigger value="puzzles">Puzzles</TabsTrigger>
            <TabsTrigger value="settings">Settings</TabsTrigger>
          </TabsList>
        </PhoneDock>
        {/* The section in view, its tab's panel; the others are other paths. */}
        <TabsContent value={section} className="min-w-0 pt-3">
          {/* Archived, it is out of practice: nothing to practise, play or add until it is brought back. */}
          {topic.archived && (section === "practice" || section === "puzzles") && <p className="text-muted-foreground text-sm">Bring {topic.name} back to practise it.</p>}
          {section === "practice" && !topic.archived && <PracticeTab topic={topic} items={material} decks={decks} recalls={recalls} />}
          {section === "kept" && <WordsTab items={items} others={others} decks={decks} recalls={recalls} canAdd={!topic.archived} />}
          {section === "decks" && <DecksTab topic={topic} decks={decks} items={items} />}
          {section === "puzzles" && !topic.archived && <PuzzlesTab topicId={topic.id} />}
          {section === "settings" && <SettingsSection key={topic.id} topic={topic} holds={material.length + decks.length} />}
        </TabsContent>
      </Tabs>
    </Page>
  );
}
