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
  PRISM_API_URL,
  PrismRecord,
  activityTypes,
  attendanceOptions,
  formatSessionDate,
  overallFeedbackOptions,
  ratingFields,
  ratingOptions,
  totalScore,
} from "./prismShared";
import { useElementHeight } from "./useElementHeight";

type FilterKey =
  | "sessionDate"
  | "projectName"
  | "presenterName"
  | "mentorName"
  | "activityType"
  | "attendance"
  | (typeof ratingFields)[number]["key"]
  | "totalScore"
  | "overallFeedback";

const EMPTY_FILTERS: Record<FilterKey, string> = {
  sessionDate: "",
  projectName: "",
  presenterName: "",
  mentorName: "",
  activityType: "",
  attendance: "",
  confidence: "",
  clarity: "",
  sentenceFormation: "",
  grammar: "",
  pronunciation: "",
  totalScore: "",
  overallFeedback: "",
};

const contains = (value: unknown, query: string) =>
  String(value ?? "").toLowerCase().includes(query.trim().toLowerCase());

// Session dates are stored as midnight UTC; compare on the YYYY-MM-DD part.
const sessionDay = (value: string) => {
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? "" : d.toISOString().slice(0, 10);
};

const matchesFilters = (r: PrismRecord, f: Record<FilterKey, string>) =>
  (!f.sessionDate || sessionDay(r.sessionDate) === f.sessionDate) &&
  (!f.projectName || contains(r.projectName, f.projectName)) &&
  (!f.presenterName || contains(r.presenterName, f.presenterName)) &&
  (!f.mentorName || contains(r.mentorName, f.mentorName)) &&
  (!f.activityType || r.activityType === f.activityType) &&
  (!f.attendance || r.attendance === f.attendance) &&
  ratingFields.every(({ key }) => !f[key] || String(r[key] ?? "") === f[key]) &&
  (!f.totalScore || String(totalScore(r) ?? "") === f.totalScore.trim()) &&
  (!f.overallFeedback || r.overallFeedback === f.overallFeedback);

// Placeholder shown in an empty select filter.
const renderSelectValue = (selected: unknown) =>
  selected === "" ? (
    <Box component="span" sx={{ color: "#999", fontStyle: "italic" }}>
      Filter
    </Box>
  ) : (
    String(selected)
  );

interface PrismSummaryProps {
  onEdit: (record: PrismRecord) => void;
  // Hides the Edit/Delete actions (Manager role: view only).
  readOnly?: boolean;
}

