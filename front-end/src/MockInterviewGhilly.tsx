import React, { useEffect, useMemo, useState } from "react";
import axios from "axios";
import { Alert, Box, Paper, Typography } from "@mui/material";
import CloudIcon from "@mui/icons-material/Cloud";
import { MOCK_INTERVIEW_API_URL, MockInterviewRecord } from "./mockInterviewShared";
import WordCloud, { buildWords } from "./WordCloud";

// "Ghilly" page of the Agal tile: word cloud of interviewer names.
const MockInterviewGhilly: React.FC = () => {
  const [records, setRecords] = useState<MockInterviewRecord[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    axios
      .get<MockInterviewRecord[]>(MOCK_INTERVIEW_API_URL)
      .then((res) => setRecords(res.data))
      .catch(() => setError("Could not load mock interview records."));
  }, []);

  const words = useMemo(() => buildWords(records.map((r) => r.interviewerName)), [records]);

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
            Interviewer Name Word Cloud
          </Typography>
        </Box>
        <Typography variant="body2" sx={{ color: "#6b7280", mb: 1, flex: "0 0 auto" }}>
          Larger names conducted more mock interviews. Hover a name for its count.
        </Typography>
        <Box sx={{ flex: "1 1 auto", minHeight: 0 }}>
          <WordCloud
            words={words}
            unit={["mock interview", "mock interviews"]}
            emptyMessage="No interviewer names recorded yet."
            ariaLabel="Word cloud of interviewer names"
          />
        </Box>
      </Paper>
      <Box sx={{ flex: "1 1 0" }} />
    </Box>
  );
};

export default MockInterviewGhilly;
