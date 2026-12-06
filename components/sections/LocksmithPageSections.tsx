import { useState, type ReactNode } from "react";
import { CheckCircle, ChevronRight } from "lucide-react";
import { Link } from "wouter";
import PhotoCollage from "@/components/sections/PhotoCollage";

export function LocksmithPhotos({ label }: { label: string }) {
  return (
    <section aria-label={label} className="bg-[#171C22] px-4 pb-8 pt-16 lg:pb-10 lg:pt-24" data-testid="section-photo-collage">
      <div className="mx-auto lg:w-[70%]">
        <PhotoCollage />
      </div>
    </section>
  );
}

export function LocksmithActionCard({
  testId, title, description, children,
}: { testId: string; title: string; description: string; children: ReactNode }) {
  return (
    <section className="py-12 px-4 bg-[#F4F6F8]" data-testid={testId}>
      <div className="max-w-2xl mx-auto">
        <div className="bg-[#171C22] rounded-xl p-7 sm:p-9 text-center">
          <h2 className="text-2xl font-bold text-white mb-3">{title}</h2>
          <p className="text-white/65 text-sm leading-relaxed mb-7 max-w-md mx-auto">{description}</p>
          {children}
        </div>
      </div>
    </section>
  );
}

export function LocksmithServicePrompt({
  testId, title, description, href, label,
}: { testId: string; title: string; description: string; href: string; label: string }) {
  return (
    <LocksmithActionCard testId={testId} title={title} description={description}>
      <Link href={href} className="inline-flex items-center justify-center gap-2 px-7 py-4 bg-[#1677FF] text-[#171C22] font-bold text-base rounded hover:bg-[#0D63DA] transition-colors min-h-[52px]">
        {label} <ChevronRight size={16} aria-hidden="true" />
      </Link>
    </LocksmithActionCard>
  );
}

export function LocksmithSteps({
  title, steps, note,
}: { title: string; steps: { title: string; desc?: string }[]; note: string }) {
  return (
    <section className="py-12 px-4 bg-[#F4F6F8]" data-testid="section-how-it-works">
      <div className="max-w-4xl mx-auto">
        <h2 className="text-2xl md:text-3xl font-bold text-[#171C22] mb-8">{title}</h2>
        <ol className="grid grid-cols-1 sm:grid-cols-3 gap-6 mb-6">
          {steps.map((step, index) => (
            <li key={step.title} className="flex flex-col" data-testid={`step-${index + 1}`}>
              <div aria-hidden="true" className="w-10 h-10 rounded-full bg-[#171C22] text-white flex items-center justify-center font-bold text-base mb-3 shrink-0">
                {index + 1}
              </div>
              <h3 className="font-bold text-[#171C22] mb-1.5">{step.title}</h3>
              {step.desc && <p className="text-sm text-[#171C22]/65 leading-relaxed">{step.desc}</p>}
            </li>
          ))}
        </ol>
        <p className="text-xs text-[#171C22]/50 border-l-2 border-[#1677FF] pl-3 max-w-2xl">{note}</p>
      </div>
    </section>
  );
}

export function LocksmithBenefits({ benefits }: { benefits: string[] }) {
  return (
    <section className="py-12 px-4 bg-[#F4F6F8]" data-testid="section-why-choose-us">
      <div className="max-w-3xl mx-auto">
        <h2 className="text-2xl md:text-3xl font-bold text-[#171C22] mb-6">Why Choose Mish Auto Locksmiths?</h2>
        <ul className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {benefits.map(benefit => (
            <li key={benefit} className="flex items-center gap-3">
              <CheckCircle size={17} aria-hidden="true" className="text-[#1677FF] shrink-0" />
              <p className="text-sm font-medium text-[#171C22]">{benefit}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

type Question = { q: string; a: string };

function FaqItem({ q, a }: Question) {
  const [open, setOpen] = useState(false);
  return (
    <div className="border-b border-[#171C22]/15">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className="w-full text-left py-4 flex items-center justify-between gap-4 font-medium text-[#171C22] hover:text-[#171C22]/70 transition-colors min-h-[56px]"
        aria-expanded={open}
        data-testid={`faq-toggle-${q.substring(0, 20).replace(/\s/g, "-").toLowerCase()}`}
      >
        <span>{q}</span>
        <ChevronRight size={18} aria-hidden="true" className={`shrink-0 text-[#171C22]/40 transition-transform ${open ? "rotate-90" : ""}`} />
      </button>
      {open && <p className="pb-4 text-sm text-[#171C22]/70 leading-relaxed">{a}</p>}
    </div>
  );
}

export function LocksmithFaqs({
  questions, title = "Common Questions", testId = "section-faq-preview",
}: { questions: Question[]; title?: string; testId?: string }) {
  return (
    <section className="py-12 px-4 bg-white" data-testid={testId}>
      <div className="max-w-3xl mx-auto">
        <h2 className="text-2xl md:text-3xl font-bold text-[#171C22] mb-6">{title}</h2>
        <div className="divide-y divide-[#171C22]/15">
          {questions.map(faq => <FaqItem key={faq.q} {...faq} />)}
        </div>
        <div className="mt-6">
          <Link
            href="/faqs"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#171C22] border border-[#171C22]/20 rounded px-5 py-2.5 hover:border-[#171C22]/50 transition-colors min-h-[44px]"
            data-testid="link-all-faqs"
          >
            See All FAQs <ChevronRight size={15} aria-hidden="true" />
          </Link>
        </div>
      </div>
    </section>
  );
}
