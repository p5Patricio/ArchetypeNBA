"use client";

import { useCallback, useRef, useSyncExternalStore, type ReactNode } from "react";
import { usePreferences } from "@/context/PreferencesContext";
import {
  arc,
  area,
  line,
  max,
  min,
  pie,
  scaleBand,
  scaleLinear,
  scalePoint,
  type PieArcDatum,
} from "d3";

const FALLBACK_CHART_WIDTH = 720;
const MIN_CHART_WIDTH = 240;

function useMeasuredWidth(fallback = FALLBACK_CHART_WIDTH) {
  const ref = useRef<HTMLDivElement | null>(null);
  const subscribe = useCallback((onStoreChange: () => void) => {
    const element = ref.current;
    if (!element) return () => {};
    if (typeof ResizeObserver === "undefined") {
      window.addEventListener("resize", onStoreChange);
      return () => window.removeEventListener("resize", onStoreChange);
    }
    const observer = new ResizeObserver(onStoreChange);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  const getSnapshot = useCallback(() => {
    const measured = ref.current?.clientWidth ?? 0;
    return Math.max(MIN_CHART_WIDTH, Math.round(measured || fallback));
  }, [fallback]);

  return { ref, width: useSyncExternalStore(subscribe, getSnapshot, () => fallback) };
}

export interface ChartDatum {
  label: string;
  value: number;
}

export interface HeatmapDatum {
  row: string;
  column: string;
  value: number;
}

interface AccessibleChartProps<T> {
  ariaLabel: string;
  data: T[];
  children: ReactNode;
  tableLabel: string;
  formatValue?: (value: number) => string;
}

function AccessibleChart<T extends ChartDatum | HeatmapDatum>({
  ariaLabel,
  data,
  children,
  tableLabel,
  formatValue = (value) => value.toLocaleString(),
}: AccessibleChartProps<T>) {
  const { t } = usePreferences();
  return (
    <figure className="min-w-0 w-full" aria-label={ariaLabel}>
      {children}
      <table className="sr-only-table" aria-label={tableLabel}>
        <caption>{ariaLabel}</caption>
        <thead>
          <tr>
            <th scope="col">{t("chart_table_category")}</th>
            <th scope="col">{t("chart_table_value")}</th>
          </tr>
        </thead>
        <tbody>
          {data.map((datum, index) => {
            const label = "label" in datum ? datum.label : `${datum.row} / ${datum.column}`;
            return (
              <tr key={`${label}-${index}`}>
                <th scope="row">{label}</th>
                <td>{formatValue(datum.value)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </figure>
  );
}

export interface LineAreaChartProps {
  data: ChartDatum[];
  ariaLabel: string;
  tableLabel: string;
  formatValue?: (value: number) => string;
  variant?: "line" | "area";
  height?: number;
}

export function LineAreaChart({
  data,
  ariaLabel,
  tableLabel,
  formatValue = (value) => value.toLocaleString(),
  variant = "line",
  height = 220,
}: LineAreaChartProps) {
  const width = 720;
  const margin = { top: 16, right: 18, bottom: 30, left: 42 };
  const innerWidth = width - margin.left - margin.right;
  const innerHeight = height - margin.top - margin.bottom;
  const x = scalePoint<string>()
    .domain(data.map((point) => point.label))
    .range([0, innerWidth])
    .padding(0.12);
  const low = min(data, (point) => point.value) ?? 0;
  const high = max(data, (point) => point.value) ?? 1;
  const y = scaleLinear()
    .domain([Math.min(0, low), high === low ? high + 1 : high])
    .nice(4)
    .range([innerHeight, 0]);
  const coordinates = data.map((point) => ({ ...point, x: x(point.label) ?? 0 }));
  const linePath = line<(typeof coordinates)[number]>()
    .x((point) => point.x)
    .y((point) => y(point.value))(coordinates);
  const areaPath = area<(typeof coordinates)[number]>()
    .x((point) => point.x)
    .y0(innerHeight)
    .y1((point) => y(point.value))(coordinates);

  return (
    <AccessibleChart
      ariaLabel={ariaLabel}
      data={data}
      tableLabel={tableLabel}
      formatValue={formatValue}
    >
      <svg
        className="block h-auto w-full overflow-visible"
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={ariaLabel}
        preserveAspectRatio="xMidYMid meet"
      >
        {data.length === 0 ? (
          <text x={width / 2} y={height / 2} textAnchor="middle" fill="var(--text-muted)">
            —
          </text>
        ) : (
          <g transform={`translate(${margin.left},${margin.top})`}>
            {y.ticks(4).map((tick) => (
              <g key={tick} transform={`translate(0,${y(tick)})`}>
                <line x1={0} x2={innerWidth} stroke="var(--border-subtle)" strokeDasharray="3 5" />
                <text x={-10} y={4} textAnchor="end" fill="var(--text-muted)" fontSize="11">
                  {formatValue(tick)}
                </text>
              </g>
            ))}
            {variant === "area" && areaPath && (
              <path d={areaPath} fill="var(--chart-1)" fillOpacity={0.16} />
            )}
            {linePath && (
              <path
                d={linePath}
                fill="none"
                stroke="var(--chart-1)"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                vectorEffect="non-scaling-stroke"
              />
            )}
            {coordinates.map((point, index) => (
              <g key={`${point.label}-${index}`}>
                <circle
                  cx={point.x}
                  cy={y(point.value)}
                  r={4}
                  fill="var(--surface-1)"
                  stroke="var(--chart-1)"
                  strokeWidth={2}
                  tabIndex={0}
                  role="graphics-symbol"
                  aria-label={`${point.label}: ${formatValue(point.value)}`}
                >
                  <title>{`${point.label}: ${formatValue(point.value)}`}</title>
                </circle>
              </g>
            ))}
            {coordinates.map((point, index) => {
              const lastIndex = coordinates.length - 1;
              if (index !== 0 && index !== lastIndex && coordinates.length > 5) return null;
              return (
                <text
                  key={`label-${point.label}`}
                  x={point.x}
                  y={innerHeight + 22}
                  textAnchor={index === 0 ? "start" : index === lastIndex ? "end" : "middle"}
                  fill="var(--text-muted)"
                  fontSize="11"
                >
                  {point.label}
                </text>
              );
            })}
          </g>
        )}
      </svg>
    </AccessibleChart>
  );
}

interface BarChartProps {
  data: ChartDatum[];
  ariaLabel: string;
  tableLabel: string;
  formatValue?: (value: number) => string;
  height?: number;
}

export function HorizontalBarChart({
  data,
  ariaLabel,
  tableLabel,
  formatValue = (value) => value.toLocaleString(),
  height = Math.max(150, data.length * 36 + 24),
}: BarChartProps) {
  const width = 720;
  const margin = { top: 8, right: 72, bottom: 12, left: 136 };
  const innerWidth = width - margin.left - margin.right;
  const innerHeight = height - margin.top - margin.bottom;
  const y = scaleBand<string>()
    .domain(data.map((datum) => datum.label))
    .range([0, innerHeight])
    .padding(0.34);
  const x = scaleLinear()
    .domain([0, max(data, (datum) => Math.max(0, datum.value)) || 1])
    .nice(4)
    .range([0, innerWidth]);

  return (
    <AccessibleChart ariaLabel={ariaLabel} data={data} tableLabel={tableLabel} formatValue={formatValue}>
      <svg className="block h-auto w-full" viewBox={`0 0 ${width} ${height}`} role="img" aria-label={ariaLabel}>
        <g transform={`translate(${margin.left},${margin.top})`}>
          {x.ticks(4).map((tick) => (
            <g key={tick} transform={`translate(${x(tick)},0)`}>
              <line y1={0} y2={innerHeight} stroke="var(--border-subtle)" strokeDasharray="3 5" />
              <text y={innerHeight + 16} textAnchor="middle" fill="var(--text-muted)" fontSize="10">
                {formatValue(tick)}
              </text>
            </g>
          ))}
          {data.map((datum, index) => {
            const rowY = y(datum.label) ?? 0;
            const barWidth = Math.max(0, x(datum.value));
            return (
              <g key={`${datum.label}-${index}`}>
                <text x={-12} y={rowY + y.bandwidth() / 2 + 4} textAnchor="end" fill="var(--text-secondary)" fontSize="11">
                  {datum.label}
                </text>
                <rect
                  x={0}
                  y={rowY}
                  width={barWidth}
                  height={y.bandwidth()}
                  rx={5}
                  fill={`var(--chart-${(index % 8) + 1})`}
                  tabIndex={0}
                  role="graphics-symbol"
                  aria-label={`${datum.label}: ${formatValue(datum.value)}`}
                >
                  <title>{`${datum.label}: ${formatValue(datum.value)}`}</title>
                </rect>
                <text x={barWidth + 8} y={rowY + y.bandwidth() / 2 + 4} fill="var(--text-secondary)" fontSize="11">
                  {formatValue(datum.value)}
                </text>
              </g>
            );
          })}
        </g>
      </svg>
    </AccessibleChart>
  );
}

export function VerticalBarChart({
  data,
  ariaLabel,
  tableLabel,
  formatValue = (value) => value.toLocaleString(),
  height = 240,
}: BarChartProps) {
  const width = 720;
  const margin = { top: 18, right: 12, bottom: 46, left: 46 };
  const innerWidth = width - margin.left - margin.right;
  const innerHeight = height - margin.top - margin.bottom;
  const x = scaleBand<string>()
    .domain(data.map((datum) => datum.label))
    .range([0, innerWidth])
    .padding(0.28);
  const y = scaleLinear()
    .domain([0, max(data, (datum) => Math.max(0, datum.value)) || 1])
    .nice(4)
    .range([innerHeight, 0]);

  return (
    <AccessibleChart ariaLabel={ariaLabel} data={data} tableLabel={tableLabel} formatValue={formatValue}>
      <svg className="block h-auto w-full" viewBox={`0 0 ${width} ${height}`} role="img" aria-label={ariaLabel}>
        <g transform={`translate(${margin.left},${margin.top})`}>
          {y.ticks(4).map((tick) => (
            <g key={tick} transform={`translate(0,${y(tick)})`}>
              <line x1={0} x2={innerWidth} stroke="var(--border-subtle)" strokeDasharray="3 5" />
              <text x={-8} y={4} textAnchor="end" fill="var(--text-muted)" fontSize="10">
                {formatValue(tick)}
              </text>
            </g>
          ))}
          {data.map((datum, index) => {
            const barX = x(datum.label) ?? 0;
            const barY = y(datum.value);
            return (
              <g key={`${datum.label}-${index}`}>
                <rect
                  x={barX}
                  y={barY}
                  width={x.bandwidth()}
                  height={Math.max(0, innerHeight - barY)}
                  rx={5}
                  fill={`var(--chart-${(index % 8) + 1})`}
                  tabIndex={0}
                  role="graphics-symbol"
                  aria-label={`${datum.label}: ${formatValue(datum.value)}`}
                >
                  <title>{`${datum.label}: ${formatValue(datum.value)}`}</title>
                </rect>
                <text
                  x={barX + x.bandwidth() / 2}
                  y={innerHeight + 18}
                  textAnchor="middle"
                  fill="var(--text-muted)"
                  fontSize="10"
                >
                  {datum.label}
                </text>
              </g>
            );
          })}
        </g>
      </svg>
    </AccessibleChart>
  );
}

export function DivergingBarChart({
  data,
  ariaLabel,
  tableLabel,
  formatValue = (value) => value.toLocaleString(),
  height = Math.max(150, data.length * 36 + 24),
}: BarChartProps) {
  const { ref, width } = useMeasuredWidth();
  const compact = width < 420;
  const labelWidth = compact ? 84 : width < 560 ? 116 : 148;
  const valueGutter = compact ? 56 : 72;
  const chartHeight = Math.max(height, data.length * 40 + 32);
  const margin = { top: 10, right: valueGutter, bottom: 24, left: labelWidth + valueGutter };
  const innerWidth = Math.max(32, width - margin.left - margin.right);
  const innerHeight = Math.max(1, chartHeight - margin.top - margin.bottom);
  const y = scaleBand<string>()
    .domain(data.map((datum) => datum.label))
    .range([0, innerHeight])
    .padding(0.28);
  const minValue = Math.min(0, min(data, (datum) => datum.value) ?? 0);
  const maxValue = Math.max(0, max(data, (datum) => datum.value) ?? 0);
  const x = scaleLinear()
    .domain([minValue, maxValue || 1])
    .nice(4)
    .range([0, innerWidth]);
  const zero = x(0);
  const maxLabelChars = Math.max(6, Math.floor((labelWidth - 8) / 7));

  return (
    <AccessibleChart ariaLabel={ariaLabel} data={data} tableLabel={tableLabel} formatValue={formatValue}>
      <div ref={ref} className="min-w-0 w-full">
        <svg
          className="block w-full overflow-visible"
          width="100%"
          height={chartHeight}
          viewBox={`0 0 ${width} ${chartHeight}`}
          role="img"
          aria-label={ariaLabel}
        >
          <g transform={`translate(${margin.left},${margin.top})`}>
            {x.ticks(compact ? 3 : 5).map((tick) => (
              <g key={tick} transform={`translate(${x(tick)},0)`}>
                <line y1={0} y2={innerHeight} stroke="var(--border-subtle)" strokeDasharray="3 5" />
                <text y={innerHeight + 17} textAnchor="middle" fill="var(--text-muted)" fontSize={12}>
                  {formatValue(tick)}
                </text>
              </g>
            ))}
            <line x1={zero} x2={zero} y1={0} y2={innerHeight} stroke="var(--border-strong)" />
            {data.map((datum, index) => {
              const valueX = x(datum.value);
              const left = Math.min(zero, valueX);
              const rowY = y(datum.label) ?? 0;
              const valueText = formatValue(datum.value);
              const label = datum.label.length > maxLabelChars
                ? `${datum.label.slice(0, maxLabelChars - 1)}…`
                : datum.label;
              return (
                <g key={`${datum.label}-${index}`}>
                  <text x={-12} y={rowY + y.bandwidth() / 2 + 4} textAnchor="end" fill="var(--text-secondary)" fontSize={12}>
                    {label}
                    <title>{`${datum.label}: ${valueText}`}</title>
                  </text>
                  <rect
                    x={left}
                    y={rowY}
                    width={Math.max(1, Math.abs(valueX - zero))}
                    height={y.bandwidth()}
                    rx={5}
                    fill={datum.value < 0 ? "var(--danger)" : "var(--success)"}
                    tabIndex={0}
                    role="graphics-symbol"
                    aria-label={`${datum.label}: ${valueText}`}
                  >
                    <title>{`${datum.label}: ${valueText}`}</title>
                  </rect>
                  <text
                    x={valueX + (datum.value < 0 ? -8 : 8)}
                    y={rowY + y.bandwidth() / 2 + 4}
                    textAnchor={datum.value < 0 ? "end" : "start"}
                    fill="var(--text-secondary)"
                    fontSize={12}
                  >
                    {valueText}
                  </text>
                </g>
              );
            })}
          </g>
        </svg>
      </div>
    </AccessibleChart>
  );
}

export interface DonutChartProps {
  data: ChartDatum[];
  ariaLabel: string;
  tableLabel: string;
  formatValue?: (value: number) => string;
  half?: boolean;
  centerLabel?: string;
}

export function DonutChart({
  data,
  ariaLabel,
  tableLabel,
  formatValue = (value) => value.toLocaleString(),
  half = false,
  centerLabel,
}: DonutChartProps) {
  const size = 240;
  const radius = 92;
  const pieLayout = pie<ChartDatum>()
    .sort(null)
    .value((datum) => Math.max(0, datum.value))
    .padAngle(0.018)
    .startAngle(half ? -Math.PI / 2 : 0)
    .endAngle(half ? Math.PI / 2 : Math.PI * 2);
  const arcGenerator = arc<PieArcDatum<ChartDatum>>()
    .innerRadius(radius * 0.64)
    .outerRadius(radius)
    .cornerRadius(4);
  const arcs = pieLayout(data);
  const total = data.reduce((sum, datum) => sum + Math.max(0, datum.value), 0);

  return (
    <AccessibleChart ariaLabel={ariaLabel} data={data} tableLabel={tableLabel} formatValue={formatValue}>
      <svg
        className="mx-auto block h-auto w-full max-w-[15rem]"
        viewBox={half ? `-${size / 2} -${size / 2} ${size} ${size / 2 + 10}` : `-${size / 2} -${size / 2} ${size} ${size}`}
        role="img"
        aria-label={ariaLabel}
      >
        {arcs.map((datum, index) => (
          <path
            key={`${datum.data.label}-${index}`}
            d={arcGenerator(datum) ?? undefined}
            fill={`var(--chart-${(index % 8) + 1})`}
            stroke="var(--surface-1)"
            strokeWidth={2}
            tabIndex={0}
            role="graphics-symbol"
            aria-label={`${datum.data.label}: ${formatValue(datum.data.value)}`}
          >
            <title>{`${datum.data.label}: ${formatValue(datum.data.value)}`}</title>
          </path>
        ))}
        {!half && centerLabel && (
          <text x={0} y={-2} textAnchor="middle" fill="var(--text-primary)" fontSize={13} fontWeight={600}>
            {centerLabel}
          </text>
        )}
        {!half && !centerLabel && total > 0 && (
          <text x={0} y={5} textAnchor="middle" fill="var(--text-secondary)" fontSize={12}>
            {formatValue(total)}
          </text>
        )}
      </svg>
    </AccessibleChart>
  );
}

export interface HeatmapChartProps {
  data: HeatmapDatum[];
  ariaLabel: string;
  tableLabel: string;
  rowLabel: string;
  columnLabel: string;
  formatValue?: (value: number) => string;
}

export function HeatmapChart({
  data,
  ariaLabel,
  tableLabel,
  rowLabel,
  columnLabel,
  formatValue = (value) => value.toLocaleString(),
}: HeatmapChartProps) {
  const rows = [...new Set(data.map((item) => item.row))];
  const columns = [...new Set(data.map((item) => item.column))];
  const width = Math.max(440, columns.length * 64 + 150);
  const height = Math.max(160, rows.length * 42 + 64);
  const left = 132;
  const top = 38;
  const x = scaleBand<string>().domain(columns).range([left, width - 10]).padding(0.08);
  const y = scaleBand<string>().domain(rows).range([top, height - 12]).padding(0.08);
  const maxValue = max(data, (datum) => datum.value) ?? 0;

  return (
    <AccessibleChart ariaLabel={ariaLabel} data={data} tableLabel={tableLabel} formatValue={formatValue}>
      <div className="overflow-x-auto">
        <svg className="block h-auto min-w-full" viewBox={`0 0 ${width} ${height}`} role="img" aria-label={ariaLabel}>
          <title>{`${ariaLabel}. ${rowLabel}; ${columnLabel}.`}</title>
          {columns.map((column) => (
            <text
              key={column}
              x={(x(column) ?? 0) + x.bandwidth() / 2}
              y={top - 12}
              textAnchor="middle"
              fill="var(--text-muted)"
              fontSize="10"
            >
              {column}
            </text>
          ))}
          {rows.map((row) => (
            <text
              key={row}
              x={left - 12}
              y={(y(row) ?? 0) + y.bandwidth() / 2 + 4}
              textAnchor="end"
              fill="var(--text-secondary)"
              fontSize="11"
            >
              {row}
            </text>
          ))}
          {data.map((datum, index) => {
            const intensity = maxValue > 0 ? Math.max(0.12, datum.value / maxValue) : 0.12;
            return (
              <rect
                key={`${datum.row}-${datum.column}-${index}`}
                x={x(datum.column) ?? 0}
                y={y(datum.row) ?? 0}
                width={x.bandwidth()}
                height={y.bandwidth()}
                rx={5}
                fill="var(--chart-1)"
                fillOpacity={intensity}
                stroke="var(--border-subtle)"
                tabIndex={0}
                role="graphics-symbol"
                aria-label={`${datum.row}, ${datum.column}: ${formatValue(datum.value)}`}
              >
                <title>{`${datum.row}, ${datum.column}: ${formatValue(datum.value)}`}</title>
              </rect>
            );
          })}
        </svg>
      </div>
    </AccessibleChart>
  );
}
