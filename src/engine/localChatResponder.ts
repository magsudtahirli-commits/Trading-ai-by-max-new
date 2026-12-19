import { ScreenerRow } from '../types/market';
import { LiveMarketPulse, LiveNewsFeedResult } from './liveNewsFeed';
import { LiveWholeMarketMovers } from './wholeMarketFeed';
import { StockUniverseItem, WholeMarketStats } from './universe';

export interface LocalDeskInput {
  userQuestion: string;
  etLabel: string;
  marketSession: string;
  contextObject?: any | null;
  comparisonPeers?: any[];
  fundamentals?: {
    symbol: string;
    companyName?: string;
    overallScore?: number;
    classification?: string;
    verdict?: string;
    dataCompletenessPct?: number;
    latestReportingPeriod?: string;
    categories?: Array<{ label: string; score: number; maxScore: number; summary?: string }>;
    metrics?: Array<{ label: string; value: string; period?: string }>;
  } | null;
  tickerNews?: Array<{
    title: string;
    publisher?: string;
    publishedAtEt?: string;
    ageLabel?: string;
    sentiment?: string;
    catalystType?: string;
    url?: string;
  }>;
  screenedSetups?: ScreenerRow[];
  nearMissSetups?: ScreenerRow[];
  screenerCoverage?: {
    analyzedCount: number;
    candidatePoolCount: number;
    totalMatchesReturned: number;
  } | null;
  shouldRunScreener?: boolean;
  marketPulse?: LiveMarketPulse | null;
  liveNewsFeed?: LiveNewsFeedResult | null;
  liveMovers?: LiveWholeMarketMovers | null;
  marketStats?: WholeMarketStats | null;
  queryMatches?: StockUniverseItem[];
  matchingUniverseCount?: number;
  wantsLiveNews?: boolean;
  wantsMovers?: boolean;
  wantsOverview?: boolean;
  holdDaysLabel?: string;
}

function fmtPrice(v: number | null | undefined): string {
  if (typeof v !== 'number' || !Number.isFinite(v)) return '—';
  const abs = Math.abs(v);
  if (abs >= 1000) return `$${v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  if (abs >= 1) return `$${v.toFixed(2)}`;
  if (abs >= 0.01) return `$${v.toFixed(4)}`;
  return `$${v.toFixed(6)}`;
}

function fmtSignedPct(v: number | null | undefined, digits = 2): string {
  if (typeof v !== 'number' || !Number.isFinite(v)) return '—';
  return `${v > 0 ? '+' : ''}${v.toFixed(digits)}%`;
}

function fmtBestTargetCell(row: ScreenerRow): string {
  const isBuy = row.Signal.includes('BUY');
  const isSell = row.Signal.includes('SELL');
  if (!isBuy && !isSell) return '—';
  const base = Math.abs(row.ProjectedPricePct ?? row.ExpectedMovePct ?? 0);
  const potMax = typeof row.PotentialMaxMovePct === 'number' && Number.isFinite(row.PotentialMaxMovePct) ? Math.abs(row.PotentialMaxMovePct) : 0;
  const tp1 = typeof row.TPPct === 'number' && Number.isFinite(row.TPPct) ? Math.abs(row.TPPct) : 0;
  const tp2 = typeof row.TP2Pct === 'number' && Number.isFinite(row.TP2Pct) ? Math.abs(row.TP2Pct) : 0;
  const best = Math.max(potMax, tp1, tp2);
  if (best <= 0.05) return '—';
  const sign = isBuy ? '+' : '-';
  const label = best === tp2 && tp2 > 0 ? 'TP2' : best === tp1 && tp1 > 0 ? 'TP1' : 'Max';
  if (best <= base + 0.05) return `${label} ${sign}${best.toFixed(1)}%`;
  return `${label} ${sign}${best.toFixed(1)}%`;
}

function fmtCompactNum(v: number | null | undefined): string {
  if (typeof v !== 'number' || !Number.isFinite(v) || v <= 0) return '—';
  if (v >= 1e9) return `${(v / 1e9).toFixed(2)}B`;
  if (v >= 1e6) return `${(v / 1e6).toFixed(2)}M`;
  if (v >= 1e3) return `${(v / 1e3).toFixed(1)}K`;
  return String(Math.round(v));
}

function formatPulseSection(pulse: LiveMarketPulse | null | undefined): string {
  if (!pulse || pulse.indices.length === 0) return '';
  const items = pulse.indices.slice(0, 6).map((idx) => {
    const px = idx.price !== null ? idx.price.toFixed(2) : '—';
    const chg = idx.changePct !== null ? fmtSignedPct(idx.changePct, 2) : '—';
    return `**${idx.label || idx.symbol}** ${px} (${chg})`;
  });
  return `**Live Market Pulse** (${pulse.marketSession.replace(/_/g, ' ')} · ${pulse.fetchedAtEt})\n${items.join(' · ')}`;
}

function formatHeadlinesSection(feed: LiveNewsFeedResult | null | undefined, limit = 8): string {
  if (!feed || feed.headlines.length === 0) return '';
  const lines = feed.headlines.slice(0, limit).map((h) => {
    const cleanTitle = h.title.replace(/\|/g, '-').trim();
    const titlePart = h.link ? `[${cleanTitle}](${h.link})` : cleanTitle;
    const meta = [h.publisher, h.ageLabel || h.publishedAtEt].filter(Boolean).join(' · ');
    return `- ${titlePart}${meta ? ` _(${meta})_` : ''}`;
  });
  const topicLabel = feed.topicQuery ? ` — ${feed.topicQuery}` : '';
  return `### Live Public Headlines${topicLabel}\n${lines.join('\n')}`;
}

