import type { ReactNode } from "react";
import { ChevronRight } from "lucide-react";
import { Link } from "wouter";
import { siteContent } from "@/content/siteContent";

export default function ServiceCoverageSection({ title, description, children, onAreasClick }: {
  title: string;
  description: string;
  children: ReactNode;
  onAreasClick?: () => void;
}) {
  return (
    <section className="py-12 px-4 bg-white" data-testid="section-coverage">
      <div className="max-w-4xl mx-auto">
        <h2 className="text-2xl md:text-3xl font-bold text-[#171C22] mb-3">{title}</h2>
        <p className="text-[#171C22]/65 mb-6 text-sm leading-relaxed max-w-xl">{description}</p>
        <p className="text-xs font-semibold uppercase tracking-wider text-[#171C22]/40 mb-3">Some of the areas we cover</p>
        <div className="flex flex-wrap gap-2 mb-4">
          {siteContent.business.coverageAreas.map(area => (
            <span
              key={area}
              className="px-3 py-1.5 bg-[#F4F6F8] border border-[#171C22]/15 rounded text-sm text-[#171C22] font-medium"
              data-testid={`area-tag-${area.replace(/\s/g, "-").toLowerCase()}`}
            >
              {area}
            </span>
          ))}
        </div>
        {children}
        <Link
          href="/areas-we-cover"
          onClick={onAreasClick}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#171C22] border border-[#171C22]/20 rounded px-5 py-2.5 hover:border-[#171C22]/50 transition-colors min-h-[44px]"
          data-testid="link-areas"
        >
          See Areas We Cover <ChevronRight size={15} />
        </Link>
      </div>
    </section>
  );
}
