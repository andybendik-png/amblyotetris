import type { Metadata } from "next";
import { SiteFooter, SiteHeader } from "@/components/SiteHeader";
import { ContactForm } from "@/components/ContactForm";

export const metadata: Metadata = {
  title: "Contact | Amblyotetris",
  description: "Suggest a feature, ask a question or report a problem with Amblyotetris.",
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
