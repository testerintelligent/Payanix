import React, { useEffect, useMemo, useState } from "react";
import axios from "axios";
import {
  Alert,
  Avatar,
  Box,
  Divider,
  LinearProgress,
  MenuItem,
  Paper,
  TextField,
  Typography,
} from "@mui/material";
import ArrowUpwardIcon from "@mui/icons-material/ArrowUpward";
import ArrowDownwardIcon from "@mui/icons-material/ArrowDownward";
import TrendingFlatIcon from "@mui/icons-material/TrendingFlat";
import { HOURS_PER_SESSION, Sparkline } from "./ExecutiveDashboard";
import {
  MOCK_INTERVIEW_API_URL,
  MockInterviewRecord,
  assessmentFields,
  formatInterviewDate,
} from "./mockInterviewShared";
import { buildWords } from "./WordCloud";

const ALL_PROJECTS = "";

// Mock interview assessments are Good / Needs Improvement rather than numbers,
// so an interview's score is the number of assessments rated "Good".
const MAX_SCORE = assessmentFields.length;

// Number of "Good" assessments; null when nothing has been assessed.
const interviewScore = (record: MockInterviewRecord): number | null => {
  const rated = assessmentFields.map(({ key }) => record[key]).filter(Boolean);
  return rated.length ? rated.filter((v) => v === "Good").length : null;
};

interface CandidatePerformance {
  name: string;
  interviews: number; // all entries for this candidate
  scores: { date: string; score: number }[]; // scored entries, oldest first
  average: number | null;
  best: number | null;
  latest: number | null;
  change: number | null; // latest minus previous scored interview
  latestStatus: string; // Overall Interview Status of the most recent interview
}

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join("");

const byDate = (a: { date: string }, b: { date: string }) =>
  new Date(a.date).getTime() - new Date(b.date).getTime();

const buildPerformance = (records: MockInterviewRecord[]): CandidatePerformance[] => {
  const byName = new Map<string, MockInterviewRecord[]>();
  records.forEach((r) => {
    const name = (r.candidateName || "").trim();
    if (!name) return;
    // Group case-insensitively so "john" and "John" are one candidate.
    const key = name.toLowerCase();
    if (!byName.has(key)) byName.set(key, []);
    byName.get(key)!.push(r);
  });

  return Array.from(byName.values()).map((entries) => {
    const scores = entries
      .map((r) => ({ date: r.interviewDate, score: interviewScore(r) }))
      .filter((s): s is { date: string; score: number } => s.score !== null)
      .sort(byDate);
    const values = scores.map((s) => s.score);
    const average = values.length
      ? Math.round((values.reduce((a, b) => a + b, 0) / values.length) * 10) / 10
      : null;
    const latestEntry = entries
      .map((r) => ({ date: r.interviewDate, status: r.overallStatus }))
      .sort(byDate)
      .pop();
    return {
      name: entries[0].candidateName.trim(),
      interviews: entries.length,
      scores,
      average,
      best: values.length ? Math.max(...values) : null,
      latest: values.length ? values[values.length - 1] : null,
      change:
        values.length > 1 ? values[values.length - 1] - values[values.length - 2] : null,
      latestStatus: latestEntry?.status || "",
    };
  });
};

const Metric: React.FC<{ label: string; value: React.ReactNode }> = ({ label, value }) => (
  <Box sx={{ textAlign: "center", flex: 1 }}>
    <Typography variant="subtitle1" sx={{ fontWeight: 800, color: "#2d2540", lineHeight: 1.2 }}>
      {value}
    </Typography>
    <Typography
      variant="caption"
      sx={{ color: "#6b7280", fontWeight: 600, whiteSpace: "nowrap" }}
    >
      {label}
    </Typography>
  </Box>
);

