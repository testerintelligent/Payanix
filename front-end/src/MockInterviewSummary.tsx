import React, { useEffect, useMemo, useState } from "react";
import axios from "axios";
import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  MenuItem,
  Paper,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Tooltip,
  Typography,
} from "@mui/material";
import EditIcon from "@mui/icons-material/Edit";
import DeleteIcon from "@mui/icons-material/Delete";
import VisibilityIcon from "@mui/icons-material/Visibility";
import DownloadIcon from "@mui/icons-material/Download";
import { exportToExcel } from "./exportToExcel";
import {
  MOCK_INTERVIEW_API_URL,
  MockInterviewRecord,
  assessmentFields,
  assessmentOptions,
  formatInterviewDate,
  interviewStreams,
  subStreamOptions,
} from "./mockInterviewShared";
import { useElementHeight } from "./useElementHeight";

type FilterKey =
  | "interviewDate"
  | "forProject"
  | "interviewerName"
  | "candidateName"
  | "interviewStream"
  | "subStream"
  | (typeof assessmentFields)[number]["key"];

const EMPTY_FILTERS: Record<FilterKey, string> = {
  interviewDate: "",
  forProject: "",
  interviewerName: "",
  candidateName: "",
  interviewStream: "",
  subStream: "",
  communicationSkills: "",
  confidenceLevel: "",
  overallStatus: "",
};

const contains = (value: unknown, query: string) =>
  String(value ?? "").toLowerCase().includes(query.trim().toLowerCase());

// Interview dates are stored as midnight UTC; compare on the YYYY-MM-DD part.
const interviewDay = (value: string) => {
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? "" : d.toISOString().slice(0, 10);
};

const subStreamText = (r: MockInterviewRecord) => (r.subStreams ?? []).join(", ");

const matchesFilters = (r: MockInterviewRecord, f: Record<FilterKey, string>) =>
  (!f.interviewDate || interviewDay(r.interviewDate) === f.interviewDate) &&
  (!f.forProject || contains(r.forProject, f.forProject)) &&
  (!f.interviewerName || contains(r.interviewerName, f.interviewerName)) &&
  (!f.candidateName || contains(r.candidateName, f.candidateName)) &&
  (!f.interviewStream || r.interviewStream === f.interviewStream) &&
  (!f.subStream || (r.subStreams ?? []).includes(f.subStream)) &&
  assessmentFields.every(({ key }) => !f[key] || r[key] === f[key]);

// Placeholder shown in an empty select filter.
const renderSelectValue = (selected: unknown) =>
  selected === "" ? (
    <Box component="span" sx={{ color: "#999", fontStyle: "italic" }}>
      Filter
    </Box>
  ) : (
    String(selected)
  );

// Colour for "Good" / "Needs Improvement" values.
const assessmentColor = (value: string) =>
  value === "Good" ? "#2E7D32" : value === "Needs Improvement" ? "#C62828" : undefined;

interface MockInterviewSummaryProps {
  onEdit: (record: MockInterviewRecord) => void;
  // Hides the Edit/Delete actions (Manager role: view only).
  readOnly?: boolean;
}

