import React, { useEffect, useMemo, useState } from "react";
import axios from "axios";
import { Alert, Box, Paper, Typography } from "@mui/material";
import ShowChartIcon from "@mui/icons-material/ShowChart";
import AccessTimeIcon from "@mui/icons-material/AccessTime";
import EventNoteIcon from "@mui/icons-material/EventNote";
import CheckCircleIcon from "@mui/icons-material/CheckCircle";
import TrendingUpIcon from "@mui/icons-material/TrendingUp";
import {
  HOURS_PER_SESSION,
  MultiSeriesTrendChart,
  ProjectCountTiles,
  StatCard,
} from "./ExecutiveDashboard";
import { PRISM_API_URL, PrismRecord } from "./prismShared";

// Session dates are stored as midnight UTC, so the first 7 characters of the
// ISO string are the "YYYY-MM" month the entry belongs to. The chart shows
// month buckets as "Mon YYYY" (e.g. "Dec 2026").
const monthKey = (value: string) => {
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d.toISOString().slice(0, 7);
};

const PrismDashboard: React.FC = () => {
  const [records, setRecords] = useState<PrismRecord[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    axios
      .get<PrismRecord[]>(PRISM_API_URL)
      .then((res) => setRecords(res.data))
      .catch(() => setError("Could not load PRISM records."));
  }, []);

  const projectNames = useMemo(() => records.map((r) => r.projectName), [records]);
  const goodCount = useMemo(
    () => records.filter((r) => r.overallFeedback === "Good").length,
    [records]
  );
  const needImprovementCount = useMemo(
    () => records.filter((r) => r.overallFeedback === "Need Improvement").length,
    [records]
  );

  // Number of PRISM entries per session month, oldest first.
  const trend = useMemo(() => {
    const counts = new Map<string, number>();
    records.forEach((r) => {
      const key = r.sessionDate ? monthKey(r.sessionDate) : null;
      if (key) counts.set(key, (counts.get(key) || 0) + 1);
    });
    const categories = Array.from(counts.keys()).sort((a, b) => a.localeCompare(b));
    return {
      categories,
      series: [
        {
          name: "Entries",
          color: "#6846C6",
          values: categories.map((d) => counts.get(d) || 0),
        },
      ],
    };
  }, [records]);

  return (
    <Box
      sx={{
        pb: 1,
        // Fill the window below the top margin; the chart shrinks to fit so
        // the page itself never needs a vertical scrollbar.
        height: "calc(100vh - 40px)",
        boxSizing: "border-box",
        display: "flex",
        flexDirection: "column",
        overflow: "hidden",
      }}
    >
      <Box sx={{ width: "100%", mt: 0, mb: 0.5, flex: "0 0 auto" }}>
        <Typography variant="h6" sx={{ color: "#6846C6", fontWeight: 700 }}>
          PRISM Dashboard
        </Typography>
      </Box>

      {error && (
        <Alert severity="error" sx={{ mb: 1.5 }}>
          {error}
        </Alert>
      )}

      <ProjectCountTiles
        names={projectNames}
        ariaLabel="PRISM entries per presenter project name"
      />

      <Box sx={{ display: "flex", flexWrap: "wrap", gap: 2, mb: 1.5, flex: "0 0 auto" }}>
        <StatCard
          icon={<EventNoteIcon />}
          label="Total PRISM Entries"
          value={records.length}
          accent="#6846C6"
        />
        <StatCard
          icon={<AccessTimeIcon />}
          label="Total Hours Spent"
          value={records.length * HOURS_PER_SESSION}
          accent="#00838f"
        />
        <StatCard
          icon={<CheckCircleIcon />}
          label="Good"
          value={goodCount}
          accent="#887bab"
        />
        <StatCard
          icon={<TrendingUpIcon />}
          label="Need Improvement"
          value={needImprovementCount}
          accent="#4299e1"
        />
      </Box>

      <Paper
        elevation={0}
        sx={{
          p: 2,
          borderRadius: 3,
          border: "1px solid #E7E3F1",
          boxShadow: "0 4px 24px rgba(0, 106, 113, 0.12)",
          background: "#ffffff",
          // Takes 80% of the space left below the stat cards; the spacer
          // after it takes the other 20%.
          flex: "4 1 0",
          minHeight: 0,
          overflow: "hidden",
          display: "flex",
          flexDirection: "column",
        }}
      >
        <Box sx={{ display: "flex", alignItems: "center", gap: 1, mb: 0.5, flex: "0 0 auto" }}>
          <ShowChartIcon sx={{ color: "#6846C6" }} />
          <Typography variant="subtitle1" sx={{ fontWeight: 700, color: "#2d2540" }}>
            PRISM Progress Over Time
          </Typography>
        </Box>
        <Typography variant="body2" sx={{ color: "#6b7280", mb: 1, flex: "0 0 auto" }}>
          Number of PRISM entries recorded in each month
        </Typography>
        <Box sx={{ flex: "1 1 auto", minHeight: 0 }}>
          <MultiSeriesTrendChart
            categories={trend.categories}
            series={trend.series}
            emptyMessage="No PRISM entries yet."
            showDataLabels
            ariaLabel="Line chart of the number of PRISM entries per month"
          />
        </Box>
      </Paper>
      <Box sx={{ flex: "1 1 0" }} />
    </Box>
  );
};

export default PrismDashboard;
