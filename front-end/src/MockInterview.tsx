import React, { useEffect, useState } from "react";
import axios from "axios";
import {
  Alert,
  Autocomplete,
  Box,
  Button,
  Checkbox,
  ListItemText,
  MenuItem,
  Paper,
  TextField,
  Typography,
} from "@mui/material";
import {
  DETAILED_FEEDBACK_MAX,
  MOCK_INTERVIEW_API_URL,
  MockInterviewRecord,
  assessmentFields,
  assessmentOptions,
  interviewStreams,
  subStreamOptions,
} from "./mockInterviewShared";

// Today's date as YYYY-MM-DD in the user's local time zone
// (toISOString() would use UTC and can be off by a day).
const today = () => {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

const emptyForm = (): MockInterviewRecord => ({
  interviewDate: today(),
  forProject: "",
  interviewerName: "",
  candidateName: "",
  interviewStream: "",
  subStreams: [],
  communicationSkills: "",
  confidenceLevel: "",
  overallStatus: "",
  detailedFeedback: "",
});

// Converts a record loaded from the API into the form's shape.
const toFormValues = (r: MockInterviewRecord): MockInterviewRecord => ({
  ...emptyForm(),
  ...r,
  interviewDate: r.interviewDate ? r.interviewDate.slice(0, 10) : today(),
  forProject: r.forProject ?? "",
  subStreams: Array.isArray(r.subStreams) ? r.subStreams : [],
  detailedFeedback: r.detailedFeedback ?? "",
});

type NameKey = "forProject" | "interviewerName" | "candidateName";
type TextKey = Exclude<keyof MockInterviewRecord, "_id" | "subStreams">;

interface MockInterviewProps {
  // When set, the form edits this record instead of creating a new one.
  editingRecord?: MockInterviewRecord | null;
  // Called after an edit is saved or cancelled.
  onEditDone?: () => void;
}

const MockInterview: React.FC<MockInterviewProps> = ({ editingRecord, onEditDone }) => {
  const isEditing = Boolean(editingRecord?._id);
  const [form, setForm] = useState<MockInterviewRecord>(() =>
    editingRecord ? toFormValues(editingRecord) : emptyForm()
  );
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [nameOptions, setNameOptions] = useState<
    Record<"projectNames" | "interviewerNames" | "candidateNames", string[]>
  >({
    projectNames: [],
    interviewerNames: [],
    candidateNames: [],
  });

  // Loads previously saved project/interviewer/candidate names for autocomplete.
  // Failures are ignored: the fields still accept free text.
  const loadNameOptions = () =>
    axios
      .get(`${MOCK_INTERVIEW_API_URL}/names`)
      .then((res) =>
        setNameOptions({
          projectNames: res.data?.projectNames ?? [],
          interviewerNames: res.data?.interviewerNames ?? [],
          candidateNames: res.data?.candidateNames ?? [],
        })
      )
      .catch(() => {});

  useEffect(() => {
    loadNameOptions();
  }, []);

  useEffect(() => {
    setForm(editingRecord ? toFormValues(editingRecord) : emptyForm());
    setMessage(null);
  }, [editingRecord]);

  const handleChange = (field: TextKey) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm((f) => ({ ...f, [field]: e.target.value }));

  // Free-text field that suggests names from the database as the user types.
  // A searchable field also lists every saved option on click, with a dropdown
  // arrow, and narrows the list as the user types.
  const nameField = (field: NameKey, label: string, options: string[], searchable = false) => (
    <Autocomplete
      freeSolo
      autoHighlight
      openOnFocus={searchable}
      forcePopupIcon={searchable}
      options={options}
      inputValue={form[field]}
      onInputChange={(_, value) => setForm((f) => ({ ...f, [field]: value }))}
      filterOptions={(opts, { inputValue }) => {
        const q = inputValue.trim().toLowerCase();
        if (!q) return searchable ? opts : [];
        return opts.filter((o) => o.toLowerCase().includes(q));
      }}
      renderInput={(params) => <TextField {...params} label={label} size="small" required />}
    />
  );

  const selectField = (field: TextKey, label: string, options: readonly string[]) => (
    <TextField select label={label} size="small" required value={form[field]} onChange={handleChange(field)}>
      {options.map((o) => (
        <MenuItem key={o} value={o}>
          {o}
        </MenuItem>
      ))}
    </TextField>
  );

  const isValid =
    form.interviewDate &&
    form.forProject.trim() &&
    form.interviewerName.trim() &&
    form.candidateName.trim() &&
    form.interviewStream &&
    assessmentFields.every(({ key }) => form[key]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isValid) return;
    setSaving(true);
    setMessage(null);
    const payload = {
      interviewDate: form.interviewDate,
      forProject: form.forProject.trim(),
      interviewerName: form.interviewerName.trim(),
      candidateName: form.candidateName.trim(),
      interviewStream: form.interviewStream,
      subStreams: form.subStreams,
      communicationSkills: form.communicationSkills,
      confidenceLevel: form.confidenceLevel,
      overallStatus: form.overallStatus,
      detailedFeedback: form.detailedFeedback.trim(),
    };
    try {
      if (isEditing) {
        await axios.put(`${MOCK_INTERVIEW_API_URL}/${editingRecord!._id}`, payload);
        onEditDone?.();
        return;
      }
      await axios.post(MOCK_INTERVIEW_API_URL, payload);
      setMessage({ type: "success", text: "Mock interview feedback saved." });
      setForm(emptyForm());
      loadNameOptions();
    } catch (err: any) {
      setMessage({
        type: "error",
        text: err?.response?.data?.error || "Could not save mock interview feedback.",
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Box sx={{ mt: 2 }}>
      <Typography variant="h6" sx={{ color: "#6846C6", fontWeight: 700, mb: 2 }}>
        {isEditing ? "Edit Mock Interview Feedback" : "AGAL - Mock Interview Feedback Form- A little light of feedback shows you the way"}
      </Typography>

      <Paper
        component="form"
        onSubmit={handleSubmit}
        sx={{
          p: 3,
          mb: 3,
          borderRadius: 3,
          border: "1px solid #E7E3F1",
          boxShadow: "0 4px 24px rgba(0, 106, 113, 0.08)",
        }}
      >
        <Box
          sx={{
            display: "grid",
            gridTemplateColumns: { xs: "1fr", sm: "repeat(2, 1fr)", md: "repeat(6, 1fr)" },
            gap: 2,
          }}
        >
          <TextField
            label="Date of Interview"
            type="date"
            size="small"
            required
            value={form.interviewDate}
            onChange={handleChange("interviewDate")}
            InputLabelProps={{ shrink: true }}
          />
          {nameField("forProject", "For Project", nameOptions.projectNames, true)}
          {nameField("interviewerName", "Interviewer Name", nameOptions.interviewerNames)}
          {nameField("candidateName", "Candidate Name", nameOptions.candidateNames)}
          {selectField("interviewStream", "Interview Stream", interviewStreams)}
          <TextField
            select
            label="Sub Stream"
            size="small"
            value={form.subStreams}
            onChange={(e) => {
              const value = e.target.value as unknown as string[] | string;
              const picked = typeof value === "string" ? value.split(",") : value;
              // Keep the defined option order.
              setForm((f) => ({ ...f, subStreams: subStreamOptions.filter((o) => picked.includes(o)) }));
            }}
            SelectProps={{
              multiple: true,
              renderValue: (selected) => (selected as string[]).join(", "),
              MenuProps: { PaperProps: { sx: { maxHeight: 360 } } },
            }}
          >
            {subStreamOptions.map((o) => (
              <MenuItem key={o} value={o} dense>
                <Checkbox
                  size="small"
                  checked={form.subStreams.includes(o)}
                  sx={{ p: 0.5, mr: 1, color: "#6846C6", "&.Mui-checked": { color: "#6846C6" } }}
                />
                <ListItemText primary={o} />
              </MenuItem>
            ))}
          </TextField>
        </Box>

        <Typography variant="subtitle2" sx={{ color: "#6846C6", fontWeight: 700, mt: 3, mb: 1.5 }}>
          Assessment
        </Typography>
        <Box
          sx={{
            display: "grid",
            gridTemplateColumns: { xs: "1fr", sm: "repeat(3, 1fr)" },
            gap: 2,
          }}
        >
          {assessmentFields.map(({ key, label }) => (
            <React.Fragment key={key}>{selectField(key, label, assessmentOptions)}</React.Fragment>
          ))}
        </Box>

        <TextField
          label="Detailed Feedback"
          multiline
          minRows={5}
          fullWidth
          size="small"
          value={form.detailedFeedback}
          onChange={handleChange("detailedFeedback")}
          inputProps={{ maxLength: DETAILED_FEEDBACK_MAX }}
          helperText={`${form.detailedFeedback.length}/${DETAILED_FEEDBACK_MAX}`}
          sx={{ mt: 3 }}
        />

        <Box sx={{ display: "flex", justifyContent: "flex-end", gap: 1, mt: 2 }}>
          {isEditing ? (
            <Button variant="outlined" onClick={() => onEditDone?.()} disabled={saving}>
              Cancel
            </Button>
          ) : (
            <Button
              variant="outlined"
              onClick={() => {
                setForm(emptyForm());
                setMessage(null);
              }}
              disabled={saving}
            >
              Clear
            </Button>
          )}
          <Button
            type="submit"
            variant="contained"
            disabled={!isValid || saving}
            sx={{ bgcolor: "#6846C6", "&:hover": { bgcolor: "#5636B0" } }}
          >
            {saving ? "Saving..." : isEditing ? "Update" : "Submit"}
          </Button>
        </Box>

        {message && (
          <Alert severity={message.type} sx={{ mt: 2 }} onClose={() => setMessage(null)}>
            {message.text}
          </Alert>
        )}
      </Paper>
    </Box>
  );
};

export default MockInterview;