function formatScreenerTable(
  exact: ScreenerRow[],
  nearMiss: ScreenerRow[],
  coverage: LocalDeskInput['screenerCoverage'],
  holdDaysLabel?: string
): string {
  const combined: Array<{ row: ScreenerRow; isExact: boolean }> = [];
  const seen = new Set<string>();
  for (const r of exact) {
    const key = r.Ticker.toUpperCase();
    if (!seen.has(key)) {
      seen.add(key);
      combined.push({ row: r, isExact: true });
    }
  }
  if (combined.length < 30 && nearMiss.length > 0) {
    for (const r of nearMiss) {
      if (combined.length >= 30) break;
      const key = r.Ticker.toUpperCase();
      if (!seen.has(key)) {
        seen.add(key);
        combined.push({ row: r, isExact: false });
      }
    }
  }

  const covLine = coverage
    ? `Scanned **${coverage.analyzedCount.toLocaleString()}** of **${coverage.candidatePoolCount.toLocaleString()}** US candidates${holdDaysLabel ? ` · ${holdDaysLabel}` : ''} · **${exact.length}** exact match(es)${combined.length > exact.length ? ` (+${combined.length - exact.length} closest)` : ''}.`
    : `**${exact.length}** exact match(es)${combined.length > exact.length ? ` (+${combined.length - exact.length} closest)` : ''}.`;

  if (combined.length === 0) {
    return `### Live Screener Results\n${covLine}\nNo qualifying setups were returned in this pass, sir. Try asking for a **"deeper scan"** or widening your price/gain target.`;
  }

  const header =
    '| Ticker | Signal | Price | Conf / Grade | Proj. Move | Target Upside | R:R | Win Rate |\n' +
    '| --- | --- | ---: | :---: | ---: | ---: | ---: | ---: |';
  const rows = combined.slice(0, 40).map(({ row }) => {
    const proj = row.ProjectedPricePct ?? row.ExpectedMovePct ?? null;
    const projStr = typeof proj === 'number' && Number.isFinite(proj) ? fmtSignedPct(proj, 2) : '—';
    const targetStr = fmtBestTargetCell(row);
    const rrStr = typeof row.RiskReward === 'number' && Number.isFinite(row.RiskReward) ? `${row.RiskReward.toFixed(2)}:1` : '—';
    const wrStr = typeof row.WinRate === 'number' && Number.isFinite(row.WinRate) ? `${Math.round(row.WinRate)}%` : '—';
    return `| **${row.Ticker}** | ${row.Signal} | ${fmtPrice(row.Price)} | ${row.Confidence}% (${row.Grade}) | ${projStr} | ${targetStr} | ${rrStr} | ${wrStr} |`;
  });

  return `### Live Screener Results\n${covLine}\n\n${header}\n${rows.join('\n')}`;
}

