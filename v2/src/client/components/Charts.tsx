import type { CSSProperties } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type {
  CategoryCoverage,
  DailyStat,
  ScoreBreakdown,
  SeriesPoint,
  SourceType,
} from '../../shared/types';
import { CATEGORY_COLORS, TYPE_COLORS, TYPE_LABELS } from '../../shared/sources';
import { fmtInt, fmtPct } from '../format';

const AXIS_TICK = { fill: '#96a1b2', fontSize: 11 };
const GRID_STROKE = 'rgba(255,255,255,0.06)';
const CURSOR = { stroke: 'rgba(255,255,255,0.2)', strokeWidth: 1 };

function fmtTooltipValue(value: unknown): string {
  if (typeof value !== 'number') return String(value ?? '');
  return Number.isInteger(value) ? fmtInt(value) : fmtInt(Math.round(value * 10) / 10);
}

/* eslint-disable @typescript-eslint/no-explicit-any */
function ChartTip(props: any) {
  const { active, payload, label } = props;
  if (!active || !payload || payload.length === 0) return null;
  return (
    <div className="chart-tooltip">
      {label ? <b>{label}</b> : null}
      {payload.map((entry: any, i: number) => (
        <div className="tt-row" key={i}>
          <span>
            <i
              style={
                { '--c': entry.color || entry.fill || entry.stroke || entry.payload?.fill || '#ffb454' } as CSSProperties
              }
            />
            {entry.name}
          </span>
          <b>{fmtTooltipValue(entry.value)}</b>
        </div>
      ))}
    </div>
  );
}

function CategoryTip(props: any) {
  const { active, payload } = props;
  if (!active || !payload || payload.length === 0) return null;
  const point = payload[0].payload as CategoryCoverage;
  return (
    <div className="chart-tooltip">
      <b>{point.label}</b>
      <div className="tt-row">
        <span>Acontecimientos</span>
        <b>{fmtInt(point.events)}</b>
      </div>
      <div className="tt-row">
        <span>Artículos</span>
        <b>{fmtInt(point.articles)}</b>
      </div>
      <div className="tt-row">
        <span>Cobertura media</span>
        <b>{fmtPct(point.avgCoverage)}</b>
      </div>
    </div>
  );
}

function PieTip(props: any) {
  const { active, payload } = props;
  if (!active || !payload || payload.length === 0) return null;
  const item = payload[0].payload as { label: string; sources: number; articles: number };
  return (
    <div className="chart-tooltip">
      <b>{item.label}</b>
      <div className="tt-row">
        <span>Medios</span>
        <b>{fmtInt(item.sources)}</b>
      </div>
      <div className="tt-row">
        <span>Notas</span>
        <b>{fmtInt(item.articles)}</b>
      </div>
    </div>
  );
}

function TopSourceTip(props: any) {
  const { active, payload } = props;
  if (!active || !payload || payload.length === 0) return null;
  const item = payload[0].payload as { name: string; articles: number; events: number; typeLabel: string };
  return (
    <div className="chart-tooltip">
      <b>{item.name}</b>
      <div className="tt-row">
        <span>Tipo de fuente</span>
        <b>{item.typeLabel}</b>
      </div>
      <div className="tt-row">
        <span>Notas publicadas</span>
        <b>{fmtInt(item.articles)}</b>
      </div>
      <div className="tt-row">
        <span>Acontecimientos cubiertos</span>
        <b>{fmtInt(item.events)}</b>
      </div>
    </div>
  );
}
/* eslint-enable @typescript-eslint/no-explicit-any */

