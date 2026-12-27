/// <reference path="../pb_data/types.d.ts" />

// Themes (ADR 0143): a Workspace's light or dark choice, and the theme chosen
// per Module and per App — `workspaces.appearance`, synced.
//
// Declared here or it does not exist: PocketBase's schema is strict, and an
// undeclared field is dropped on the way in (see 1757600000_workspace_bar).
//
// No backfill: a Workspace without the field is dark and wears Lifeline's theme.

migrate(
  (app) => {
    const c = app.findCollectionByNameOrId("workspaces");
    c.fields.add(
      new JSONField({
        id: "ws_appearance",
        name: "appearance",
        // One word and a theme id for each Module and App.
        maxSize: 20000,
        required: false,
        presentable: false,
        system: false,
      }),
    );
    app.save(c);
  },
  (app) => {
    const c = app.findCollectionByNameOrId("workspaces");
    c.fields.removeByName("appearance");
    app.save(c);
  },
);
