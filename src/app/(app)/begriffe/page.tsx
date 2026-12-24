"use client";

import { useRouter } from "next/navigation";
import { Card } from "@/ui/bits";
import { Glossary } from "@/ui/Glossary";
import { PageHeader, Shell } from "@/ui/Shell";

export default function BegriffePage() {
  const router = useRouter();
  return (
    <Shell>
      <PageHeader
        title="Dart-Begriffe"
        sub={
          <button type="button" onClick={() => router.back()} className="inline-flex min-h-[28px] items-center uppercase">
            ‹ Zurück
          </button>
        }
      />
      <div className="page safe-x mx-auto w-full max-w-[700px] pb-10">
        <Card className="p-4">
          <Glossary />
        </Card>
      </div>
    </Shell>
  );
}