export function DailyChart({ data }: { data: DailyStat[] }) {
  return (
    <div className="chart-box">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
          <defs>
            <linearGradient id="gradArticles" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#ffb454" stopOpacity={0.36} />
              <stop offset="100%" stopColor="#ffb454" stopOpacity={0.02} />
            </linearGradient>
            <linearGradient id="gradEvents" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#63d6b1" stopOpacity={0.34} />
              <stop offset="100%" stopColor="#63d6b1" stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <CartesianGrid stroke={GRID_STROKE} vertical={false} />
          <XAxis
            dataKey="label"
            tick={AXIS_TICK}
            tickLine={false}
            axisLine={false}
            minTickGap={26}
            interval="preserveStartEnd"
          />
          <YAxis tick={AXIS_TICK} tickLine={false} axisLine={false} allowDecimals={false} width={46} />
          <Tooltip content={<ChartTip />} cursor={CURSOR} />
          <Area
            type="monotone"
            dataKey="articles"
            name="Artículos"
            stroke="#ffb454"
            strokeWidth={2}
            fill="url(#gradArticles)"
            activeDot={{ r: 4, strokeWidth: 0 }}
          />
          <Area
            type="monotone"
            dataKey="events"
            name="Acontecimientos"
            stroke="#63d6b1"
            strokeWidth={2}
            fill="url(#gradEvents)"
            activeDot={{ r: 4, strokeWidth: 0 }}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

export function CategoryChart({ data }: { data: CategoryCoverage[] }) {
  const rows = [...data]
    .filter((d) => d.events > 0)
    .sort((a, b) => b.avgCoverage - a.avgCoverage)
    .map((d) => ({ ...d, coveragePct: Math.round(d.avgCoverage * 100) }));
  if (rows.length === 0) {
    return <div className="chart-box" />;
  }
  const height = Math.max(300, rows.length * 38 + 30);
  return (
    <div className="chart-box" style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={rows} layout="vertical" margin={{ top: 4, right: 18, left: 6, bottom: 0 }}>
          <CartesianGrid stroke={GRID_STROKE} horizontal={false} />
          <XAxis
            type="number"
            domain={[0, 100]}
            tick={AXIS_TICK}
            tickLine={false}
            axisLine={false}
            tickFormatter={(value: number) => `${value}%`}
          />
          <YAxis
            type="category"
            dataKey="label"
            width={108}
            tick={{ fill: '#cdd3dc', fontSize: 11 }}
            tickLine={false}
            axisLine={false}
          />
          <Tooltip content={<CategoryTip />} cursor={{ fill: 'rgba(255,255,255,0.04)' }} />
          <Bar dataKey="coveragePct" name="Cobertura media" radius={[0, 5, 5, 0]} barSize={16}>
            {rows.map((row) => (
              <Cell key={row.category} fill={CATEGORY_COLORS[row.category] ?? CATEGORY_COLORS.otros} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function CoverageDonut({
  data,
}: {
  data: Array<{ type: SourceType; sources: number; articles: number }>;
}) {
  const rows = data
    .filter((d) => d.sources > 0)
    .map((d) => ({ ...d, label: TYPE_LABELS[d.type], fill: TYPE_COLORS[d.type] }));
  const total = rows.reduce((sum, row) => sum + row.sources, 0);
  return (
    <div className="donut-wrap">
      <div className="donut-box">
        {total > 0 ? (
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={rows}
                dataKey="sources"
                nameKey="label"
                innerRadius={42}
                outerRadius={62}
                paddingAngle={3}
                stroke="none"
                startAngle={90}
                endAngle={-270}
              >
                {rows.map((row) => (
                  <Cell key={row.type} fill={row.fill} />
                ))}
              </Pie>
              <Tooltip content={<PieTip />} />
            </PieChart>
          </ResponsiveContainer>
        ) : (
          <div className="img-fallback" style={{ borderRadius: 999 }}>
            <span className="mono faint">0</span>
          </div>
        )}
      </div>
      <div className="donut-legend">
        {(['nacional', 'regional', 'oficial'] as SourceType[]).map((type) => {
          const row = data.find((d) => d.type === type);
          return (
            <span key={type}>
              <i style={{ background: TYPE_COLORS[type] }} />
              {TYPE_LABELS[type]}s
              <b>
                {row?.sources ?? 0} {row?.sources === 1 ? 'medio' : 'medios'}
              </b>
            </span>
          );
        })}
      </div>
    </div>
  );
}

const RADAR_DIMS: Array<{ key: keyof Omit<ScoreBreakdown, 'score'>; dim: string }> = [
  { key: 'severity', dim: 'Gravedad' },
  { key: 'urgency', dim: 'Urgencia' },
  { key: 'social', dim: 'Social' },
  { key: 'environmental', dim: 'Ambiental' },
  { key: 'economic', dim: 'Económico' },
];

export function ScoreRadar({ scores }: { scores: ScoreBreakdown }) {
  const data = RADAR_DIMS.map(({ key, dim }) => ({
    dim,
    value: Math.max(0, Math.min(100, Math.round(scores[key]))),
  }));
  return (
    <div className="score-card__radar">
      <ResponsiveContainer width="100%" height="100%">
        <RadarChart data={data} outerRadius="72%">
          <PolarGrid stroke="rgba(255,255,255,0.12)" />
          <PolarAngleAxis dataKey="dim" tick={{ fill: '#cdd3dc', fontSize: 11 }} />
          <PolarRadiusAxis domain={[0, 100]} tick={false} axisLine={false} />
          <Radar
            dataKey="value"
            name="Puntaje"
            stroke="#ffb454"
            strokeWidth={2}
            fill="#ffb454"
            fillOpacity={0.26}
            isAnimationActive
          />
          <Tooltip content={<ChartTip />} />
        </RadarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function CoverageSeriesChart({ series }: { series: SeriesPoint[] }) {
  return (
    <div className="chart-box chart-box--tall">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={series} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
          <defs>
            <linearGradient id="gradNacional" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#f4f1ea" stopOpacity={0.32} />
              <stop offset="100%" stopColor="#f4f1ea" stopOpacity={0.04} />
            </linearGradient>
            <linearGradient id="gradRegional" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#63d6b1" stopOpacity={0.4} />
              <stop offset="100%" stopColor="#63d6b1" stopOpacity={0.05} />
            </linearGradient>
            <linearGradient id="gradOficial" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#f5b955" stopOpacity={0.45} />
              <stop offset="100%" stopColor="#f5b955" stopOpacity={0.06} />
            </linearGradient>
          </defs>
          <CartesianGrid stroke={GRID_STROKE} vertical={false} />
          <XAxis
            dataKey="label"
            tick={AXIS_TICK}
            tickLine={false}
            axisLine={false}
            minTickGap={30}
            interval="preserveStartEnd"
          />
          <YAxis tick={AXIS_TICK} tickLine={false} axisLine={false} allowDecimals={false} width={46} />
          <Tooltip content={<ChartTip />} cursor={CURSOR} />
          <Area
            type="stepAfter"
            dataKey="nacional"
            name="Nacionales"
            stackId="1"
            stroke="#f4f1ea"
            strokeWidth={1.8}
            fill="url(#gradNacional)"
          />
          <Area
            type="stepAfter"
            dataKey="regional"
            name="Regionales"
            stackId="1"
            stroke="#63d6b1"
            strokeWidth={1.8}
            fill="url(#gradRegional)"
          />
          <Area
            type="stepAfter"
            dataKey="oficial"
            name="Oficiales"
            stackId="1"
            stroke="#f5b955"
            strokeWidth={1.8}
            fill="url(#gradOficial)"
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

export function CoverageDistributionChart({ data }: { data: Array<{ bucket: string; events: number }> }) {
  return (
    <div className="chart-box">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
          <CartesianGrid stroke={GRID_STROKE} vertical={false} />
          <XAxis dataKey="bucket" tick={AXIS_TICK} tickLine={false} axisLine={false} />
          <YAxis tick={AXIS_TICK} tickLine={false} axisLine={false} allowDecimals={false} width={46} />
          <Tooltip content={<ChartTip />} cursor={{ fill: 'rgba(255,255,255,0.04)' }} />
          <Bar dataKey="events" name="Acontecimientos" radius={[6, 6, 0, 0]} barSize={38}>
            {data.map((row, i) => (
              <Cell key={row.bucket} fill={i <= 1 ? '#ff6b4a' : i === 2 ? '#ffb454' : '#63d6b1'} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function TopSourcesChart({
  data,
}: {
  data: Array<{ sourceId: string; name: string; shortName: string; type: SourceType; articles: number; events: number }>;
}) {
  const rows = data.slice(0, 10).map((d) => ({ ...d, typeLabel: TYPE_LABELS[d.type] }));
  const height = Math.max(300, rows.length * 34 + 30);
  return (
    <div className="chart-box" style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={rows} layout="vertical" margin={{ top: 4, right: 18, left: 6, bottom: 0 }}>
          <CartesianGrid stroke={GRID_STROKE} horizontal={false} />
          <XAxis type="number" tick={AXIS_TICK} tickLine={false} axisLine={false} allowDecimals={false} />
          <YAxis
            type="category"
            dataKey="shortName"
            width={112}
            tick={{ fill: '#cdd3dc', fontSize: 11 }}
            tickLine={false}
            axisLine={false}
          />
          <Tooltip content={<TopSourceTip />} cursor={{ fill: 'rgba(255,255,255,0.04)' }} />
          <Bar dataKey="articles" name="Notas" radius={[0, 5, 5, 0]} barSize={14}>
            {rows.map((row) => (
              <Cell key={row.sourceId} fill={TYPE_COLORS[row.type]} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
