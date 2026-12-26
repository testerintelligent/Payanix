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
  PRISM_API_URL,
  PrismRecord,
  formatSessionDate,
  ratingFields,
  ratingOptions,
  totalScore,
} from "./prismShared";
import { buildWords } from "./WordCloud";

const ALL_PROJECTS = "";

// Highest possible TotalScore: every rating field at the top rating.
const MAX_TOTAL_SCORE = ratingFields.length * Math.max(...ratingOptions);

interface ResourcePerformance {
  name: string;
  sessions: number; // all entries for this presenter
  scores: { date: string; score: number }[]; // scored entries, oldest first
  average: number | null;
  best: number | null;
  latest: number | null;
  change: number | null; // latest minus previous scored session
}

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join("");

const buildPerformance = (records: PrismRecord[]): ResourcePerformance[] => {
  const byName = new Map<string, PrismRecord[]>();
  records.forEach((r) => {
    const name = (r.presenterName || "").trim();
    if (!name) return;
    // Group case-insensitively so "john" and "John" are one resource.
    const key = name.toLowerCase();
    if (!byName.has(key)) byName.set(key, []);
    byName.get(key)!.push(r);
  });

  return Array.from(byName.values()).map((entries) => {
    const scores = entries
      .map((r) => ({ date: r.sessionDate, score: totalScore(r) }))
      .filter((s): s is { date: string; score: number } => s.score !== null)
      .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
    const values = scores.map((s) => s.score);
    const average = values.length
      ? Math.round((values.reduce((a, b) => a + b, 0) / values.length) * 10) / 10
      : null;
    return {
      name: entries[0].presenterName.trim(),
      sessions: entries.length,
      scores,
      average,
      best: values.length ? Math.max(...values) : null,
      latest: values.length ? values[values.length - 1] : null,
      change:
        values.length > 1 ? values[values.length - 1] - values[values.length - 2] : null,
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

const ResourceCard: React.FC<{ perf: ResourcePerformance }> = ({ perf }) => {
  const { change } = perf;
  const changeColor =
    change === null || change === 0 ? "#6b7280" : change > 0 ? "#2e7d32" : "#c62828";
  const lastDate = perf.scores.length
    ? formatSessionDate(perf.scores[perf.scores.length - 1].date)
    : null;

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
            {perf.sessions} session{perf.sessions === 1 ? "" : "s"}
            {lastDate ? ` · last scored ${lastDate}` : ""}
          </Typography>
        </Box>
      </Box>

      <Box sx={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: 2 }}>
        <Box>
          <Typography variant="caption" sx={{ color: "#6b7280", fontWeight: 600 }}>
            Average TotalScore
          </Typography>
          <Typography variant="h4" sx={{ fontWeight: 800, color: "#2d2540", lineHeight: 1.1 }}>
            {perf.average ?? "-"}
            <Typography component="span" variant="body2" sx={{ color: "#94a3b8", fontWeight: 600 }}>
              {" "}
              / {MAX_TOTAL_SCORE}
            </Typography>
          </Typography>
        </Box>
        {perf.scores.length > 1 && (
          <Sparkline
            data={perf.scores.map((s) => s.score)}
            ariaLabel={`TotalScore trend for ${perf.name}`}
          />
        )}
      </Box>

      <LinearProgress
        variant="determinate"
        value={perf.average === null ? 0 : (perf.average / MAX_TOTAL_SCORE) * 100}
        sx={{
          height: 6,
          borderRadius: 3,
          bgcolor: "#EEEAF7",
          "& .MuiLinearProgress-bar": { bgcolor: "#6846C6", borderRadius: 3 },
        }}
      />

      <Divider />

      <Box sx={{ display: "flex", alignItems: "center" }}>
        <Metric label="Hours Spent" value={perf.sessions * HOURS_PER_SESSION} />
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
    </Paper>
  );
};

const PrismPerformance: React.FC = () => {
  const [records, setRecords] = useState<PrismRecord[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [project, setProject] = useState<string>(ALL_PROJECTS);

  useEffect(() => {
    axios
      .get<PrismRecord[]>(PRISM_API_URL)
      .then((res) => setRecords(res.data))
      .catch(() => setError("Could not load PRISM records."));
  }, []);

  // Distinct project names, grouped case-insensitively, A to Z.
  const projectOptions = useMemo(
    () =>
      buildWords(records.map((r) => r.projectName))
        .map((w) => w.text)
        .sort((a, b) => a.localeCompare(b)),
    [records]
  );

  // Filtered before scoring, so every figure on a card covers only the selected project.
  const projectRecords = useMemo(() => {
    const key = project.toLowerCase();
    return project
      ? records.filter((r) => (r.projectName || "").trim().toLowerCase() === key)
      : records;
  }, [records, project]);

  // Highest average first; resources with no scored session go last.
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
            TotalScore per presenter across their PRISM sessions, highest average first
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
            label="Search presenter"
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
            {records.length === 0 ? "No PRISM entries yet." : "No presenter matches your filters."}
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
            <ResourceCard key={p.name.toLowerCase()} perf={p} />
          ))}
        </Box>
      )}
    </Box>
  );
};

export default PrismPerformance;
