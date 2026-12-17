import type { ReactNode } from "react"

// Moldura simples e pública (sem login) para Termos e Privacidade
export function LegalPage({ title, updated, summary, children }: { title: string; updated: string; summary: string; children: ReactNode }) {
  return (
    <div className="min-h-screen bg-white">
    <main className="mx-auto max-w-3xl px-5 py-10 text-[15px] leading-relaxed text-neutral-800">
      <p className="text-sm font-semibold uppercase tracking-wide text-[#CC3334]">Impulsionaí Marketing</p>
      <h1 className="mt-1 text-3xl font-bold text-neutral-900">{title}</h1>
      <p className="mt-1 text-sm text-neutral-500">Última atualização: {updated}</p>
      <p className="mt-6 rounded-lg border border-neutral-200 bg-neutral-50 p-4 text-sm text-neutral-700">
        <strong>English summary.</strong> {summary}
      </p>
      <div className="mt-8 space-y-6 [&_h2]:mb-2 [&_h2]:text-xl [&_h2]:font-semibold [&_h2]:text-neutral-900 [&_li]:ml-5 [&_li]:list-disc [&_ul]:space-y-1">
        {children}
      </div>
    </main>
    </div>
  )
}
