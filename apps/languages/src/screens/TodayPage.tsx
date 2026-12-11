import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { Button, EmptyState, Page, PageHeader, PhoneDock } from "@lifeline/ui";
import { ChevronRight, Plus, Shapes } from "lucide-react";
import { useTopics } from "../data/repo";
import { TopicDialog } from "../components/TopicDialog";
import { EverythingPractice } from "../components/EverythingPractice";
import { PRACTICE_PARAM } from "./PracticeTab";
import { PRACTISE_EVERYTHING, topicHref, topicsHref } from "../places";

/**
 * Knowledge's home, Today. For now a plain page: the active Topics, each
 * opening its Topic page, and **New topic**; the Topic board (#751's variant B)
 * replaces it. `?practice=all` runs the practice of everything here — the
 * Due Card's and **Practise everything**'s.
 */
export function TodayPage() {
  const [params, setParams] = useSearchParams();
  const topics = useTopics();
  const navigate = useNavigate();
  const [newOpen, setNewOpen] = useState(false);
  const active = topics.filter((t) => !t.archived);

  if (params.get(PRACTICE_PARAM) === PRACTISE_EVERYTHING) {
    return (
      <Page>
        <EverythingPractice onDone={() => setParams({})} />
      </Page>
    );
  }

  return (
    <Page>
      <PageHeader title="Today">
        {active.length > 0 && (
          <PhoneDock>
            <Button size="sm" variant="outline" onClick={() => setNewOpen(true)}>
              <Plus /> New topic
            </Button>
          </PhoneDock>
        )}
      </PageHeader>

      {active.length ? (
        <section className="grid gap-1.5">
          <h2 className="text-muted-foreground text-sm font-medium">Topics</h2>
          <ul className="grid gap-2 cq-sm:grid-cols-2">
            {active.map((t) => (
              <li key={t.id}>
                <Link to={topicHref(t.id)} className="hover:bg-accent focus-visible:ring-ring flex min-w-0 items-center gap-3 rounded-lg border px-3 py-2.5 text-sm focus-visible:ring-2 focus-visible:outline-none">
                  <Shapes className="text-muted-foreground size-4 shrink-0" />
                  <span className="min-w-0 flex-1 truncate font-medium">{t.name}</span>
                  <ChevronRight className="text-muted-foreground size-4 shrink-0" />
                </Link>
              </li>
            ))}
          </ul>
          <Link to={topicsHref()} className="text-muted-foreground hover:text-foreground justify-self-start text-sm underline underline-offset-2">
            All topics
          </Link>
        </section>
      ) : (
        <EmptyState action={<Button onClick={() => setNewOpen(true)}><Plus /> New topic</Button>}>Keep what you learn, a Topic at a time.</EmptyState>
      )}

      <TopicDialog open={newOpen} onOpenChange={setNewOpen} onCreated={(id) => navigate(topicHref(id))} />
    </Page>
  );
}
