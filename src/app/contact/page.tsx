import type { Metadata } from "next";
import { pageOg } from "@/lib/site";
import { SiteFooter, SiteHeader } from "@/components/SiteHeader";
import { ContactForm } from "@/components/ContactForm";

export const metadata: Metadata = {
  title: "Contact",
  description: "Suggest a feature, ask a question or report a problem with Amblyotetris, the red/cyan glasses Tetris game.",
  alternates: { canonical: "/contact/" },
  openGraph: pageOg("/contact/", "Contact | Amblyotetris", "Suggest a feature, ask a question or report a problem with Amblyotetris, the red/cyan glasses Tetris game."),
};

export default function Contact() {
  return (
    <>
      <SiteHeader />
      <main className="wrap doc">
        <div className="contact-layout">
          <header className="doc-head">
            <h1>Contact</h1>
            <p className="section-lede">
              Suggest a feature, ask a question or tell me what is not working. I read every message.
            </p>
          </header>
          <ContactForm />
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