function formatComparisonSection(peers: any[]): string {
  if (!peers || peers.length === 0) return '';
  const header =
    '| Ticker | Price | Signal | Conf / Grade | Proj. Move | Target | R:R | Win Rate |\n' +
    '| --- | ---: | --- | :---: | ---: | ---: | ---: | ---: |';
  const rows = peers.map((p) => {
    const proj = typeof p.projectedPricePct === 'number' ? fmtSignedPct(p.projectedPricePct, 2) : '—';
    const target = typeof p.potentialMaxMovePct === 'number' ? `Max +${Math.abs(p.potentialMaxMovePct).toFixed(1)}%` : fmtPrice(p.takeProfit);
    const rr = typeof p.riskReward === 'number' ? `${p.riskReward.toFixed(2)}:1` : '—';
    const wr = typeof p.winRate === 'number' ? `${Math.round(p.winRate)}%` : '—';
    return `| **${p.symbol}** | ${fmtPrice(p.price)} | ${p.signal} | ${p.confidence}% (${p.grade}) | ${proj} | ${target} | ${rr} | ${wr} |`;
  });
  const sorted = [...peers].sort((a, b) => (b.score ?? 0) - (a.score ?? 0) || (b.confidence ?? 0) - (a.confidence ?? 0));
  const leader = sorted[0];
  const verdict = leader
    ? `\n**Desk Leader:** **${leader.symbol}** leads this comparison on conviction (**${leader.signal}**, ${leader.confidence}% confidence, Grade ${leader.grade}).`
    : '';
  return `### Side-by-Side Comparison\n${header}\n${rows.join('\n')}${verdict}`;
}

function formatSingleTickerSection(
  ctx: any,
  fundamentals?: LocalDeskInput['fundamentals'],
  tickerNews?: LocalDeskInput['tickerNews']
): string {
  const parts: string[] = [];
  const sym = ctx.symbol || 'Ticker';
  const name = ctx.name && ctx.name !== sym ? ` (${ctx.name})` : '';
  const headerMeta = [
    ctx.timeframe ? `${ctx.timeframe}` : null,
    typeof ctx.holdDays === 'number' ? (ctx.holdDays === 0 ? 'Same Day' : `${ctx.holdDays}d hold`) : null,
    ctx.asOfLabel ? `as of ${ctx.asOfLabel}` : 'Live',
  ]
    .filter(Boolean)
    .join(' · ');

  parts.push(`### ${sym}${name} — Desk Readout\n_${headerMeta}_`);

  const entryStr =
    ctx.entryZone && typeof ctx.entryZone.low === 'number' && typeof ctx.entryZone.high === 'number'
      ? `${fmtPrice(ctx.entryZone.low)} – ${fmtPrice(ctx.entryZone.high)}`
      : '—';
  const projVal = ctx.probabilities?.projectedPricePct ?? ctx.probabilities?.expectedMovePct ?? null;
  const potMax = ctx.probabilities?.potentialMaxMovePct ?? null;
  const winRate = ctx.backtest?.winRate;
  const tradesCount = ctx.backtest?.tradesCount;
  const isBuy = String(ctx.signal || '').includes('BUY');
  const targetSign = isBuy ? '+' : '-';

  parts.push(
    [
      `| Metric | Reading |`,
      `| --- | --- |`,
      `| **Price** | ${fmtPrice(ctx.price)} |`,
      `| **Signal** | **${ctx.signal}** (Score ${ctx.score >= 0 ? '+' : ''}${ctx.score}) |`,
      `| **Confidence / Grade** | ${ctx.confidence}% · Grade **${ctx.grade}** |`,
      `| **Regime / HTF Bias** | ${ctx.detailedRegime || ctx.regime || '—'} · HTF ${ctx.htfBias || '—'} |`,
      `| **Momentum** | RSI ${typeof ctx.rsi === 'number' ? ctx.rsi.toFixed(1) : '—'} · ADX ${typeof ctx.adx === 'number' ? ctx.adx.toFixed(1) : '—'} · RelVol ${typeof ctx.relVol === 'number' ? `${ctx.relVol.toFixed(2)}x` : '—'} |`,
      `| **Entry Zone** | ${entryStr} |`,
      `| **Take Profit / Stop Loss** | TP ${fmtPrice(ctx.takeProfit)} · SL ${fmtPrice(ctx.stopLoss)} |`,
      `| **Risk / Reward** | ${typeof ctx.riskReward === 'number' ? `${ctx.riskReward.toFixed(2)}:1` : '—'} |`,
      `| **Projected Move** | ${fmtSignedPct(projVal, 2)}${typeof potMax === 'number' && potMax > 0 ? ` (Max ${targetSign}${Math.abs(potMax).toFixed(1)}%)` : ''} |`,
      `| **Backtest** | ${typeof winRate === 'number' ? `${Math.round(winRate)}% win rate` : '—'}${typeof tradesCount === 'number' ? ` (${tradesCount} trades)` : ''} |`,
    ].join('\n')
  );

  if (ctx.newsSignal) {
    const ns = ctx.newsSignal;
    if (ns.mode === 'COMBINED_TECHNICAL_NEWS' || ns.hasNews) {
      parts.push(
        `**News Fusion (${ns.mode || 'COMBINED_TECHNICAL_NEWS'}):** Technical baseline was **${ns.technicalSignal || ctx.signal}** (Score ${ns.technicalScore ?? ctx.score}), fused with live news catalyst **${ns.reactionLabel || ns.newsBias || 'Active'}**${typeof ns.priceReactionPct === 'number' ? ` (${fmtSignedPct(ns.priceReactionPct, 2)})` : ''}.`
      );
    } else {
      parts.push(`**News Fusion (REGULAR_REGIME):** No qualifying ticker-specific breaking catalyst found; readout reflects the pure live technical regime.`);
    }
  }

  if (Array.isArray(ctx.reasons) && ctx.reasons.length > 0) {
    parts.push(`**Key Drivers:**\n${ctx.reasons.slice(0, 6).map((r: string) => `- ${r}`).join('\n')}`);
  }
  if (Array.isArray(ctx.warnings) && ctx.warnings.length > 0) {
    parts.push(`**Risk Notes:**\n${ctx.warnings.slice(0, 4).map((w: string) => `- ${w}`).join('\n')}`);
  }

  if (fundamentals && (typeof fundamentals.overallScore === 'number' || (fundamentals.metrics && fundamentals.metrics.length > 0))) {
    const fHead = `**Fundamentals (${fundamentals.classification || 'Summary'}):** Score **${fundamentals.overallScore ?? '—'}/100**${fundamentals.latestReportingPeriod ? ` · ${fundamentals.latestReportingPeriod}` : ''}${fundamentals.verdict ? ` — ${fundamentals.verdict}` : ''}`;
    const metricLines = (fundamentals.metrics || [])
      .slice(0, 8)
      .map((m) => `- **${m.label}:** ${m.value}${m.period ? ` _(${m.period})_` : ''}`);
    parts.push(metricLines.length > 0 ? `${fHead}\n${metricLines.join('\n')}` : fHead);
  }

  if (tickerNews && tickerNews.length > 0) {
    const nLines = tickerNews.slice(0, 6).map((n) => {
      const title = n.title.replace(/\|/g, '-').trim();
      const linked = n.url ? `[${title}](${n.url})` : title;
      const meta = [n.publisher, n.catalystType, n.sentiment, n.ageLabel || n.publishedAtEt].filter(Boolean).join(' · ');
      return `- ${linked}${meta ? ` _(${meta})_` : ''}`;
    });
    parts.push(`**Recent Company News & Catalysts:**\n${nLines.join('\n')}`);
  }

  return parts.join('\n\n');
}

