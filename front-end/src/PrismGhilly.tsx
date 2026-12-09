import React, { useEffect, useMemo, useState } from "react";
import axios from "axios";
import { Alert, Box, Typography } from "@mui/material";
import CloudIcon from "@mui/icons-material/Cloud";
import { PRISM_API_URL, PrismRecord } from "./prismShared";
import WordCloud, { WordCloudCard, buildWords } from "./WordCloud";

// "Ghilly" page of the PRISM tile: word clouds of mentor and presenter names.
const PrismGhilly: React.FC = () => {
  const [records, setRecords] = useState<PrismRecord[]>([]);
  const [error, setError] = useState<string | null>(null);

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
          flex: "4 1 0",
          minHeight: 0,
          display: "flex",
          flexDirection: { xs: "column", md: "row" },
          gap: 2,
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
      <Box sx={{ flex: "1 1 0" }} />
    </Box>
  );
};

export default PrismGhilly;
