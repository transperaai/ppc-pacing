import { FlaskConical } from "lucide-react";
import styles from "./test-mode-banner.module.css";

/** Shown on every screen while test mode is on (F-29), so nobody forgets they're in the simulator. */
export function TestModeBanner() {
  return (
    <div className={styles.banner} role="status">
      <FlaskConical size={16} aria-hidden="true" />
      <strong className={styles.label}>TEST MODE</strong>
      <span className={styles.long}>Seeded pilot clients and fake data. Nothing reaches HubSpot, Windsor or Slack.</span>
      <span className={styles.short}>Fake data. Nothing leaves the app.</span>
    </div>
  );
}
