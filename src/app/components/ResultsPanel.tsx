"use client";

import { useState } from "react";
import type { CheckReport, Rule, Verdict } from "@/lib/types";
import { FindingCard } from "./FindingCard";
import { Highlighted } from "./Highlighted";
import { isIssue, VERDICT_LABEL } from "./verdicts";

type Filter = "issues" | "all" | Verdict;

const KPI_LABEL: Record<Verdict, string> = { fail: "Fail", needs_review: "Review", pass: "Pass", not_applicable: "N/A" };

/** Overall verdict, counts and the findings, with fail and needs_review shown first. */
export function ResultsPanel({ report, rulesById }: { report: CheckReport; rulesById: Map<string, Rule> }) {
  const [filter, setFilter] = useState<Filter>("issues");

  const issues = report.findings.filter(isIssue);
  const shown =
    filter === "issues" ? issues : filter === "all" ? report.findings : report.findings.filter((f) => f.verdict === filter);

  const tabs: { id: Filter; label: string }[] = [
    { id: "issues", label: `Issues (${issues.length})` },
    { id: "pass", label: `Pass (${report.counts.pass})` },
    { id: "not_applicable", label: `N/A (${report.counts.not_applicable})` },
    { id: "all", label: `All (${report.findings.length})` },
  ];

  return (
    <div className="panel results-panel">
      <div className={`verdict-banner ${report.overall}`}>
        <div className="verdict-banner-left">
          <span className={`verdict lg ${report.overall}`}>{VERDICT_LABEL[report.overall]}</span>
          <div>
            <div className="verdict-heading">
              Overall verdict: <strong>{VERDICT_LABEL[report.overall]}</strong>
            </div>
            <div className="small muted">
              Checked {report.findings.length} rules with <code>{report.model}</code>
            </div>
          </div>
        </div>
        <div className="kpi-row">
          {(Object.keys(KPI_LABEL) as Verdict[]).map((v) => (
            <button
              key={v}
              type="button"
              className={`kpi ${v} ${filter === v ? "active" : ""}`}
              onClick={() => setFilter(filter === v ? "issues" : v)}
            >
              <span className="kpi-num">{report.counts[v]}</span>
              <span className="kpi-label">{KPI_LABEL[v]}</span>
            </button>
          ))}
        </div>
      </div>

      {issues.some((f) => f.evidence.length > 0) && (
        <div className="flagged-box">
          <div className="flagged-label">Flagged wording in the ad</div>
          <p className="flagged-text">
            <Highlighted text={report.material} quotes={issues.flatMap((f) => f.evidence)} />
          </p>
        </div>
      )}

      <div className="filter-bar">
        <div className="filter-tabs" role="tablist" aria-label="Filter findings">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={filter === t.id}
              className={`tab ${filter === t.id ? "active" : ""}`}
              onClick={() => setFilter(t.id)}
            >
              {t.label}
            </button>
          ))}
        </div>
        <span className="meta-text">Most serious first</span>
      </div>

      {shown.length === 0 ? (
        <p className="small muted empty-filter">No findings in this category.</p>
      ) : (
        <div className="findings-list">
          {shown.map((f) => (
            <FindingCard key={f.ruleId} finding={f} rule={rulesById.get(f.ruleId)} />
          ))}
        </div>
      )}
    </div>
  );
}

/** Shown before the first check, so the reviewer knows what the result will contain. */
export function EmptyResults({ ruleCount }: { ruleCount?: number }) {
  const items = [
    { dot: "fail", title: "Prioritised verdicts", text: "Failures and items needing review appear first with an overall verdict." },
    { dot: "review", title: "Verified ad evidence", text: "Every quoted phrase is checked in code to confirm it appears in your ad." },
    { dot: "pass", title: "FCA citations & fixes", text: "Each finding links back to its COBS 4 or PRIN 2A rule with suggested wording fixes." },
  ];
  return (
    <div className="panel empty-state">
      <div className="empty-head">
        <h3>Ready to check compliance</h3>
        <p className="small muted">
          Click <strong>Run check</strong> above to test this copy against{" "}
          {ruleCount ? `${ruleCount} extracted FCA rules` : "the extracted FCA rules"}.
        </p>
      </div>
      <div className="empty-grid">
        {items.map((i) => (
          <div key={i.title} className="empty-item">
            <span className={`empty-dot ${i.dot}`} />
            <div>
              <strong>{i.title}</strong>
              <p className="small muted">{i.text}</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
