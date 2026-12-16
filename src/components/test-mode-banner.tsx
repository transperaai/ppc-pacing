/** Shown on every screen while test mode is on (F-29), so nobody forgets they're in the simulator. */
export function TestModeBanner() {
  return (
    <div className="test-banner" role="status">
      <strong>TEST MODE</strong> Seeded pilot clients and fake data. Nothing reaches HubSpot, Windsor or Slack.
    </div>
  );
}