function formatMoversSection(movers: LiveWholeMarketMovers | null | undefined): string {
  if (!movers) return '';
  const blocks: string[] = [];
  if (movers.topGainers.length > 0) {
    const rows = movers.topGainers
      .slice(0, 8)
      .map((m) => `| **${m.symbol}** | ${fmtPrice(m.price)} | ${fmtSignedPct(m.changePct, 2)} | ${fmtCompactNum(m.volume)} |`);
    blocks.push(`**Top Gainers**\n| Ticker | Price | Change | Volume |\n| --- | ---: | ---: | ---: |\n${rows.join('\n')}`);
  }
  if (movers.topLosers.length > 0) {
    const rows = movers.topLosers
      .slice(0, 6)
      .map((m) => `| **${m.symbol}** | ${fmtPrice(m.price)} | ${fmtSignedPct(m.changePct, 2)} | ${fmtCompactNum(m.volume)} |`);
    blocks.push(`**Top Losers**\n| Ticker | Price | Change | Volume |\n| --- | ---: | ---: | ---: |\n${rows.join('\n')}`);
  }
  if (movers.mostActive.length > 0) {
    const rows = movers.mostActive
      .slice(0, 6)
      .map((m) => `| **${m.symbol}** | ${fmtPrice(m.price)} | ${fmtSignedPct(m.changePct, 2)} | ${fmtCompactNum(m.volume)} |`);
    blocks.push(`**Most Active**\n| Ticker | Price | Change | Volume |\n| --- | ---: | ---: | ---: |\n${rows.join('\n')}`);
  }
  if (blocks.length === 0) return '';
  return `### Live Whole-Market Movers _(${movers.fetchedAtEt})_\n\n${blocks.join('\n\n')}`;
}

