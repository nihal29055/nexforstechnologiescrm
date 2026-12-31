import { useMemo } from "react";
import { buildReports } from "../reports";
import type { BootstrapPayload } from "../types";
import { STAGE_STYLE, initials, inr, inrShort } from "../utils";

interface Props {
  data: BootstrapPayload;
}

export default function ReportsView({ data }: Props) {
  const reports = useMemo(() => buildReports(data), [data]);
  const { summary, funnel, bySource, byCategory, monthly, team } = reports;
  const maxMonthRev = Math.max(summary.monthlyTarget || 0, ...monthly.map((m) => m.revenue), 1);
  const targetLinePct = summary.monthlyTarget > 0 ? Math.min(95, (summary.monthlyTarget / maxMonthRev) * 100) : 0;

  return (
    <div className="view-enter">
      <div className="panel">
        <div className="panel-head">
          <div>
            <h2>Executive Summary</h2>
            <p className="hint">Live analytics from your pipeline, quotations, and payments.</p>
          </div>
        </div>

        <div className="summary-strip" style={{ marginBottom: 0 }}>
          <div className="sum-box">
            <span>Win rate</span>
            <b style={{ color: "var(--green)" }}>{summary.winRate}%</b>
            <small>
              {summary.wonDeals} won &middot; {summary.lostDeals} lost
            </small>
          </div>
          <div className="sum-box">
            <span>Avg. deal size</span>
            <b>{inrShort(summary.avgDealSize)}</b>
            <small>{inrShort(summary.totalWonRevenue)} total won</small>
          </div>
          <div className="sum-box">
            <span>Collected</span>
            <b style={{ color: "var(--teal)" }}>{inrShort(summary.collected)}</b>
            <small>{inrShort(summary.outstanding)} pending</small>
          </div>
          <div className="sum-box">
            <span>Open pipeline</span>
            <b style={{ color: "var(--accent-ink)" }}>{inrShort(summary.openPipelineValue)}</b>
            <small>{summary.openLeads} active deals</small>
          </div>
        </div>
      </div>

      <div className="split-even">
        <div className="panel">
          <div className="panel-head">
            <div>
              <h2>Conversion Funnel</h2>
              <p className="hint">Leads that reached each pipeline stage</p>
            </div>
          </div>
          <div className="funnel-list">
            {funnel.map((row) => (
              <div key={row.stage} className="funnel-row">
                <span className="fl">{row.stage}</span>
                <div className="funnel-track">
                  <div
                    className="funnel-fill"
                    style={{
                      width: `${Math.max(row.count > 0 ? 8 : 0, row.pct)}%`,
                      background: STAGE_STYLE[row.stage].dot,
                    }}
                  >
                    {row.pct >= 18 ? `${row.pct}%` : ""}
                  </div>
                </div>
                <span className="funnel-val">
                  {row.count} ({row.pct}%)
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="panel">
          <div className="panel-head">
            <div>
              <h2>Monthly Revenue (Last 6 Months)</h2>
              <p className="hint">
                {summary.monthlyTarget > 0
                  ? `Closed Won revenue vs ${inrShort(summary.monthlyTarget)} target`
                  : "Closed Won revenue (set a monthly target in Settings)"}
              </p>
            </div>
          </div>
          <div className="bar-chart-scroll">
            <div className="bar-chart-inner">
              <div className="bar-chart">
                {summary.monthlyTarget > 0 && (
                  <div className="target-line" style={{ bottom: `${targetLinePct}%` }}>
                    <span>Goal {inrShort(summary.monthlyTarget)}</span>
                  </div>
                )}
                {monthly.map((m) => {
                  const hPct = Math.round((m.revenue / maxMonthRev) * 100);
                  return (
                    <div key={m.month} className="bar-col" title={`${m.label}: ${inr(m.revenue)} (${m.deals} won, ${m.newLeads} new leads)`}>
                      <span className="bar-val">{m.revenue > 0 ? inrShort(m.revenue) : ""}</span>
                      <div className="bar-rect" style={{ height: `${Math.max(m.revenue > 0 ? 6 : 2, hPct)}%`, opacity: m.revenue > 0 ? 1 : 0.25 }} />
                    </div>
                  );
                })}
              </div>
              <div className="bar-labels-row">
                {monthly.map((m) => (
                  <span key={m.month}>{m.label}</span>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="split-even">
        <div className="panel">
          <div className="panel-head">
            <div>
              <h2>Lead Sources</h2>
              <p className="hint">Conversion rate and value by acquisition channel</p>
            </div>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Source</th>
                  <th>Leads</th>
                  <th>Won</th>
                  <th>Conv.</th>
                  <th style={{ textAlign: "right" }}>Won value</th>
                </tr>
              </thead>
              <tbody>
                {bySource.length === 0 ? (
                  <tr>
                    <td colSpan={5} style={{ textAlign: "center", color: "var(--muted)" }}>
                      No data yet.
                    </td>
                  </tr>
                ) : (
                  bySource.map((s) => (
                    <tr key={s.source}>
                      <td><b>{s.source}</b></td>
                      <td>{s.leads}</td>
                      <td>{s.won}</td>
                      <td>{s.conversionRate}%</td>
                      <td style={{ textAlign: "right", fontWeight: 800 }}>{inrShort(s.wonValue)}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="panel">
          <div className="panel-head">
            <div>
              <h2>Service Categories</h2>
              <p className="hint">Pipeline and closed revenue by offering</p>
            </div>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Category</th>
                  <th>Leads</th>
                  <th>Won</th>
                  <th>Pipeline</th>
                  <th style={{ textAlign: "right" }}>Won value</th>
                </tr>
              </thead>
              <tbody>
                {byCategory.length === 0 ? (
                  <tr>
                    <td colSpan={5} style={{ textAlign: "center", color: "var(--muted)" }}>
                      No data yet.
                    </td>
                  </tr>
                ) : (
                  byCategory.map((c) => (
                    <tr key={c.cat}>
                      <td><b>{c.cat === "Social" ? "Social Media" : c.cat}</b></td>
                      <td>{c.leads}</td>
                      <td>{c.won}</td>
                      <td>{inrShort(c.pipelineValue)}</td>
                      <td style={{ textAlign: "right", fontWeight: 800 }}>{inrShort(c.wonValue)}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <div className="panel">
        <div className="panel-head">
          <div>
            <h2>Team Performance</h2>
            <p className="hint">Assigned pipeline and closed revenue by salesperson</p>
          </div>
        </div>
        <div className="cards-grid">
          {team.map((t) => (
            <div key={t.userId} className="team-card">
              <span className="avatar" style={{ background: t.avatarColor }}>
                {initials(t.name)}
              </span>
              <div className="team-info">
                <b>{t.name}</b>
                <span>
                  {t.leads} leads &middot; {t.openDeals} open &middot; {t.wonDeals} won
                </span>
              </div>
              <div className="team-rev">
                <b style={{ color: "var(--green)" }}>{inrShort(t.wonValue)}</b>
                <span>Pipe: {inrShort(t.pipelineValue)}</span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
