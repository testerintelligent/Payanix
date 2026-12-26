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
import { MOCK_INTERVIEW_API_URL, MockInterviewRecord } from "./mockInterviewShared";

// Interview dates are stored as midnight UTC, so the first 7 characters of the
// ISO string are the calendar month ("YYYY-MM") the entry belongs to. The chart
// renders "YYYY-MM" categories as "Mon YYYY".
const monthKey = (value: string) => {
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d.toISOString().slice(0, 7);
};

// Executive Dashboard for the Agal tile (Mock Interview Feedback).
const MockInterviewDashboard: React.FC = () => {
  const [records, setRecords] = useState<MockInterviewRecord[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    axios
      .get<MockInterviewRecord[]>(MOCK_INTERVIEW_API_URL)
      .then((res) => setRecords(res.data))
      .catch(() => setError("Could not load mock interview records."));
  }, []);

  const projectNames = useMemo(() => records.map((r) => r.forProject), [records]);
  const goodCount = useMemo(
    () => records.filter((r) => r.overallStatus === "Good").length,
    [records]
  );
  const needsImprovementCount = useMemo(
    () => records.filter((r) => r.overallStatus === "Needs Improvement").length,
    [records]
  );

  // Number of mock interviews per interview month, oldest first.
  const trend = useMemo(() => {
    const counts = new Map<string, number>();
    records.forEach((r) => {
      const key = r.interviewDate ? monthKey(r.interviewDate) : null;
      if (key) counts.set(key, (counts.get(key) || 0) + 1);
    });
    const categories = Array.from(counts.keys()).sort((a, b) => a.localeCompare(b));
    return {
      categories,
      series: [
        {
          name: "Interviews",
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
          AGAL Dashboard
        </Typography>
      </Box>

      {error && (
        <Alert severity="error" sx={{ mb: 1.5 }}>
          {error}
        </Alert>
      )}

      <ProjectCountTiles names={projectNames} ariaLabel="Mock interviews per project" />

      <Box sx={{ display: "flex", flexWrap: "wrap", gap: 2, mb: 1.5, flex: "0 0 auto" }}>
        <StatCard
          icon={<EventNoteIcon />}
          label="Total Mock Interviews"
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
          label="Needs Improvement"
          value={needsImprovementCount}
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
            Mock Interviews Over Time
          </Typography>
        </Box>
        <Typography variant="body2" sx={{ color: "#6b7280", mb: 1, flex: "0 0 auto" }}>
          Number of mock interviews recorded each month
        </Typography>
        <Box sx={{ flex: "1 1 auto", minHeight: 0 }}>
          <MultiSeriesTrendChart
            categories={trend.categories}
            series={trend.series}
            emptyMessage="No mock interviews yet."
            showDataLabels
            ariaLabel="Line chart of the number of mock interviews per month"
          />
        </Box>
      </Paper>
      <Box sx={{ flex: "1 1 0" }} />
    </Box>
  );
};

export default MockInterviewDashboard;