function formatUniverseQuerySection(items: StockUniverseItem[], totalCount: number): string {
  if (!items || items.length === 0) return '';
  const rows = items.slice(0, 20).map((it) => {
    const chg = typeof it.ChangePct === 'number' ? fmtSignedPct(it.ChangePct, 2) : '—';
    return `| **${it.Symbol}** | ${(it.Name || '').slice(0, 32)} | ${fmtPrice(it.Price)} | ${chg} | ${fmtCompactNum(it.Volume)} |`;
  });
  return `### Matching Market Securities (${totalCount.toLocaleString()} total matches)\n| Ticker | Name | Price | Change | Volume |\n| --- | --- | ---: | ---: | ---: |\n${rows.join('\n')}`;
}

export function buildLocalDeskResponse(input: LocalDeskInput): string {
  const q = input.userQuestion.trim();
  const ql = q.toLowerCase();
  const sections: string[] = [];

  const isGreetingOnly =
    /^(?:hi|hello|hey|yo|sup|good\s+(?:morning|afternoon|evening)|how\s+are\s+you|who\s+are\s+you|what\s+can\s+you\s+do|help)\b[!.?]*$/i.test(q);

  const pulseLine = formatPulseSection(input.marketPulse);

  if (isGreetingOnly) {
    sections.push(
      `Hey there, sir — good to hear from you. I'm plugged straight into the live market feed and our built-in scanners right now, no API key required.`
    );
    if (pulseLine) sections.push(pulseLine);
    if (input.marketStats) {
      sections.push(
        `**Live Universe Coverage:** **${input.marketStats.totalSecurities.toLocaleString()}** US securities (${input.marketStats.advancers.toLocaleString()} advancers vs ${input.marketStats.decliners.toLocaleString()} decliners).`
      );
    }
    const newsBlock = formatHeadlinesSection(input.liveNewsFeed, 5);
    if (newsBlock) sections.push(newsBlock);
    sections.push(
      `Ask me about **any ticker** (like *"Analyze NVDA"*), **live news**, **top movers**, **comparisons**, or a quick scan like *"Strong buy 25% gain same day"* whenever you're ready.`
    );
    return sections.join('\n\n');
  }

  // 1. Screener results (when user asked to scan/find setups)
  if (input.shouldRunScreener || (input.screenedSetups && input.screenedSetups.length > 0)) {
    sections.push(
      `Alright sir, I just scanned the live tape and pulled the top setups from our screening engine.`
    );
    sections.push(
      formatScreenerTable(
        input.screenedSetups || [],
        input.nearMissSetups || [],
        input.screenerCoverage,
        input.holdDaysLabel
      )
    );
  }

  // 2. Multi-stock comparison
  if (input.comparisonPeers && input.comparisonPeers.length > 0) {
    sections.push(formatComparisonSection(input.comparisonPeers));
  }

  // 3. Single ticker technical + fundamental + company news readout
  if (input.contextObject && !input.shouldRunScreener) {
    sections.push(formatSingleTickerSection(input.contextObject, input.fundamentals, input.tickerNews));
  } else if (input.contextObject && input.shouldRunScreener && (!input.screenedSetups || input.screenedSetups.length === 0)) {
    sections.push(formatSingleTickerSection(input.contextObject, input.fundamentals, input.tickerNews));
  }

  // 4. Filtered universe list when relevant and no screener table replaced it
  if (
    !input.shouldRunScreener &&
    input.queryMatches &&
    input.queryMatches.length > 0 &&
    (input.wantsOverview || /\b(?:under|below|above|over|between|list|show|find|etf|sector|stocks?)\b/i.test(ql))
  ) {
    sections.push(
      formatUniverseQuerySection(input.queryMatches, input.matchingUniverseCount ?? input.queryMatches.length)
    );
  }

  // 5. Live market movers
  if (input.wantsMovers || (!input.contextObject && !input.shouldRunScreener && /\b(?:gainers?|losers?|movers?|active|trending|market\s+today|breadth)\b/i.test(ql))) {
    const moversBlock = formatMoversSection(input.liveMovers);
    if (moversBlock) sections.push(moversBlock);
  }

  // 6. Live public news feed
  if (
    input.wantsLiveNews ||
    /\b(?:news|headline|breaking|happening|update|catalyst|macro|fed|cpi|earnings|market)\b/i.test(ql) ||
    sections.length === 0
  ) {
    if (pulseLine && !sections.some((s) => s.includes('Live Market Pulse'))) {
      sections.unshift(pulseLine);
    }
    const newsBlock = formatHeadlinesSection(input.liveNewsFeed, 8);
    if (newsBlock) sections.push(newsBlock);
  }

  // 7. Market overview breadth summary when requested
  if (input.marketStats && (input.wantsOverview || sections.length === 0 || /\b(?:how many|count|total|universe|breadth|sectors?)\b/i.test(ql))) {
    const topSectors = input.marketStats.sectors
      .slice(0, 6)
      .map((s) => `${s.name} (${s.count.toLocaleString()})`)
      .join(', ');
    sections.push(
      `### Whole-Market Snapshot\n- **Total US Securities:** ${input.marketStats.totalSecurities.toLocaleString()} (${input.marketStats.stocksCount.toLocaleString()} stocks/ADRs · ${input.marketStats.etfsCount.toLocaleString()} ETFs)\n- **Live Breadth:** ${input.marketStats.advancers.toLocaleString()} advancers vs ${input.marketStats.decliners.toLocaleString()} decliners\n- **Top Sectors:** ${topSectors}`
    );
  }

  // 8. Always include a helpful live movers + news snapshot if nothing specific matched
  if (sections.length === 0) {
    if (pulseLine) sections.push(pulseLine);
    const moversBlock = formatMoversSection(input.liveMovers);
    if (moversBlock) sections.push(moversBlock);
    sections.push(
      `I pulled the latest live market snapshot above for you, sir. Feel free to ask about any ticker, breaking news, side-by-side comparison, or a quick setup scan like *"Strong buy 25% gain same day"*.`
    );
  }

  return sections.join('\n\n');
}

