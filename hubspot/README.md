# HubSpot app (ticket #4)

The HubSpot app the PPC pacing tool uses to read clients from Aperitif's HubSpot. It is a
private app on HubSpot's developer platform (static auth, one account), with webhooks on
company and deal changes. Install steps: `docs/RUNBOOK.md`, "Connect HubSpot".

- `src/app/app-hsmeta.json`: name, private distribution, static auth and the scopes.
  Companies and deals write are there for the budget and status write-back (tickets #13, #14);
  the app writes only Client Channel Budget and Client Total Budget. Status comes from the deal
  stage (Closed won = active), which the app only reads.
- `src/app/webhooks/webhooks-hsmeta.json`: where HubSpot sends changes, and which ones.
  The property names must match the internal names in Aperitif's HubSpot
  (`src/lib/hubspot/fields.ts` in the app uses the same ones).
