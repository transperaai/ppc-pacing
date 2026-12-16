"use client";
import { Button, Field, Select } from "@/components/ui";
import styles from "./settings.module.css";

/** Pick a client (and a channel) to see which value it uses. Submits as a plain GET, so the answer is in the address. */
export function ClientLookup(props: { clients: { id: string; label: string }[]; channels: { value: string; label: string }[]; client: string; channel: string }) {
  return (
    <form className={styles.lookup} method="get">
      <Field label="Client" className={styles.lookupField}>
        {(id) => (
          <Select id={id} name="client" defaultValue={props.client}>
            <option value="">Choose a client</option>
            {props.clients.map((c) => (
              <option key={c.id} value={c.id}>{c.label}</option>
            ))}
          </Select>
        )}
      </Field>
      <Field label="Channel" className={styles.lookupField}>
        {(id) => (
          <Select id={id} name="channel" defaultValue={props.channel}>
            <option value="">All channels</option>
            {props.channels.map((c) => (
              <option key={c.value} value={c.value}>{c.label}</option>
            ))}
          </Select>
        )}
      </Field>
      <Button type="submit" variant="primary">Show</Button>
    </form>
  );
}
