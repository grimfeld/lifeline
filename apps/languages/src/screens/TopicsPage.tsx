import { useState } from "react";
import { Link, useNavigate } from "react-router";
import { Button, EmptyState, Page, PageHeader, PhoneDock } from "@lifeline/ui";
import { ChevronRight, Plus, Shapes } from "lucide-react";
import { setTopicArchived, useTopics } from "../data/repo";
import { TopicDialog } from "../components/TopicDialog";
import { topicHref } from "../places";

/**
 * The Topics (CONTEXT.md "Topic"): every active one, each opening its Topic
 * page, **New topic**, and the archived ones at the foot — tapped to bring back.
 */
export function TopicsPage() {
  const topics = useTopics();
  const navigate = useNavigate();
  const [newOpen, setNewOpen] = useState(false);
  const active = topics.filter((t) => !t.archived);
  const archived = topics.filter((t) => t.archived);

  return (
    <Page>
      <PageHeader title="Topics">
        <PhoneDock>
          <Button size="sm" onClick={() => setNewOpen(true)}>
            <Plus /> New topic
          </Button>
        </PhoneDock>
      </PageHeader>

      {active.length ? (
        <ul className="grid gap-2">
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
      ) : (
        <EmptyState>{archived.length ? "Every topic is archived. Bring one back below, or start a new one." : "Keep what you learn, a Topic at a time. Start with one — Spanish, History, Philosophy."}</EmptyState>
      )}

      {archived.length > 0 && (
        <p className="text-muted-foreground flex flex-wrap items-center gap-2 text-xs">
          Archived:
          {archived.map((t) => (
            <button type="button" key={t.id} className="hover:text-foreground focus-visible:ring-ring rounded-sm underline underline-offset-2 focus-visible:ring-2 focus-visible:outline-none" onClick={() => void setTopicArchived(t.id, false)}>
              <span className="sr-only">Bring back </span>
              {t.name}
            </button>
          ))}
        </p>
      )}

      <TopicDialog open={newOpen} onOpenChange={setNewOpen} onCreated={(id) => navigate(topicHref(id))} />
    </Page>
  );
}
