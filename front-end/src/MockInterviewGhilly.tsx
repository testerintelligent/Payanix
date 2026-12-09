import React, { useEffect, useMemo, useState } from "react";
import axios from "axios";
import { Alert, Box, MenuItem, TextField, Typography } from "@mui/material";
import CloudIcon from "@mui/icons-material/Cloud";
import { MOCK_INTERVIEW_API_URL, MockInterviewRecord } from "./mockInterviewShared";
import WordCloud, { WordCloudCard, buildWords, extractWords } from "./WordCloud";

const ALL_CANDIDATES = "";

// "Ghilly" page of the Agal tile: word clouds of interviewer and candidate names,
// and of the words used most in "Detailed Feedback", filterable by candidate.
const MockInterviewGhilly: React.FC = () => {
  const [records, setRecords] = useState<MockInterviewRecord[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [candidate, setCandidate] = useState<string>(ALL_CANDIDATES);

  useEffect(() => {
    axios
      .get<MockInterviewRecord[]>(MOCK_INTERVIEW_API_URL)
      .then((res) => setRecords(res.data))
      .catch(() => setError("Could not load mock interview records."));
  }, []);

  const interviewerWords = useMemo(
    () => buildWords(records.map((r) => r.interviewerName)),
    [records]
  );
  const candidateWords = useMemo(
    () => buildWords(records.map((r) => r.candidateName)),
    [records]
  );
  const candidateOptions = useMemo(
    () => candidateWords.map((w) => w.text).sort((a, b) => a.localeCompare(b)),
    [candidateWords]
  );
  const feedbackWords = useMemo(() => {
    const key = candidate.toLowerCase();
    const selected = candidate
      ? records.filter((r) => (r.candidateName || "").trim().toLowerCase() === key)
      : records;
    return buildWords(extractWords(selected.map((r) => r.detailedFeedback)));
  }, [records, candidate]);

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

      <Box
        sx={{
          flex: "1 1 0",
          minHeight: 0,
          display: "flex",
          flexDirection: { xs: "column", md: "row" },
          gap: 2,
          mb: 2,
        }}
      >
        <WordCloudCard
          title="Interviewer Name Word Cloud"
          description="Larger names conducted more mock interviews. Hover a name for its count."
          icon={<CloudIcon sx={{ color: "#6846C6" }} />}
        >
          <WordCloud
            words={interviewerWords}
            unit={["mock interview", "mock interviews"]}
            emptyMessage="No interviewer names recorded yet."
            ariaLabel="Word cloud of interviewer names"
          />
        </WordCloudCard>
        <WordCloudCard
          title="Candidate Name Word Cloud"
          description="Larger names attended more mock interviews. Hover a name for its count."
          icon={<CloudIcon sx={{ color: "#6846C6" }} />}
        >
          <WordCloud
            words={candidateWords}
            unit={["mock interview", "mock interviews"]}
            emptyMessage="No candidate names recorded yet."
            ariaLabel="Word cloud of candidate names"
          />
        </WordCloudCard>
      </Box>

      <Box sx={{ flex: "1 1 0", minHeight: 0, display: "flex" }}>
        <WordCloudCard
          title="Detailed Feedback Word Cloud"
          description="Larger words appear more often in Detailed Feedback. Hover a word for its count."
          icon={<CloudIcon sx={{ color: "#6846C6" }} />}
          action={
            <TextField
              select
              size="small"
              label="Candidate Name"
              value={candidate}
              onChange={(e) => setCandidate(e.target.value)}
              sx={{ minWidth: 220 }}
              SelectProps={{ displayEmpty: true }}
              InputLabelProps={{ shrink: true }}
            >
              <MenuItem value={ALL_CANDIDATES}>All candidates</MenuItem>
              {candidateOptions.map((name) => (
                <MenuItem key={name.toLowerCase()} value={name}>
                  {name}
                </MenuItem>
              ))}
            </TextField>
          }
        >
          <WordCloud
            words={feedbackWords}
            unit={["mention", "mentions"]}
            emptyMessage={
              candidate
                ? `No detailed feedback recorded for ${candidate}.`
                : "No detailed feedback recorded yet."
            }
            ariaLabel="Word cloud of detailed feedback words"
          />
        </WordCloudCard>
      </Box>
    </Box>
  );
};

export default MockInterviewGhilly;
