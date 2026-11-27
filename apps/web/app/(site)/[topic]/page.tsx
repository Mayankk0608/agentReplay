import type { Metadata } from "next";
import { ArrowUpRight } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getTopic, topics } from "../../_lib/catalog";
import { publicMetadata } from "../../_lib/metadata";

type Props = { params: Promise<{ topic: string }> };
export const dynamicParams = false;

export function generateStaticParams() {
  return Object.keys(topics).map((topic) => ({ topic }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { topic } = await params;
  const content = getTopic(topic);
  return content
    ? publicMetadata(content.title, content.description, `/${topic}`)
    : {};
}

export default async function TopicPage({ params }: Props) {
  const content = getTopic((await params).topic);
  if (!content) notFound();

  return (
    <main id="main-content" tabIndex={-1} className="site-width topic-page">
      <header className="inner-hero">
        <h1>{content.title}</h1>
        <p>{content.description}</p>
        <Link className="text-link" href={content.action.href}>
          {content.action.label} <ArrowUpRight size={16} aria-hidden="true" />
        </Link>
      </header>
      <div className="topic-sections">
        {content.sections.map((section) => (
          <section key={section.id} id={section.id}>
            <h2>{section.title}</h2>
            <p>{section.body}</p>
          </section>
        ))}
      </div>
    </main>
  );
}
