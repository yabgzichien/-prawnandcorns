"use client";

import Link from "next/link";
import { useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { ArrowRight, Building2, Check, Download, Mail, Sparkles, Zap } from "lucide-react";
import { CAMPUS_EXPENSES, type CampusExpense } from "@/lib/data/life";
import { downloadBytes } from "@/lib/finance/download";
import { KIND_LABEL, fileNameFor } from "@/lib/finance/ledger";
import { documentPdf, statementPdf } from "@/lib/finance/pdf";
import { useLedger } from "@/lib/finance/useLedger";
import { dateShort, relative } from "@/lib/time";
import { useApp } from "@/lib/state";
import { useCampus } from "@/lib/sync/CampusProvider";
import { Item, PageHeader, Pill, Ring, Segmented, Stagger } from "@/components/ui/kit";

const money = (n: number, currency = "RM") => `${currency} ${n.toLocaleString("en-MY", { minimumFractionDigits: 2 })}`;

type ExpenseFilter = "all" | CampusExpense["category"];

export function FinanceView() {
  const { openAgent } = useApp();
  const { data, connections } = useCampus();
  const ledger = useLedger(Boolean(connections.finance));
  const reduce = useReducedMotion();
  const [expenseFilter, setExpenseFilter] = useState<ExpenseFilter>("all");
  const FINANCE = data.fees;
  const next = FINANCE.dues.find((d) => d.status === "upcoming");
  const outstanding = FINANCE.tuitionTotal - FINANCE.paid;
  const rentalDue = CAMPUS_EXPENSES.filter((e) => e.category === "rental" && e.status !== "paid").reduce((s, e) => s + e.amount, 0);
  const electricityDue = CAMPUS_EXPENSES.filter((e) => e.category === "electricity" && e.status !== "paid").reduce((s, e) => s + e.amount, 0);
  const visibleExpenses = expenseFilter === "all" ? CAMPUS_EXPENSES : CAMPUS_EXPENSES.filter((e) => e.category === expenseFilter);
  return (
    <div>
      <PageHeader eyebrow="Semester 1" title="Finance" />
      <Stagger className="space-y-6">
        <Item>
          <section className="card grid min-w-0 grid-cols-1 gap-6 p-6 sm:grid-cols-[auto_minmax(0,1fr)_auto] sm:items-center">
            <Ring value={FINANCE.paid / FINANCE.tuitionTotal} size={104} stroke={11} tone="var(--green)">
              <span className="text-center leading-tight"><span className="tnum block text-[1.4rem] font-bold tracking-[-0.03em]">{Math.round((FINANCE.paid / FINANCE.tuitionTotal) * 100)}%</span><span className="t-caption">paid</span></span>
            </Ring>
            <div className="min-w-0">
              <p className="t-eyebrow">Tuition outstanding</p>
              <p className="tnum t-display mt-1 break-words !text-[clamp(1.25rem,6vw,2.6rem)] sm:!text-[2.6rem]">{money(outstanding, FINANCE.currency)}</p>
              <p className="t-sub mt-1">{next ? <>Next instalment due <strong className="text-label">{dateShort(new Date(next.due))}</strong>, {relative(new Date(next.due))}</> : "No instalment has been posted yet."}</p>
            </div>
            <div className="flex flex-col gap-2">
              <Link href="/mail?dept=finance&need=my%20second%20tuition%20instalment" className="press btn btn-primary"><Mail size={17} /> Email Finance</Link>
              <button onClick={() => openAgent("How much do I owe?")} className="press btn btn-plain"><Sparkles size={16} /> Ask Compass</button>
            </div>
          </section>
        </Item>

        <Item>
          <h2 className="t-headline mb-3 px-1">Payment schedule</h2>
          <ol className="card divide-y divide-sep overflow-hidden">
            {FINANCE.dues.map((d) => (
              <li key={d.id} className="flex items-center gap-4 px-5 py-4">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full" style={{ background: d.status === "paid" ? "var(--green-soft)" : d.status === "upcoming" ? "var(--orange-soft)" : "var(--surface-3)", color: d.status === "paid" ? "var(--green)" : d.status === "upcoming" ? "var(--orange)" : "var(--label-3)" }}>
                  {d.status === "paid" ? <Check size={18} strokeWidth={3} /> : <ArrowRight size={17} />}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="font-semibold tracking-[-0.01em]">{d.label}</p>
                  <p className="t-caption">{d.status === "paid" ? `Paid ${dateShort(new Date(d.paidOn!))}` : `Due ${dateShort(new Date(d.due))}, ${relative(new Date(d.due))}`}</p>
                </div>
                <p className="tnum text-[1.05rem] font-semibold">{money(d.amount, FINANCE.currency)}</p>
                <Pill tone={d.status === "paid" ? "green" : d.status === "upcoming" ? "orange" : "purple"} className="hidden sm:inline-flex">{d.status === "paid" ? "Paid" : d.status === "upcoming" ? "Next" : "Later"}</Pill>
              </li>
            ))}
            {FINANCE.dues.length === 0 && <li className="px-5 py-4 t-sub">Nothing is listed yet.</li>}
          </ol>
        </Item>

        <Item>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 px-1">
            <h2 className="t-headline">Dormitory and electricity</h2>
            <Segmented
              label="Expense category"
              value={expenseFilter}
              onChange={setExpenseFilter}
              options={[
                { value: "all", label: "All" },
                { value: "rental", label: "Rental" },
                { value: "electricity", label: "Electricity" },
              ]}
            />
          </div>
          <div className="mb-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="card flex items-center justify-between gap-3 px-5 py-4">
              <div className="min-w-0">
                <p className="t-eyebrow">Dormitory rental due</p>
                <p className="tnum mt-1 text-[1.25rem] font-bold tracking-[-0.02em]">{money(rentalDue, FINANCE.currency)}</p>
              </div>
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full" style={{ background: "var(--blue-soft)", color: "var(--blue)" }}>
                <Building2 size={18} aria-hidden="true" />
              </span>
            </div>
            <div className="card flex items-center justify-between gap-3 px-5 py-4">
              <div className="min-w-0">
                <p className="t-eyebrow">Electricity due</p>
                <p className="tnum mt-1 text-[1.25rem] font-bold tracking-[-0.02em]">{money(electricityDue, FINANCE.currency)}</p>
              </div>
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full" style={{ background: "var(--orange-soft)", color: "var(--orange)" }}>
                <Zap size={18} aria-hidden="true" />
              </span>
            </div>
          </div>
          <ul className="card divide-y divide-sep overflow-hidden" aria-label="Dormitory and electricity expenses">
            <AnimatePresence initial={false} mode="popLayout">
              {visibleExpenses.map((e) => (
                <motion.li
                  key={e.id}
                  layout={!reduce}
                  initial={reduce ? false : { opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={reduce ? { opacity: 0 } : { opacity: 0, y: -6 }}
                  transition={{ type: "spring", bounce: 0, duration: 0.25 }}
                  className="flex flex-wrap items-center gap-4 px-5 py-4"
                >
                  <span
                    className="grid h-9 w-9 shrink-0 place-items-center rounded-full"
                    style={{
                      background: e.status === "paid" ? "var(--green-soft)" : e.category === "rental" ? "var(--blue-soft)" : "var(--orange-soft)",
                      color: e.status === "paid" ? "var(--green)" : e.category === "rental" ? "var(--blue)" : "var(--orange)",
                    }}
                  >
                    {e.category === "rental" ? <Building2 size={17} aria-hidden="true" /> : <Zap size={17} aria-hidden="true" />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold tracking-[-0.01em]">{e.title}</p>
                    <p className="t-caption">{e.detail}</p>
                    <p className="t-caption">{e.status === "paid" ? `Paid ${dateShort(new Date(e.paidOn!))}` : `Due ${dateShort(new Date(e.due))}, ${relative(new Date(e.due))}`}</p>
                  </div>
                  <p className="tnum text-[1.05rem] font-semibold">{money(e.amount, FINANCE.currency)}</p>
                  <Pill tone={e.status === "paid" ? "green" : "orange"} className="hidden sm:inline-flex">{e.status === "paid" ? "Paid" : "Due"}</Pill>
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>
          <p className="t-caption mt-3 px-1">Fictional demo figures. Dormitory rental and Smart One-Card electricity charges are tracked separately from tuition.</p>
        </Item>

        {connections.finance && (
          <Item>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 px-1">
              <h2 className="t-headline">Invoices and receipts</h2>
              <button type="button" disabled={ledger.entries.length === 0} onClick={() => downloadBytes("account-statement.pdf", statementPdf(ledger.entries))} className="press btn btn-sm btn-tint disabled:opacity-40"><Download size={14} /> Account statement</button>
            </div>
            <ul className="card divide-y divide-sep overflow-hidden" aria-label="Invoices and receipts">
              {!ledger.ready && <li className="px-5 py-4 t-sub" role="status">Loading your documents.</li>}
              {ledger.error && <li className="px-5 py-4 text-[0.88rem] text-orange" role="alert">{ledger.error} Try again in a moment.</li>}
              {[...ledger.entries].reverse().map((e) => (
                <li key={e.id} className="flex flex-wrap items-center gap-3 px-5 py-3.5">
                  <div className="min-w-0 flex-1"><p className="font-semibold tracking-[-0.01em]">{KIND_LABEL[e.kind]} {e.id}</p><p className="t-caption break-words">{e.description}{e.kind === "invoice" && e.status === "Unpaid" ? ", unpaid" : ""}</p></div>
                  <p className="tnum font-semibold">{money(e.kind === "invoice" ? e.debit : e.credit, FINANCE.currency)}</p>
                  <button type="button" onClick={() => downloadBytes(fileNameFor(e), documentPdf(e, ledger.entries.find((x) => x.id === e.relatedDoc)))} aria-label={`Download ${KIND_LABEL[e.kind].toLowerCase()} ${e.id} as PDF`} className="press btn btn-sm btn-plain"><Download size={14} /> PDF</button>
                </li>
              ))}
            </ul>
            <p className="t-caption mt-3 px-1">Or ask Compass: &ldquo;Find my tuition invoice and download it&rdquo;. Files are made on this device and are fictional.</p>
          </Item>
        )}

        <Item>
          <h2 className="t-headline mb-3 px-1">Payment history</h2>
          <ul className="card divide-y divide-sep overflow-hidden">
            {FINANCE.history.length === 0 && <li className="px-5 py-4 t-sub">No payments are listed yet.</li>}
            {FINANCE.history.map((p) => (
              <li key={p.id} className="flex items-center gap-4 px-5 py-4">
                <div className="min-w-0 flex-1"><p className="font-semibold tracking-[-0.01em]">{p.label}</p><p className="t-caption">{p.date}, {p.method}</p></div>
                <p className="tnum font-semibold text-green">{money(p.amount, FINANCE.currency)}</p>
              </li>
            ))}
          </ul>
          <p className="t-caption mt-3 px-1">Need an extension, receipt or refund? The Finance Office decides. Compass can draft the email for you to send.</p>
        </Item>
      </Stagger>
    </div>
  );
}
