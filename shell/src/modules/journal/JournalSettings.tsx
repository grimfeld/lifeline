import { useId, useState, type ReactNode } from "react";
import { useNavigate } from "react-router";
import { Button, Page, PageHeader, RadioCards, toast, useNarrow } from "@lifeline/ui";
import { LIFELINE_THEME, saveModuleTheme, useCurrentWorkspace, useCurrentWorkspaceId, usePrivateGate, type CommandDef } from "@lifeline/core";
import { notesApp, usePrivateCommands } from "@lifeline/app-notes";
import { JOURNAL_THEME } from "./journalTheme";
import { JOURNAL_OPENINGS, useJournalOpening, type JournalOpening } from "./journalOpening";

const OPENINGS: Record<JournalOpening, { label: string; blurb: string }> = {
  today: { label: "Today's Day", blurb: "Today's page, ready to write." },
  "left-off": { label: "Where I left off", blurb: "The place you last had open in the Journal." },
  month: { label: "The month", blurb: "This month's review." },
};

const THEMES = [
  { value: LIFELINE_THEME.id, label: "Lifeline's theme", blurb: "The Journal looks like the rest of Lifeline." },
  {
    value: JOURNAL_THEME.id,
    label: "Journal's theme",
    blurb: "Paper, a serif and colours of its own, in the Journal and what opens from it. Light or dark, as Lifeline is.",
  },
];

/** One of the Notes App's Commands, by id: Settings runs the very Command the palette does. */
const notesCommand = (id: string) => notesApp.commands?.find((c) => c.id === id);

/**
 * The Journal's Settings (spec #903): which theme the Journal wears (#885, ADR
 * 0143), Lifeline's until the Journal's is chosen, the Workspace's choice,
 * synced; then where opening the Journal from the Hub
 * leads, kept on this device (Open today and links to a date go where they
 * say), then what was only in Commands: Types and Templates, the Private
 * folder and Unused attachments, each entry running its Command, which stays.
 * What shows checked is what is saved, so a save that fails leaves the earlier
 * choice checked, and a toast says so.
 */
export function JournalSettings() {
  const opening = useJournalOpening(useCurrentWorkspaceId());
  const gate = usePrivateGate();
  const privateCommands = usePrivateCommands();
  const openingId = useId();

  const ws = useCurrentWorkspace();
  const theme = ws?.appearance?.modules?.journal === JOURNAL_THEME.id ? JOURNAL_THEME.id : LIFELINE_THEME.id;
  const themeHeadingId = useId();

  async function chooseTheme(themeId: string) {
    try {
      await saveModuleTheme("journal", themeId === JOURNAL_THEME.id ? themeId : undefined);
    } catch (err) {
      console.error("[journal] the theme was not saved", err);
      toast.error("The theme couldn't be saved. Try again.");
    }
  }

  function choose(choice: JournalOpening) {
    try {
      opening.choose(choice);
    } catch (err) {
      console.error("[journal] where the Journal opens was not saved", err);
      toast.error("Where the Journal opens couldn't be saved. Try again.");
    }
  }

  return (
    <Page>
      <PageHeader title="Settings" />
      <section className="flex min-w-0 flex-col gap-2">
        <SectionHeading id={themeHeadingId}>Theme</SectionHeading>
        <RadioCards aria-labelledby={themeHeadingId} name="journal-theme" value={theme} options={THEMES} onValueChange={(themeId) => void chooseTheme(themeId)} />
      </section>
      <section className="flex min-w-0 flex-col gap-2">
        <SectionHeading id={openingId}>Open the Journal at</SectionHeading>
        <RadioCards
          aria-labelledby={openingId}
          name="journal-opens"
          value={opening.choice}
          options={JOURNAL_OPENINGS.map((o) => ({ value: o, ...OPENINGS[o] }))}
          onValueChange={choose}
        />
        <p className="text-muted-foreground text-sm">
          When you open the Journal from the Hub, on this device. Open today and links to a date still go where they say.
        </p>
      </section>
      <Entry title="Types and Templates" blurb="Every type, its fields and its Templates, in the Bases." commands={[notesCommand("notes.settings")]} />
      <Entry
        title="Private folder"
        blurb={
          !gate.configured
            ? "A folder whose pages stay hidden until you unlock it with a password. Not set up."
            : gate.locked
              ? "Locked: its pages are hidden on this device."
              : "Unlocked: its pages show on this device."
        }
        commands={privateCommands}
      />
      <Entry
        title="Unused attachments"
        blurb="Images no page embeds any more, to remove when you choose."
        commands={[notesCommand("notes.attachments.cleanup")]}
      />
    </Page>
  );
}

function SectionHeading({ id, children }: { id?: string; children: ReactNode }) {
  return (
    <h2 id={id} className="text-muted-foreground text-sm font-medium">
      {children}
    </h2>
  );
}

/** A Settings entry: its name, a line on what it is, and its Commands as buttons, thumb-sized in a narrow container. */
function Entry({ title, blurb, commands }: { title: string; blurb: ReactNode; commands: (CommandDef | undefined)[] }) {
  const present = commands.filter((c): c is CommandDef => !!c);
  return (
    <section className="flex min-w-0 flex-col gap-2">
      <SectionHeading>{title}</SectionHeading>
      <p className="text-sm">{blurb}</p>
      <div className="flex min-w-0 flex-wrap gap-2 cq-max-md:flex-col">
        {/* Keyed by place, not id: locking turns Lock into Unlock under the finger, and the keyboard's focus stays on it. */}
        {present.map((c, i) => (
          <CommandButton key={i} command={c} />
        ))}
      </div>
    </section>
  );
}

/** A Command as a button: its dialog opened, or its action run, as the palette does. */
function CommandButton({ command }: { command: CommandDef }) {
  const navigate = useNavigate();
  const narrow = useNarrow();
  const [open, setOpen] = useState(false);
  const Dialog = command.dialog;
  const Icon = command.icon;
  return (
    <>
      <Button
        variant="outline"
        size={narrow ? "touch" : "default"}
        className="max-w-full min-w-0"
        onClick={() => (Dialog ? setOpen(true) : void command.run?.({ navigate: (path) => void navigate(path) }))}
      >
        {Icon && <Icon />}
        <span className="truncate">{command.title}</span>
      </Button>
      {Dialog && <Dialog open={open} onOpenChange={setOpen} />}
    </>
  );
}