function speakPrice(v: number | null | undefined): string {
  if (typeof v !== 'number' || !Number.isFinite(v)) return '';
  if (Math.abs(v) >= 100) return `$${v.toFixed(0)}`;
  if (Math.abs(v) >= 1) return `$${v.toFixed(2)}`;
  return `$${v.toFixed(3)}`;
}

function speakPct(v: number | null | undefined): string {
  if (typeof v !== 'number' || !Number.isFinite(v)) return '';
  const abs = Math.abs(v);
  const num = abs >= 10 ? abs.toFixed(0) : abs.toFixed(1);
  return `${v >= 0 ? 'up' : 'down'} ${num} percent`;
}

function speakSignal(sig: string | undefined): string {
  const s = (sig || '').toUpperCase();
  if (s.includes('STRONG BUY')) return 'strong buy';
  if (s.includes('STRONG SELL')) return 'strong sell';
  if (s.includes('BUY')) return 'buy';
  if (s.includes('SELL')) return 'sell';
  return 'neutral';
}

function speakTickerLetters(sym: string): string {
  const clean = sym.trim().toUpperCase();
  // Speak well-known word tickers naturally; keep others crisp
  return clean;
}

function buildPulseSpokenLine(pulse: LiveMarketPulse | null | undefined): string {
  if (!pulse || pulse.indices.length === 0) return '';
  const findIdx = (match: string) =>
    pulse.indices.find((i) => `${i.label} ${i.symbol}`.toLowerCase().includes(match));
  const parts: string[] = [];
  const spy = findIdx('s&p') || findIdx('spy');
  const qqq = findIdx('nasdaq') || findIdx('qqq');
  const vix = findIdx('vix');
  if (spy && typeof spy.changePct === 'number') parts.push(`the S and P is ${speakPct(spy.changePct)}`);
  if (qqq && typeof qqq.changePct === 'number') parts.push(`the Nasdaq is ${speakPct(qqq.changePct)}`);
  if (vix && typeof vix.changePct === 'number') parts.push(`and the VIX is ${speakPct(vix.changePct)}`);
  if (parts.length === 0) return '';
  return `Quick market check: ${parts.join(', ')}.`;
}

/**
 * Generates a natural, conversational, human-sounding spoken briefing for the AI voice
 * so the assistant talks like a calm, sharp desk strategist rather than reading Markdown tables.
 */
