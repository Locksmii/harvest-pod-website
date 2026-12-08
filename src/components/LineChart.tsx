import { useEffect, useRef } from 'react';
import { createLineChart, type ChartData, type LineChartHandle, type LineChartOptions } from '../lib/chart';

interface Props {
  data: ChartData;
  /** Read once, when the chart first mounts. */
  options: LineChartOptions;
  className?: string;
  id?: string;
}

/** React wrapper around the SVG line chart in lib/chart.ts. */
export function LineChart({ data, options, className, id }: Props) {
  const hostRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<LineChartHandle | null>(null);

  useEffect(() => {
    const chart = createLineChart(hostRef.current!, options);
    chartRef.current = chart;
    return () => {
      chart.destroy();
      chartRef.current = null;
    };
    // Options are fixed for the life of the chart.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    chartRef.current?.set(data);
  }, [data]);

  return <div ref={hostRef} className={className} id={id} />;
}
