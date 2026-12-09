import React, { useEffect, useMemo, useState } from "react";
import axios from "axios";
import { Alert, Box, Paper, Typography } from "@mui/material";
import CloudIcon from "@mui/icons-material/Cloud";
import { PRISM_API_URL, PrismRecord } from "./prismShared";
import WordCloud, { buildWords } from "./WordCloud";

// "Ghilly" page of the PRISM tile: word cloud of mentor names.
const PrismGhilly: React.FC = () => {
  const [records, setRecords] = useState<PrismRecord[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    axios
      .get<PrismRecord[]>(PRISM_API_URL)
      .then((res) => setRecords(res.data))
      .catch(() => setError("Could not load PRISM records."));
  }, []);

  const words = useMemo(() => buildWords(records.map((r) => r.mentorName)), [records]);

  return (
    <Box
      sx={{
        pb: 1,
        height: "calc(100vh - 40px)",
        boxSizing: "border-box",
        display: "flex",
        flexDirection: "column",
        overflow: "hidden",
      }}
    >
      <Box sx={{ mb: 1.5, flex: "0 0 auto" }}>
        <Typography variant="h6" sx={{ color: "#6846C6", fontWeight: 700 }}>
          Ghilly
        </Typography>
      </Box>

      {error && (
        <Alert severity="error" sx={{ mb: 1.5 }}>
          {error}
        </Alert>
      )}

      <Paper
        elevation={0}
        sx={{
          p: 2,
          borderRadius: 3,
          border: "1px solid #E7E3F1",
          boxShadow: "0 4px 24px rgba(0, 106, 113, 0.12)",
          background: "#ffffff",
          flex: "4 1 0",
          minHeight: 0,
          overflow: "auto",
          display: "flex",
          flexDirection: "column",
        }}
      >
        <Box sx={{ display: "flex", alignItems: "center", gap: 1, mb: 0.5, flex: "0 0 auto" }}>
          <CloudIcon sx={{ color: "#6846C6" }} />
          <Typography variant="subtitle1" sx={{ fontWeight: 700, color: "#2d2540" }}>
            Mentor Name Word Cloud
          </Typography>
        </Box>
        <Typography variant="body2" sx={{ color: "#6b7280", mb: 1, flex: "0 0 auto" }}>
          Larger names mentored more PRISM sessions. Hover a name for its count.
        </Typography>
        <Box sx={{ flex: "1 1 auto", minHeight: 0 }}>
          <WordCloud
            words={words}
            unit={["PRISM entry", "PRISM entries"]}
            emptyMessage="No mentor names recorded yet."
            ariaLabel="Word cloud of mentor names"
          />
        </Box>
      </Paper>
      <Box sx={{ flex: "1 1 0" }} />
    </Box>
  );
};

export default PrismGhilly;
