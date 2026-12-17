import { Fragment, type ReactNode } from "react";

/**
 * A Slack message's text as Slack shows it, for the Slack test log: <url|text> becomes a link
 * (so each line's link can be clicked and its numbers compared), *bold* is bold, <@U…> is a tag.
 */
/** The app's own links open on this deployment (a preview's links name the deployment that posted them). */
const here = (url: string) => {
  const u = new URL(url);
  return /\.vercel\.app$|^localhost$/.test(u.hostname) ? `${u.pathname}${u.search}${u.hash}` : url;
};

export function SlackText({ text }: { text: string }) {
  const unescape = (s: string) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
  const bold = (s: string, key: string): ReactNode[] =>
    s.split(/(\*[^*\n]+\*)/g).map((part, i) => (/^\*[^*\n]+\*$/.test(part) ? <strong key={`${key}b${i}`}>{unescape(part.slice(1, -1))}</strong> : <Fragment key={`${key}t${i}`}>{unescape(part)}</Fragment>));
  const out: ReactNode[] = [];
  const re = /<([^>|]+)(?:\|([^>]*))?>/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let n = 0;
  while ((m = re.exec(text))) {
    out.push(...bold(text.slice(last, m.index), `p${n}`));
    const [, target, label] = m;
    if (target.startsWith("@")) out.push(<strong key={`m${n}`}>@{target.slice(1)}</strong>);
    else if (/^https?:\/\//.test(target)) out.push(<a key={`a${n}`} href={here(target)}>{unescape(label ?? target)}</a>);
    else out.push(<Fragment key={`o${n}`}>{m[0]}</Fragment>);
    last = m.index + m[0].length;
    n++;
  }
  out.push(...bold(text.slice(last), "end"));
  return <>{out}</>;
}