export function buildLocalSpokenBriefing(input: LocalDeskInput): string {
  const q = input.userQuestion.trim();
  const ql = q.toLowerCase();
  const lines: string[] = [];

  const isGreetingOnly =
    /^(?:hi|hello|hey|yo|sup|good\s+(?:morning|afternoon|evening)|how\s+are\s+you|who\s+are\s+you|what\s+can\s+you\s+do|help)\b[!.?]*$/i.test(q);

  if (isGreetingOnly) {
    lines.push(`Hey there, sir. Good to hear from you.`);
    lines.push(`I'm hooked straight into live market data and our built-in scanners right now.`);
    const pulseSpoken = buildPulseSpokenLine(input.marketPulse);
    if (pulseSpoken) lines.push(pulseSpoken);
    const firstHeadline = input.liveNewsFeed?.headlines?.[0];
    if (firstHeadline?.title) {
      lines.push(`Top story on the wire right now: ${firstHeadline.title.replace(/\|/g, ',')}.`);
    }
    lines.push(`What do you want to look at first?`);
    return lines.join(' ');
  }

  // 1. Screener scan results
  if (input.shouldRunScreener || (input.screenedSetups && input.screenedSetups.length > 0)) {
    const exact = input.screenedSetups || [];
    const near = input.nearMissSetups || [];
    const combined = exact.length > 0 ? exact : near;
    const scannedCount = input.screenerCoverage?.analyzedCount ?? 0;
    const horizon = input.holdDaysLabel?.toLowerCase().includes('same') ? 'same-day' : input.holdDaysLabel?.toLowerCase() || '';

    if (exact.length > 0) {
      lines.push(
        `Alright sir, I just scanned ${scannedCount > 0 ? `${scannedCount.toLocaleString()} US stocks` : 'the live market'} and found ${exact.length} exact ${horizon ? `${horizon} ` : ''}matches.`
      );
    } else if (near.length > 0) {
      lines.push(
        `Alright sir, I ran the scan and didn't see an exact hit, so I pulled the ${Math.min(near.length, 30)} closest setups for you.`
      );
    } else {
      lines.push(`I ran the scan, sir, but nothing qualified on this pass. Try asking for a deeper scan or loosening the target a bit.`);
      return lines.join(' ');
    }

    const topPicks = combined.slice(0, 4);
    topPicks.forEach((r, idx) => {
      const potMax = Math.max(
        Math.abs(r.TP2Pct ?? 0),
        Math.abs(r.TPPct ?? 0),
        Math.abs(r.PotentialMaxMovePct ?? 0)
      );
      const targetBit = potMax > 0.5 ? `, targeting roughly ${Math.round(potMax)} percent upside` : '';
      const prefix = idx === 0 ? 'Leading the list,' : idx === 1 ? 'Next up,' : idx === 2 ? 'Then' : 'And';
      lines.push(
        `${prefix} ${speakTickerLetters(r.Ticker)}, a ${speakSignal(r.Signal)} at ${speakPrice(r.Price)}, ${r.Confidence} percent confidence${targetBit}.`
      );
    });
    lines.push(`I've got the full breakdown laid out on screen for you.`);
    return lines.join(' ');
  }

  // 2. Multi-stock comparison
  if (input.comparisonPeers && input.comparisonPeers.length > 0) {
    const sorted = [...input.comparisonPeers].sort(
      (a, b) => (b.score ?? 0) - (a.score ?? 0) || (b.confidence ?? 0) - (a.confidence ?? 0)
    );
    const leader = sorted[0];
    const runnerUp = sorted[1];
    lines.push(`Alright sir, I lined those tickers up side by side.`);
    if (leader) {
      lines.push(
        `${speakTickerLetters(leader.symbol)} comes out on top right now with a ${speakSignal(leader.signal)} at ${speakPrice(leader.price)}, ${leader.confidence} percent confidence.`
      );
    }
    if (runnerUp) {
      lines.push(
        `Behind it, ${speakTickerLetters(runnerUp.symbol)} sits at a ${speakSignal(runnerUp.signal)}, ${runnerUp.confidence} percent confidence.`
      );
    }
    lines.push(`Full comparison numbers are right there in the table.`);
    return lines.join(' ');
  }

  // 3. Single ticker readout
  if (input.contextObject) {
    const ctx = input.contextObject;
    const displayName =
      ctx.name && ctx.name !== ctx.symbol
        ? ctx.name
            .replace(/\s*[-–—]?\s*(?:Class\s+[A-Z]\s+)?(?:Common|Ordinary|Capital)\s+(?:Stock|Shares?).*$/i, '')
            .replace(/\s*[-–—]?\s*American Depositary.*$/i, '')
            .replace(/,?\s*(?:Inc\.?|Corp\.?|Corporation|Ltd\.?|PLC|Co\.?|LLC|N\.V\.?|S\.A\.?)\.?\s*$/i, '')
            .trim() || ctx.symbol
        : ctx.symbol;
    const priceStr = speakPrice(ctx.price);
    const sigStr = speakSignal(ctx.signal);
    const confStr = typeof ctx.confidence === 'number' ? `, ${ctx.confidence} percent confidence` : '';

    lines.push(
      `Here's the read on ${displayName}, sir. It's trading at ${priceStr}, showing a ${sigStr} signal${confStr}.`
    );

    const projVal = ctx.probabilities?.projectedPricePct ?? ctx.probabilities?.expectedMovePct;
    const potMax = ctx.probabilities?.potentialMaxMovePct;
    if (typeof projVal === 'number' && Number.isFinite(projVal)) {
      const movePhrase = `The model puts the realistic move around ${speakPct(projVal)}`;
      if (typeof potMax === 'number' && Math.abs(potMax) > Math.abs(projVal) + 0.5) {
        lines.push(`${movePhrase}, with max stretch up to ${Math.abs(potMax).toFixed(1)} percent.`);
      } else {
        lines.push(`${movePhrase}.`);
      }
    }

    if (typeof ctx.takeProfit === 'number' && typeof ctx.stopLoss === 'number') {
      lines.push(
        `Target sits near ${speakPrice(ctx.takeProfit)}, and the stop is down around ${speakPrice(ctx.stopLoss)}.`
      );
    }

    if (ctx.newsSignal?.hasNews) {
      const impact = ctx.newsSignal.newsBias ? ctx.newsSignal.newsBias.toLowerCase() : 'active';
      lines.push(`And there's live ${impact} news moving this name right now, which is baked into the signal.`);
    } else if (input.fundamentals && typeof input.fundamentals.overallScore === 'number') {
      lines.push(`On fundamentals, it scores ${input.fundamentals.overallScore} out of 100.`);
    }

    if (input.tickerNews && input.tickerNews.length > 0) {
      lines.push(`Latest headline: ${input.tickerNews[0].title.replace(/\|/g, ',')}.`);
    }
    return lines.join(' ');
  }

  // 4. Live movers
  if (input.wantsMovers || /\b(?:gainers?|losers?|movers?|active|trending)\b/i.test(ql)) {
    const pulseSpoken = buildPulseSpokenLine(input.marketPulse);
    lines.push(`Here's what's moving across the market right now, sir.`);
    if (pulseSpoken) lines.push(pulseSpoken);
    if (input.liveMovers?.topGainers?.length) {
      const topG = input.liveMovers.topGainers
        .slice(0, 3)
        .map((m) => `${m.symbol} ${speakPct(m.changePct)}`)
        .join(', ');
      lines.push(`Top gainers: ${topG}.`);
    }
    if (input.liveMovers?.topLosers?.length) {
      const topL = input.liveMovers.topLosers
        .slice(0, 2)
        .map((m) => `${m.symbol} ${speakPct(m.changePct)}`)
        .join(', ');
      lines.push(`Biggest decliners: ${topL}.`);
    }
    lines.push(`You've got the full tables on screen.`);
    return lines.join(' ');
  }

  // 5. Live public news / pulse
  const pulseSpoken = buildPulseSpokenLine(input.marketPulse);
  const headlines = input.liveNewsFeed?.headlines || [];
  if (headlines.length > 0 || pulseSpoken) {
    lines.push(`Here's the latest from the live wire, sir.`);
    if (pulseSpoken) lines.push(pulseSpoken);
    headlines.slice(0, 3).forEach((h, idx) => {
      const pub = h.publisher ? ` from ${h.publisher}` : '';
      const lead = idx === 0 ? 'First,' : idx === 1 ? 'Next,' : 'And';
      lines.push(`${lead} ${h.title.replace(/\|/g, ',')}${pub}.`);
    });
    if (headlines.length > 3) {
      lines.push(`I put the rest of the headlines and links right there in the chat for you.`);
    }
    return lines.join(' ');
  }

  return `I pulled the latest live market snapshot for you, sir. It's right there on screen.`;
}