const MockInterviewSummary: React.FC<MockInterviewSummaryProps> = ({ onEdit, readOnly = false }) => {
  const [records, setRecords] = useState<MockInterviewRecord[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [viewing, setViewing] = useState<MockInterviewRecord | null>(null);
  const [deleting, setDeleting] = useState<MockInterviewRecord | null>(null);
  const [deleteInProgress, setDeleteInProgress] = useState(false);
  const [filters, setFilters] = useState<Record<FilterKey, string>>(EMPTY_FILTERS);
  const [labelRowRef, labelRowHeight] = useElementHeight<HTMLTableRowElement>();

  const setFilter = (key: FilterKey, value: string) => setFilters((f) => ({ ...f, [key]: value }));
  const hasFilters = Object.values(filters).some(Boolean);

  const filteredRecords = useMemo(
    () => records.filter((r) => matchesFilters(r, filters)),
    [records, filters]
  );

  const textFilter = (key: FilterKey, type: "text" | "date" = "text") => (
    <TextField
      size="small"
      variant="outlined"
      type={type}
      placeholder={type === "date" ? undefined : "Filter"}
      value={filters[key]}
      onChange={(e) => setFilter(key, e.target.value)}
      fullWidth
      inputProps={{ "aria-label": `Filter by ${key}` }}
    />
  );

  const selectFilter = (key: FilterKey, options: readonly string[]) => (
    <TextField
      size="small"
      select
      variant="outlined"
      value={filters[key]}
      onChange={(e) => setFilter(key, e.target.value)}
      fullWidth
      SelectProps={{ displayEmpty: true, renderValue: renderSelectValue }}
      inputProps={{ "aria-label": `Filter by ${key}` }}
    >
      <MenuItem value="">All</MenuItem>
      {options.map((o) => (
        <MenuItem key={o} value={o}>
          {o}
        </MenuItem>
      ))}
    </TextField>
  );

  const handleConfirmDelete = async () => {
    if (!deleting?._id) return;
    setDeleteInProgress(true);
    setError(null);
    try {
      await axios.delete(`${MOCK_INTERVIEW_API_URL}/${deleting._id}`);
      setRecords((rs) => rs.filter((r) => r._id !== deleting._id));
      setDeleting(null);
    } catch (err: any) {
      setError(err?.response?.data?.error || "Could not delete the mock interview feedback.");
      setDeleting(null);
    } finally {
      setDeleteInProgress(false);
    }
  };

  useEffect(() => {
    axios
      .get<MockInterviewRecord[]>(MOCK_INTERVIEW_API_URL)
      .then((res) => setRecords(res.data))
      .catch(() => setError("Could not load mock interview feedback."));
  }, []);

  const detailRows: [string, React.ReactNode][] = viewing
    ? [
        ["Date of Interview", formatInterviewDate(viewing.interviewDate)],
        ["For Project", viewing.forProject || "-"],
        ["Interviewer Name", viewing.interviewerName],
        ["Candidate Name", viewing.candidateName],
        ["Interview Stream", viewing.interviewStream],
        ["Sub Stream", subStreamText(viewing) || "-"],
        ...assessmentFields.map(({ key, label }) => [label, viewing[key] || "-"] as [string, React.ReactNode]),
        ["Detailed Feedback", viewing.detailedFeedback || "-"],
      ]
    : [];

  // Exports every record (ignoring the table filters) with readable column names.
  const handleExport = () =>
    exportToExcel(
      records.map((r) => ({
        "Date of Interview": formatInterviewDate(r.interviewDate),
        "For Project": r.forProject || "",
        "Interviewer Name": r.interviewerName,
        "Candidate Name": r.candidateName,
        "Interview Stream": r.interviewStream,
        "Sub Stream": subStreamText(r),
        ...Object.fromEntries(assessmentFields.map(({ key, label }) => [label, r[key] || ""])),
        "Detailed Feedback": r.detailedFeedback || "",
      })),
      "mock_interview_feedback.xlsx",
      "Mock Interviews"
    );

  const columnCount = 8 + assessmentFields.length;

  return (
    <Box sx={{ mt: 2 }}>
      <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", mb: 2 }}>
        <Typography variant="h6" sx={{ color: "#6846C6", fontWeight: 700 }}>
          AGAL - Mock Interview Summary
        </Typography>
        <Button
          variant="contained"
          size="small"
          disableElevation
          startIcon={<DownloadIcon />}
          onClick={handleExport}
          disabled={records.length === 0}
          sx={{
            backgroundColor: "#F0EBFB",
            color: "#4E2FA8",
            "&:hover": { backgroundColor: "#E3D7F8" },
          }}
        >
          Export to Excel
        </Button>
      </Box>

      {error && (
        <Alert severity="error" sx={{ mb: 2 }}>
          {error}
        </Alert>
      )}

      <TableContainer
        component={Paper}
        sx={{
          borderRadius: 3,
          border: "1px solid #E7E3F1",
          maxHeight: "calc(100vh - 110px)",
          overflowY: "auto",
          scrollbarWidth: "thin",
          // Same compact layout as the PRISM Summary table.
          "--table-header-padding": "4px 7px",
          "&& .MuiTableRow-root": { height: 38 },
          "&& .MuiTableCell-head": { fontSize: "calc(0.56rem + 2pt)" },
          "&& .MuiTableCell-body": { fontSize: "calc(0.574rem + 2pt)", py: "4px", px: "7px" },
          "&& .MuiIconButton-root": { p: "2px" },
          "&& .MuiIconButton-root .MuiSvgIcon-root": { fontSize: "0.875rem" },
        }}
      >
        <Table size="small">
          <TableHead>
            <TableRow
              ref={labelRowRef}
              sx={{
                "& .MuiTableCell-root": { position: "sticky", top: 0, zIndex: 3, backgroundColor: "#ffffff" },
              }}
            >
              <TableCell sx={{ fontWeight: 700 }}>Date of Interview</TableCell>
              <TableCell sx={{ fontWeight: 700 }}>For Project</TableCell>
              <TableCell sx={{ fontWeight: 700 }}>Interviewer Name</TableCell>
              <TableCell sx={{ fontWeight: 700 }}>Candidate Name</TableCell>
              <TableCell sx={{ fontWeight: 700 }}>Interview Stream</TableCell>
              <TableCell sx={{ fontWeight: 700 }}>Sub Stream</TableCell>
              {assessmentFields.map(({ key, label }) => (
                <TableCell key={key} sx={{ fontWeight: 700 }}>
                  {label}
                </TableCell>
              ))}
              <TableCell sx={{ fontWeight: 700 }}>Detailed Feedback</TableCell>
              <TableCell sx={{ fontWeight: 700 }} align="center">
                Actions
              </TableCell>
            </TableRow>
            <TableRow
              sx={{
                "& .MuiTableCell-root": {
                  position: "sticky",
                  top: labelRowHeight,
                  zIndex: 2,
                  backgroundColor: "#FBFAFE",
                },
                "& .MuiInputBase-root": { height: 24, fontSize: "calc(8.5px + 2pt)" },
                "& .MuiInputBase-input": { padding: "4px 6px" },
                "& .MuiSelect-select": { padding: "4px 6px" },
                "& .MuiButton-root": { fontSize: "calc(0.56rem + 2pt)", minWidth: 0, py: 0 },
              }}
            >
              <TableCell sx={{ minWidth: 140 }}>{textFilter("interviewDate", "date")}</TableCell>
              <TableCell sx={{ minWidth: 130 }}>{textFilter("forProject")}</TableCell>
              <TableCell sx={{ minWidth: 130 }}>{textFilter("interviewerName")}</TableCell>
              <TableCell sx={{ minWidth: 130 }}>{textFilter("candidateName")}</TableCell>
              <TableCell sx={{ minWidth: 140 }}>{selectFilter("interviewStream", interviewStreams)}</TableCell>
              <TableCell sx={{ minWidth: 150 }}>{selectFilter("subStream", subStreamOptions)}</TableCell>
              {assessmentFields.map(({ key }) => (
                <TableCell key={key} sx={{ minWidth: 140 }}>
                  {selectFilter(key, assessmentOptions)}
                </TableCell>
              ))}
              {/* Detailed Feedback: no filter */}
              <TableCell />
              <TableCell align="center">
                <Button
                  size="small"
                  onClick={() => setFilters(EMPTY_FILTERS)}
                  disabled={!hasFilters}
                  sx={{ color: "#6846C6", textTransform: "none" }}
                >
                  Clear
                </Button>
              </TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {filteredRecords.length === 0 ? (
              <TableRow>
                <TableCell colSpan={columnCount} align="center" sx={{ color: "#6B7280" }}>
                  {records.length === 0 ? "No mock interview feedback yet" : "No entries match the filters"}
                </TableCell>
              </TableRow>
            ) : (
              filteredRecords.map((r) => (
                <TableRow key={r._id} hover>
                  <TableCell>{formatInterviewDate(r.interviewDate)}</TableCell>
                  <TableCell>{r.forProject || "-"}</TableCell>
                  <TableCell>{r.interviewerName}</TableCell>
                  <TableCell>{r.candidateName}</TableCell>
                  <TableCell>{r.interviewStream}</TableCell>
                  <TableCell sx={{ maxWidth: 220 }}>{subStreamText(r) || "-"}</TableCell>
                  {assessmentFields.map(({ key }) => (
                    <TableCell
                      key={key}
                      sx={{ whiteSpace: "nowrap", fontWeight: 600, color: assessmentColor(r[key]) }}
                    >
                      {r[key] || "-"}
                    </TableCell>
                  ))}
                  <TableCell
                    sx={{
                      minWidth: 200,
                      maxWidth: 320,
                      whiteSpace: "nowrap",
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                    }}
                  >
                    {r.detailedFeedback || "-"}
                  </TableCell>
                  <TableCell align="center" sx={{ whiteSpace: "nowrap" }}>
                    <Tooltip title="View">
                      <IconButton size="small" onClick={() => setViewing(r)} sx={{ color: "#6846C6" }}>
                        <VisibilityIcon fontSize="small" />
                      </IconButton>
                    </Tooltip>
                    {!readOnly && (
                      <>
                        <Tooltip title="Edit">
                          <IconButton size="small" onClick={() => onEdit(r)} sx={{ color: "#6846C6" }}>
                            <EditIcon fontSize="small" />
                          </IconButton>
                        </Tooltip>
                        <Tooltip title="Delete">
                          <IconButton size="small" onClick={() => setDeleting(r)} sx={{ color: "#D32F2F" }}>
                            <DeleteIcon fontSize="small" />
                          </IconButton>
                        </Tooltip>
                      </>
                    )}
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </TableContainer>

      <Dialog open={Boolean(viewing)} onClose={() => setViewing(null)} maxWidth="sm" fullWidth>
        <DialogTitle sx={{ color: "#6846C6", fontWeight: 700 }}>Mock Interview Feedback</DialogTitle>
        <DialogContent dividers>
          <Box sx={{ display: "grid", gridTemplateColumns: "max-content 1fr", columnGap: 3, rowGap: 1.25 }}>
            {detailRows.map(([label, value]) => (
              <React.Fragment key={label}>
                <Typography variant="body2" sx={{ color: "#6B7280", fontWeight: 600 }}>
                  {label}
                </Typography>
                <Typography variant="body2" sx={{ whiteSpace: "pre-wrap", wordBreak: "break-word" }}>
                  {value}
                </Typography>
              </React.Fragment>
            ))}
          </Box>
        </DialogContent>
        <DialogActions>
          {!readOnly && (
            <Button
              onClick={() => {
                const r = viewing!;
                setViewing(null);
                onEdit(r);
              }}
              startIcon={<EditIcon />}
            >
              Edit
            </Button>
          )}
          <Button
            onClick={() => setViewing(null)}
            variant="contained"
            sx={{ bgcolor: "#6846C6", "&:hover": { bgcolor: "#5636B0" } }}
          >
            Close
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={Boolean(deleting)} onClose={() => !deleteInProgress && setDeleting(null)} maxWidth="xs" fullWidth>
        <DialogTitle sx={{ fontWeight: 700 }}>Delete mock interview feedback?</DialogTitle>
        <DialogContent>
          <Typography variant="body2">
            This permanently deletes the feedback for <strong>{deleting?.candidateName}</strong> on{" "}
            <strong>{deleting ? formatInterviewDate(deleting.interviewDate) : ""}</strong>. This can't be undone.
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDeleting(null)} disabled={deleteInProgress}>
            Cancel
          </Button>
          <Button onClick={handleConfirmDelete} variant="contained" color="error" disabled={deleteInProgress}>
            {deleteInProgress ? "Deleting..." : "Delete"}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default MockInterviewSummary;