const CandidateCard: React.FC<{ perf: CandidatePerformance }> = ({ perf }) => {
  const { change } = perf;
  const changeColor =
    change === null || change === 0 ? "#6b7280" : change > 0 ? "#2e7d32" : "#c62828";
  const lastDate = perf.scores.length
    ? formatInterviewDate(perf.scores[perf.scores.length - 1].date)
    : null;
  const statusColor =
    perf.latestStatus === "Good"
      ? "#2e7d32"
      : perf.latestStatus === "Needs Improvement"
      ? "#c62828"
      : "#6b7280";

  return (
    <Paper
      elevation={0}
      sx={{
        p: 1.75,
        borderRadius: 3,
        border: "1px solid #E7E3F1",
        boxShadow: "0 4px 24px rgba(0, 106, 113, 0.12)",
        background: "#ffffff",
        display: "flex",
        flexDirection: "column",
        gap: 1,
      }}
    >
      <Box sx={{ display: "flex", alignItems: "center", gap: 1.5 }}>
        <Avatar sx={{ bgcolor: "#6846C6", width: 40, height: 40, fontSize: 16 }}>
          {initials(perf.name)}
        </Avatar>
        <Box sx={{ minWidth: 0 }}>
          <Typography
            variant="subtitle1"
            sx={{ fontWeight: 700, color: "#2d2540", lineHeight: 1.2 }}
            noWrap
            title={perf.name}
          >
            {perf.name}
          </Typography>
          <Typography variant="caption" sx={{ color: "#6b7280" }}>
            {perf.interviews} interview{perf.interviews === 1 ? "" : "s"}
            {lastDate ? ` · last ${lastDate}` : ""}
          </Typography>
        </Box>
      </Box>

      <Box sx={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: 2 }}>
        <Box>
          <Typography variant="caption" sx={{ color: "#6b7280", fontWeight: 600 }}>
            Average Score
          </Typography>
          <Typography variant="h4" sx={{ fontWeight: 800, color: "#2d2540", lineHeight: 1.1 }}>
            {perf.average ?? "-"}
            <Typography component="span" variant="body2" sx={{ color: "#94a3b8", fontWeight: 600 }}>
              {" "}
              / {MAX_SCORE}
            </Typography>
          </Typography>
        </Box>
        {perf.scores.length > 1 && (
          <Sparkline
            data={perf.scores.map((s) => s.score)}
            ariaLabel={`Score trend for ${perf.name}`}
          />
        )}
      </Box>

      <LinearProgress
        variant="determinate"
        value={perf.average === null ? 0 : (perf.average / MAX_SCORE) * 100}
        sx={{
          height: 6,
          borderRadius: 3,
          bgcolor: "#EEEAF7",
          "& .MuiLinearProgress-bar": { bgcolor: "#6846C6", borderRadius: 3 },
        }}
      />

      <Divider />

      <Box sx={{ display: "flex", alignItems: "center" }}>
        <Metric label="Hours Spent" value={perf.interviews * HOURS_PER_SESSION} />
        <Metric label="Latest" value={perf.latest ?? "-"} />
        <Metric label="Best" value={perf.best ?? "-"} />
        <Metric
          label="vs previous"
          value={
            <Box
              component="span"
              sx={{ display: "inline-flex", alignItems: "center", gap: 0.25, color: changeColor }}
            >
              {change === null || change === 0 ? (
                <TrendingFlatIcon sx={{ fontSize: 18 }} />
              ) : change > 0 ? (
                <ArrowUpwardIcon sx={{ fontSize: 18 }} />
              ) : (
                <ArrowDownwardIcon sx={{ fontSize: 18 }} />
              )}
              {change === null ? "-" : `${change > 0 ? "+" : ""}${change}`}
            </Box>
          }
        />
      </Box>

      <Typography variant="caption" sx={{ color: "#6b7280" }}>
        Latest overall status:{" "}
        <Box component="span" sx={{ fontWeight: 700, color: statusColor }}>
          {perf.latestStatus || "-"}
        </Box>
      </Typography>
    </Paper>
  );
};

// Performance page for the Agal tile (Mock Interview Feedback).
const MockInterviewPerformance: React.FC = () => {
  const [records, setRecords] = useState<MockInterviewRecord[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [project, setProject] = useState<string>(ALL_PROJECTS);

  useEffect(() => {
    axios
      .get<MockInterviewRecord[]>(MOCK_INTERVIEW_API_URL)
      .then((res) => setRecords(res.data))
      .catch(() => setError("Could not load mock interview records."));
  }, []);

  // Distinct project names, grouped case-insensitively, A to Z.
  const projectOptions = useMemo(
    () =>
      buildWords(records.map((r) => r.forProject))
        .map((w) => w.text)
        .sort((a, b) => a.localeCompare(b)),
    [records]
  );

  // Filtered before scoring, so every figure on a card covers only the selected project.
  const projectRecords = useMemo(() => {
    const key = project.toLowerCase();
    return project
      ? records.filter((r) => (r.forProject || "").trim().toLowerCase() === key)
      : records;
  }, [records, project]);

  // Highest average first; candidates with no assessed interview go last.
  const performance = useMemo(
    () =>
      buildPerformance(projectRecords).sort(
        (a, b) => (b.average ?? -1) - (a.average ?? -1) || a.name.localeCompare(b.name)
      ),
    [projectRecords]
  );

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return q ? performance.filter((p) => p.name.toLowerCase().includes(q)) : performance;
  }, [performance, search]);

  return (
    <Box
      sx={{
        pb: 1,
        maxHeight: "calc(100vh - 200px)",
        overflow: "auto",
      }}
    >
      <Box
        sx={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          flexWrap: "wrap",
          gap: 2,
          mb: 1.5,
        }}
      >
        <Box>
          <Typography variant="h6" sx={{ color: "#6846C6", fontWeight: 700 }}>
            Performance
          </Typography>
          <Typography variant="body2" sx={{ color: "#6b7280" }}>
            Score per candidate (assessments rated Good, out of {MAX_SCORE}) across their mock
            interviews, highest average first
          </Typography>
        </Box>
        <Box
          sx={{
            display: "flex",
            flexWrap: "wrap",
            gap: 1.5,
            width: { xs: "100%", sm: "auto" },
          }}
        >
          <TextField
            select
            size="small"
            label="Project Name"
            value={project}
            onChange={(e) => setProject(e.target.value)}
            sx={{ width: { xs: "100%", sm: 220 } }}
            SelectProps={{ displayEmpty: true }}
            InputLabelProps={{ shrink: true }}
          >
            <MenuItem value={ALL_PROJECTS}>All projects</MenuItem>
            {projectOptions.map((name) => (
              <MenuItem key={name.toLowerCase()} value={name}>
                {name}
              </MenuItem>
            ))}
          </TextField>
          <TextField
            size="small"
            label="Search candidate"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            sx={{ width: { xs: "100%", sm: 260 } }}
          />
        </Box>
      </Box>

      {error && (
        <Alert severity="error" sx={{ mb: 1.5 }}>
          {error}
        </Alert>
      )}

      {visible.length === 0 ? (
        <Box sx={{ py: 4, textAlign: "center", color: "#94a3b8" }}>
          <Typography variant="body1">
            {records.length === 0 ? "No mock interviews yet." : "No candidate matches your filters."}
          </Typography>
        </Box>
      ) : (
        <Box
          sx={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))",
            gap: 2,
          }}
        >
          {visible.map((p) => (
            <CandidateCard key={p.name.toLowerCase()} perf={p} />
          ))}
        </Box>
      )}
    </Box>
  );
};

export default MockInterviewPerformance;
