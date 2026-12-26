import React, { useEffect, useMemo, useState } from "react";
import axios from "axios";
import { Alert, Box, MenuItem, TextField, Typography } from "@mui/material";
import CloudIcon from "@mui/icons-material/Cloud";
import { PRISM_API_URL, PrismRecord } from "./prismShared";
import WordCloud, { WordCloudCard, buildWords, extractWords } from "./WordCloud";

const ALL_PRESENTERS = "";
const ALL_PROJECTS = "";

// "Ghilly" page of the PRISM tile: word clouds of mentor and presenter names,
// and of the words used most in "Area of Improvement", filterable by project and presenter.
// With ownOnly it shows just the "Area of Improvement" cloud, built from the
// logged-in user's own records (the server picks them).
type GhillyRecord = Pick<
  PrismRecord,
  "projectName" | "presenterName" | "mentorName" | "areaOfImprovement"
>;

const PrismGhilly: React.FC<{ ownOnly?: boolean }> = ({ ownOnly = false }) => {
  const [records, setRecords] = useState<GhillyRecord[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [project, setProject] = useState<string>(ALL_PROJECTS);
  const [presenter, setPresenter] = useState<string>(ALL_PRESENTERS);

  useEffect(() => {
    axios
      .get<GhillyRecord[]>(ownOnly ? `${PRISM_API_URL}/mine` : PRISM_API_URL)
      .then((res) => setRecords(res.data))
      .catch(() => setError("Could not load PRISM records."));
  }, [ownOnly]);

  const mentorWords = useMemo(() => buildWords(records.map((r) => r.mentorName)), [records]);
  const presenterWords = useMemo(
    () => buildWords(records.map((r) => r.presenterName)),
    [records]
  );
  const presenterOptions = useMemo(
    () => presenterWords.map((w) => w.text).sort((a, b) => a.localeCompare(b)),
    [presenterWords]
  );
  const projectOptions = useMemo(
    () =>
      buildWords(records.map((r) => r.projectName))
        .map((w) => w.text)
        .sort((a, b) => a.localeCompare(b)),
    [records]
  );
  const improvementWords = useMemo(() => {
    // An empty filter matches every record; otherwise names match ignoring case.
    const matches = (value: string | undefined | null, filter: string) =>
      !filter || (value || "").trim().toLowerCase() === filter.toLowerCase();
    const selected = records.filter(
      (r) => matches(r.projectName, project) && matches(r.presenterName, presenter)
    );
    return buildWords(extractWords(selected.map((r) => r.areaOfImprovement)));
  }, [records, project, presenter]);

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
      )}

      <Box sx={{ flex: "1 1 0", minHeight: 0, display: "flex" }}>
        <WordCloudCard
          title="Area of Improvement Word Cloud"
          description={
            ownOnly
              ? "Larger words appear more often in your own Area of Improvement feedback. Hover a word for its count."
              : "Larger words appear more often in Area of Improvement. Hover a word for its count."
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
              )}
            </Box>
          }
        >
          <WordCloud
            words={improvementWords}
            unit={["mention", "mentions"]}
            emptyMessage={
              ownOnly
                ? `No area of improvement recorded for you${project ? ` in ${project}` : " yet"}.`
                : project || presenter
                ? `No area of improvement recorded for ${[presenter, project].filter(Boolean).join(" in ")}.`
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
