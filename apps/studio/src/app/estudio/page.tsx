import type { Metadata } from "next";
import { StudioDemoScreen } from "@/features/studio-demo";
import esDict from "@/i18n/locales/es.json";

const { title, description } = esDict.studioDemo.meta;

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: "/estudio" },
};

export default function StudioDemoPage() {
  return <StudioDemoScreen />;
}