const PrismSummary: React.FC<PrismSummaryProps> = ({ onEdit, readOnly = false }) => {
  const [records, setRecords] = useState<PrismRecord[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [viewing, setViewing] = useState<PrismRecord | null>(null);
  const [deleting, setDeleting] = useState<PrismRecord | null>(null);
  const [deleteInProgress, setDeleteInProgress] = useState(false);
  const [filters, setFilters] = useState<Record<FilterKey, string>>(EMPTY_FILTERS);
  const [labelRowRef, labelRowHeight] = useElementHeight<HTMLTableRowElement>();

  const setFilter = (key: FilterKey, value: string) =>
    setFilters((f) => ({ ...f, [key]: value }));
  const hasFilters = Object.values(filters).some(Boolean);

  const filteredRecords = useMemo(
    () => records.filter((r) => matchesFilters(r, filters)),
    [records, filters]
  );

  const textFilter = (key: FilterKey, type: "text" | "date" | "number" = "text") => (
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

  const selectFilter = (key: FilterKey, options: readonly (string | number)[]) => (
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
        <MenuItem key={o} value={String(o)}>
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
      await axios.delete(`${PRISM_API_URL}/${deleting._id}`);
      setRecords((rs) => rs.filter((r) => r._id !== deleting._id));
      setDeleting(null);
    } catch (err: any) {
      setError(err?.response?.data?.error || "Could not delete PRISM entry.");
      setDeleting(null);
    } finally {
      setDeleteInProgress(false);
    }
  };

  useEffect(() => {
    axios
      .get<PrismRecord[]>(PRISM_API_URL)
      .then((res) => setRecords(res.data))
      .catch(() => setError("Could not load PRISM records."));
  }, []);

  const detailRows: [string, React.ReactNode][] = viewing
    ? [
        ["Session Date", formatSessionDate(viewing.sessionDate)],
        ["Presenter Project Name", viewing.projectName || "-"],
        ["Presenter Name", viewing.presenterName],
        ["Mentor Name", viewing.mentorName],
        ["Activity Type", viewing.activityType],
        ["Attendance", viewing.attendance],
        ...ratingFields.map(
          ({ key, label }) => [label, viewing[key] ?? "-"] as [string, React.ReactNode]
        ),
        ["TotalScore", totalScore(viewing) ?? "-"],
        ["Overall Feedback", viewing.overallFeedback || "-"],
        ["Area of Improvement", viewing.areaOfImprovement || "-"],
      ]
    : [];

  // Exports every PRISM record (ignoring the table filters) with readable column names.
  const handleExport = () =>
    exportToExcel(
      records.map((r) => ({
        "Session Date": formatSessionDate(r.sessionDate),
        "Presenter Project Name": r.projectName || "",
        "Presenter Name": r.presenterName,
        "Mentor Name": r.mentorName,
        "Activity Type": r.activityType,
        Attendance: r.attendance,
        ...Object.fromEntries(ratingFields.map(({ key, label }) => [label, r[key] ?? ""])),
        TotalScore: totalScore(r) ?? "",
        "Overall Feedback": r.overallFeedback || "",
        "Area of Improvement": r.areaOfImprovement || "",
      })),
      "prism_summary.xlsx",
      "PRISM"
    );

  return (
    <Box sx={{ mt: 2 }}>
      <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", mb: 2 }}>
        <Typography variant="h6" sx={{ color: "#6846C6", fontWeight: 700 }}>
          PRISM Summary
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
          // Fill the window down to the bottom edge (title + margins above).
          maxHeight: "calc(100vh - 110px)",
          overflowY: "auto",
          scrollbarWidth: "thin",
          // Compact layout, scoped to this table only. The global table CSS
          // uses 48px rows, 0.8rem/0.82rem text and 10px side padding; here
          // rows are 20% shorter, and text and side padding are 30% smaller,
          // which also makes the scoring columns about 30% narrower.
          // Text is then bumped up by 2pt for readability.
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
                "& .MuiTableCell-root": {
                  position: "sticky",
                  top: 0,
                  zIndex: 3,
                  backgroundColor: "#ffffff",
                },
              }}
            >
              <TableCell sx={{ fontWeight: 700 }}>Session Date</TableCell>
              <TableCell sx={{ fontWeight: 700 }}>Presenter Project Name</TableCell>
              <TableCell sx={{ fontWeight: 700 }}>Presenter Name</TableCell>
              <TableCell sx={{ fontWeight: 700 }}>Mentor Name</TableCell>
              <TableCell sx={{ fontWeight: 700 }}>Activity Type</TableCell>
              <TableCell sx={{ fontWeight: 700 }}>Attendance</TableCell>
              {ratingFields.map(({ key, label }) => (
                <TableCell key={key} sx={{ fontWeight: 700 }} align="center">
                  {label}
                </TableCell>
              ))}
              <TableCell sx={{ fontWeight: 700 }} align="center">
                TotalScore
              </TableCell>
              <TableCell sx={{ fontWeight: 700 }}>Overall Feedback</TableCell>
              <TableCell sx={{ fontWeight: 700 }}>Area of Improvement</TableCell>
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
              <TableCell sx={{ minWidth: 140 }}>{textFilter("sessionDate", "date")}</TableCell>
              <TableCell sx={{ minWidth: 130 }}>{textFilter("projectName")}</TableCell>
              <TableCell sx={{ minWidth: 130 }}>{textFilter("presenterName")}</TableCell>
              <TableCell sx={{ minWidth: 130 }}>{textFilter("mentorName")}</TableCell>
              <TableCell sx={{ minWidth: 120 }}>{selectFilter("activityType", activityTypes)}</TableCell>
              <TableCell sx={{ minWidth: 110 }}>{selectFilter("attendance", attendanceOptions)}</TableCell>
              {ratingFields.map(({ key }) => (
                <TableCell key={key} sx={{ minWidth: 56 }}>
                  {selectFilter(key, ratingOptions)}
                </TableCell>
              ))}
              <TableCell sx={{ minWidth: 56 }}>{textFilter("totalScore", "number")}</TableCell>
              <TableCell sx={{ minWidth: 150 }}>
                {selectFilter("overallFeedback", overallFeedbackOptions)}
              </TableCell>
              {/* Area of Improvement: no filter */}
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
                <TableCell colSpan={10 + ratingFields.length} align="center" sx={{ color: "#6B7280" }}>
                  {records.length === 0 ? "No PRISM entries yet" : "No entries match the filters"}
                </TableCell>
              </TableRow>
            ) : (
              filteredRecords.map((r) => (
                <TableRow key={r._id} hover>
                  <TableCell>{formatSessionDate(r.sessionDate)}</TableCell>
                  <TableCell>{r.projectName || "-"}</TableCell>
                  <TableCell>{r.presenterName}</TableCell>
                  <TableCell>{r.mentorName}</TableCell>
                  <TableCell>{r.activityType}</TableCell>
                  <TableCell>{r.attendance}</TableCell>
                  {ratingFields.map(({ key }) => (
                    <TableCell key={key} align="center">
                      {r[key] ?? "-"}
                    </TableCell>
                  ))}
                  <TableCell align="center" sx={{ fontWeight: 700 }}>
                    {totalScore(r) ?? "-"}
                  </TableCell>
                  <TableCell sx={{ whiteSpace: "nowrap" }}>{r.overallFeedback || "-"}</TableCell>
                  <TableCell
                    sx={{
                      minWidth: 200,
                      maxWidth: 320,
                      whiteSpace: "nowrap",
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                    }}
                  >
                    {r.areaOfImprovement || "-"}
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
        <DialogTitle sx={{ color: "#6846C6", fontWeight: 700 }}>PRISM Entry</DialogTitle>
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
          <Button onClick={() => setViewing(null)} variant="contained" sx={{ bgcolor: "#6846C6", "&:hover": { bgcolor: "#5636B0" } }}>
            Close
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog
        open={Boolean(deleting)}
        onClose={() => !deleteInProgress && setDeleting(null)}
        maxWidth="xs"
        fullWidth
      >
        <DialogTitle sx={{ fontWeight: 700 }}>Delete PRISM entry?</DialogTitle>
        <DialogContent>
          <Typography variant="body2">
            This permanently deletes the entry for{" "}
            <strong>{deleting?.presenterName}</strong> on{" "}
            <strong>{deleting ? formatSessionDate(deleting.sessionDate) : ""}</strong>. This can't be
            undone.
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDeleting(null)} disabled={deleteInProgress}>
            Cancel
          </Button>
          <Button
            onClick={handleConfirmDelete}
            variant="contained"
            color="error"
            disabled={deleteInProgress}
          >
            {deleteInProgress ? "Deleting..." : "Delete"}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default PrismSummary;
