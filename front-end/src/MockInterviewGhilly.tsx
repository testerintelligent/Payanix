import React, { useEffect, useMemo, useState } from "react";
import axios from "axios";
import { Alert, Box, MenuItem, TextField, Typography } from "@mui/material";
import CloudIcon from "@mui/icons-material/Cloud";
import { MOCK_INTERVIEW_API_URL, MockInterviewRecord } from "./mockInterviewShared";
import WordCloud, { WordCloudCard, buildWords, extractWords } from "./WordCloud";

const ALL_CANDIDATES = "";
const ALL_PROJECTS = "";

// "Ghilly" page of the Agal tile: word clouds of interviewer and candidate names,
// and of the words used most in "Detailed Feedback", filterable by project and candidate.
// With ownOnly it shows just the "Detailed Feedback" cloud, built from the
// logged-in user's own records (the server picks them).
type GhillyRecord = Pick<
  MockInterviewRecord,
  "forProject" | "interviewerName" | "candidateName" | "detailedFeedback"
>;

const MockInterviewGhilly: React.FC<{ ownOnly?: boolean }> = ({ ownOnly = false }) => {
  const [records, setRecords] = useState<GhillyRecord[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [project, setProject] = useState<string>(ALL_PROJECTS);
  const [candidate, setCandidate] = useState<string>(ALL_CANDIDATES);

  useEffect(() => {
    axios
      .get<GhillyRecord[]>(ownOnly ? `${MOCK_INTERVIEW_API_URL}/mine` : MOCK_INTERVIEW_API_URL)
      .then((res) => setRecords(res.data))
      .catch(() => setError("Could not load mock interview records."));
  }, [ownOnly]);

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
  const projectOptions = useMemo(
    () =>
      buildWords(records.map((r) => r.forProject))
        .map((w) => w.text)
        .sort((a, b) => a.localeCompare(b)),
    [records]
  );
  const feedbackWords = useMemo(() => {
    // An empty filter matches every record; otherwise names match ignoring case.
    const matches = (value: string | undefined | null, filter: string) =>
      !filter || (value || "").trim().toLowerCase() === filter.toLowerCase();
    const selected = records.filter(
      (r) => matches(r.forProject, project) && matches(r.candidateName, candidate)
    );
    return buildWords(extractWords(selected.map((r) => r.detailedFeedback)));
  }, [records, project, candidate]);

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

      {!ownOnly && (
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
      )}

      <Box sx={{ flex: "1 1 0", minHeight: 0, display: "flex" }}>
        <WordCloudCard
          title="Detailed Feedback Word Cloud"
          description={
            ownOnly
              ? "Larger words appear more often in your own Detailed Feedback. Hover a word for its count."
              : "Larger words appear more often in Detailed Feedback. Hover a word for its count."
          }
          icon={<CloudIcon sx={{ color: "#6846C6" }} />}
          action={
            <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1.5 }}>
              <TextField
                select
                size="small"
                label="Project Name"
                value={project}
                onChange={(e) => setProject(e.target.value)}
                sx={{ minWidth: 220 }}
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
              {!ownOnly && (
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
              )}
            </Box>
          }
        >
          <WordCloud
            words={feedbackWords}
            unit={["mention", "mentions"]}
            emptyMessage={
              ownOnly
                ? `No detailed feedback recorded for you${project ? ` in ${project}` : " yet"}.`
                : project || candidate
                ? `No detailed feedback recorded for ${[candidate, project].filter(Boolean).join(" in ")}.`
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
