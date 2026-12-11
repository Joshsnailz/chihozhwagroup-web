"use client";

import { useTheme } from "@/context/theme-context";
import type { ApexOptions } from "apexcharts";
import dynamic from "next/dynamic";

const ReactApexChart = dynamic(() => import("react-apexcharts"), { ssr: false });

/**
 * One series of bars in the brand blue. Thin bars with rounded ends,
 * a recessive grid, a tooltip per bar, and the values in a table for
 * screen readers.
 */
export function BarChart({
  categories,
  values,
  name,
  horizontal = false,
  height = 260,
  format = (v: number) => String(v),
}: {
  categories: string[];
  values: number[];
  name: string;
  horizontal?: boolean;
  height?: number;
  format?: (value: number) => string;
}) {
  const { theme } = useTheme();
  const dark = theme === "dark";
  const ink = dark ? "#98A2B3" : "#667085";

  const options: ApexOptions = {
    colors: [dark ? "#7592FF" : "#465FFF"],
    chart: {
      type: "bar",
      fontFamily: "inherit",
      toolbar: { show: false },
      animations: { enabled: false },
      background: "transparent",
    },
    plotOptions: {
      bar: {
        horizontal,
        columnWidth: "45%",
        barHeight: "55%",
        borderRadius: 4,
        borderRadiusApplication: "end",
      },
    },
    dataLabels: { enabled: false },
    stroke: { show: true, width: 2, colors: ["transparent"] },
    legend: { show: false },
    grid: {
      borderColor: dark ? "#1D2939" : "#F2F4F7",
      xaxis: { lines: { show: horizontal } },
      yaxis: { lines: { show: !horizontal } },
    },
    xaxis: {
      categories,
      axisBorder: { show: false },
      axisTicks: { show: false },
      labels: { style: { colors: ink }, formatter: horizontal ? (v: string) => format(Number(v)) : undefined },
    },
    yaxis: {
      labels: {
        style: { colors: [ink] },
        formatter: horizontal ? undefined : (v: number) => format(v),
      },
    },
    tooltip: {
      theme: dark ? "dark" : "light",
      y: { formatter: (v: number) => format(v) },
    },
    theme: { mode: dark ? "dark" : "light" },
  };

  return (
    <figure>
      <div aria-hidden>
        <ReactApexChart
          options={options}
          series={[{ name, data: values }]}
          type="bar"
          height={height}
        />
      </div>
      <table className="sr-only">
        <caption>{name}</caption>
        <tbody>
          {categories.map((c, i) => (
            <tr key={c}>
              <th scope="row">{c}</th>
              <td>{format(values[i] ?? 0)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}
