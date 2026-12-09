import React, { useEffect, useMemo, useState } from "react";
import axios from "axios";
import { Alert, Box, MenuItem, TextField, Typography } from "@mui/material";
import CloudIcon from "@mui/icons-material/Cloud";
import { PRISM_API_URL, PrismRecord } from "./prismShared";
import WordCloud, { WordCloudCard, buildWords, extractWords } from "./WordCloud";

const ALL_PRESENTERS = "";

// "Ghilly" page of the PRISM tile: word clouds of mentor and presenter names,
// and of the words used most in "Area of Improvement", filterable by presenter.
const PrismGhilly: React.FC = () => {
  const [records, setRecords] = useState<PrismRecord[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [presenter, setPresenter] = useState<string>(ALL_PRESENTERS);

  useEffect(() => {
    axios
      .get<PrismRecord[]>(PRISM_API_URL)
      .then((res) => setRecords(res.data))
      .catch(() => setError("Could not load PRISM records."));
  }, []);

  const mentorWords = useMemo(() => buildWords(records.map((r) => r.mentorName)), [records]);
  const presenterWords = useMemo(
    () => buildWords(records.map((r) => r.presenterName)),
    [records]
  );
  const presenterOptions = useMemo(
    () => presenterWords.map((w) => w.text).sort((a, b) => a.localeCompare(b)),
    [presenterWords]
  );
  const improvementWords = useMemo(() => {
    const key = presenter.toLowerCase();
    const selected = presenter
      ? records.filter((r) => (r.presenterName || "").trim().toLowerCase() === key)
      : records;
    return buildWords(extractWords(selected.map((r) => r.areaOfImprovement)));
  }, [records, presenter]);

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
          title="Mentor Name Word Cloud"
          description="Larger names mentored more PRISM sessions. Hover a name for its count."
          icon={<CloudIcon sx={{ color: "#6846C6" }} />}
        >
          <WordCloud
            words={mentorWords}
            unit={["PRISM entry", "PRISM entries"]}
            emptyMessage="No mentor names recorded yet."
            ariaLabel="Word cloud of mentor names"
          />
        </WordCloudCard>
        <WordCloudCard
          title="Presenter Name Word Cloud"
          description="Larger names presented in more PRISM sessions. Hover a name for its count."
          icon={<CloudIcon sx={{ color: "#6846C6" }} />}
        >
          <WordCloud
            words={presenterWords}
            unit={["PRISM entry", "PRISM entries"]}
            emptyMessage="No presenter names recorded yet."
            ariaLabel="Word cloud of presenter names"
          />
        </WordCloudCard>
      </Box>

      <Box sx={{ flex: "1 1 0", minHeight: 0, display: "flex" }}>
        <WordCloudCard
          title="Area of Improvement Word Cloud"
          description="Larger words appear more often in Area of Improvement. Hover a word for its count."
          icon={<CloudIcon sx={{ color: "#6846C6" }} />}
          action={
            <TextField
              select
              size="small"
              label="Presenter Name"
              value={presenter}
              onChange={(e) => setPresenter(e.target.value)}
              sx={{ minWidth: 220 }}
              SelectProps={{ displayEmpty: true }}
              InputLabelProps={{ shrink: true }}
            >
              <MenuItem value={ALL_PRESENTERS}>All presenters</MenuItem>
              {presenterOptions.map((name) => (
                <MenuItem key={name.toLowerCase()} value={name}>
                  {name}
                </MenuItem>
              ))}
            </TextField>
          }
        >
          <WordCloud
            words={improvementWords}
            unit={["mention", "mentions"]}
            emptyMessage={
              presenter
                ? `No area of improvement recorded for ${presenter}.`
                : "No area of improvement recorded yet."
            }
            ariaLabel="Word cloud of area of improvement words"
          />
        </WordCloudCard>
      </Box>
    </Box>
  );
};

export default PrismGhilly;
