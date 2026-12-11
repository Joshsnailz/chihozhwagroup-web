import { ChatWidget } from "@/components/chat/chat-widget";
import { HELP_TOPICS, SECTIONS } from "@/components/help/content";
import { AskButton } from "@/components/help/ask-button";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "About Chihozhwa Group",
  description:
    "Mobile plans, broadband, roaming, devices and help from Chihozhwa Group.",
};

export default function HelpPage() {
  return (
    <>
      <section className="border-b border-gray-100 bg-gradient-to-b from-brand-50/70 to-white">
        <div className="mx-auto max-w-6xl px-5 py-16 sm:py-20">
          <p className="text-sm font-medium text-brand-600">Help and support</p>
          <h1 className="mt-3 max-w-2xl text-3xl font-semibold tracking-tight text-gray-900 sm:text-4xl">
            About Chihozhwa Group
          </h1>
          <p className="mt-4 max-w-2xl text-base leading-relaxed text-gray-600 sm:text-lg">
            We keep people across the UK connected, with mobile plans, fibre
            broadband and the devices to go with them. If you need a hand,
            our support chat is open day and night: ask about your bill,
            roaming, a fault or a change to your account.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <AskButton variant="primary">Chat with us</AskButton>
            <a
              href="#topics"
              className="inline-flex h-11 items-center rounded-xl border border-gray-300 bg-white px-5 text-sm font-medium text-gray-700 hover:bg-gray-50"
            >
              Browse help topics
            </a>
          </div>
        </div>
      </section>

      {SECTIONS.map((section, index) => (
        <section
          key={section.id}
          id={section.id}
          aria-labelledby={`${section.id}-title`}
          className={index % 2 === 1 ? "scroll-mt-16 bg-gray-50" : "scroll-mt-16"}
        >
          <div className="mx-auto grid max-w-6xl gap-10 px-5 py-14 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
            <div>
              <p className="text-sm font-medium text-brand-600">{section.eyebrow}</p>
              <h2 id={`${section.id}-title`} className="mt-2 text-2xl font-semibold tracking-tight text-gray-900">
                {section.title}
              </h2>
              <p className="mt-3 leading-relaxed text-gray-600">{section.intro}</p>
            </div>
            <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-3">
              {section.points.map((point) => (
                <li key={point.title} className="rounded-2xl border border-gray-200 bg-white p-5">
                  <h3 className="font-medium text-gray-900">{point.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-gray-600">{point.body}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>
      ))}

      <section id="topics" aria-labelledby="topics-title" className="scroll-mt-16 border-t border-gray-100">
        <div className="mx-auto max-w-6xl px-5 py-14">
          <p className="text-sm font-medium text-brand-600">Help topics</p>
          <h2 id="topics-title" className="mt-2 text-2xl font-semibold tracking-tight text-gray-900">
            What can we help with?
          </h2>
          <p className="mt-3 max-w-2xl text-gray-600">
            Pick a topic to start a chat about it. For anything to do with
            your account, we&apos;ll check a few details first to make sure
            it&apos;s you.
          </p>
          <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {HELP_TOPICS.map((topic) => (
              <li key={topic.title}>
                <AskButton
                  prompt={topic.prompt}
                  className="group block h-full w-full rounded-2xl border border-gray-200 bg-white p-5 text-start transition hover:border-brand-300 hover:shadow-theme-sm"
                >
                  <span className="block font-medium text-gray-900 group-hover:text-brand-600">
                    {topic.title}
                  </span>
                  <span className="mt-2 block text-sm text-gray-600">{topic.body}</span>
                  <span className="mt-4 inline-block text-sm font-medium text-brand-600">
                    Ask in chat →
                  </span>
                </AskButton>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <ChatWidget />
    </>
  );
}
