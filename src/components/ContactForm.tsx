"use client";
import { useState } from "react";

const CONTACT_EMAIL = "andybendik@gmail.com";

const TOPICS = [
  ["feature", "Suggest a feature"],
  ["question", "Ask a question"],
  ["problem", "Report a problem"],
] as const;
type Topic = (typeof TOPICS)[number][0];

const SUBJECT: Record<Topic, string> = {
  feature: "Feature suggestion",
  question: "Question",
  problem: "Problem report",
};

const PROMPT: Record<Topic, string> = {
  feature: "What would you like the game to do?",
  question: "What would you like to know?",
  problem: "What happened, and on which device and browser?",
};

export function ContactForm() {
  const [topic, setTopic] = useState<Topic>("feature");
  const [name, setName] = useState("");
  const [message, setMessage] = useState("");
  const [touched, setTouched] = useState(false);
  const [opened, setOpened] = useState(false);
  const empty = message.trim().length === 0;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setTouched(true);
    if (empty) return;
    const subject = `Amblyotetris: ${SUBJECT[topic]}`;
    const body = `${message.trim()}${name.trim() ? `\n\n${name.trim()}` : ""}`;
    window.location.href = `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    setOpened(true);
  };

  return (
    <form className="panel contact-form" onSubmit={submit} noValidate data-testid="contact-form">
      <div className="field" role="group" aria-labelledby="topic-label" style={{ marginTop: 0 }}>
        <span className="field-label" id="topic-label">
          What is it about?
        </span>
        <div className="seg">
          {TOPICS.map(([v, label]) => (
            <button key={v} type="button" aria-pressed={topic === v} onClick={() => setTopic(v)}>
              {label}
            </button>
          ))}
        </div>
      </div>
      <div className="field">
        <label className="field-label" htmlFor="contact-message">
          {PROMPT[topic]}
        </label>
        <textarea
          id="contact-message"
          className="input textarea"
          rows={6}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          onBlur={() => setTouched(true)}
          aria-invalid={touched && empty}
          aria-describedby={touched && empty ? "contact-error" : undefined}
        />
        {touched && empty && (
          <p className="error" id="contact-error">
            Write a message first.
          </p>
        )}
      </div>
      <div className="field">
        <label className="field-label" htmlFor="contact-name">
          Your name <span className="optional">(optional)</span>
        </label>
        <input id="contact-name" className="input" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} />
      </div>
      <div className="start-row">
        <button type="submit" className="btn btn-primary btn-block">
          Open in my email app
        </button>
      </div>
      <p className="muted" style={{ marginTop: 12 }}>
        {opened ? "Your email app should now be open with the message ready. Press send there. " : "Your email app opens with the message filled in, ready to send. "}
        You can also write directly to <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.
      </p>
    </form>
  );
}
