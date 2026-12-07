import React, { useCallback, useEffect, useState } from "react";
import axios from "axios";
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  Paper,
  Snackbar,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Typography,
} from "@mui/material";
import LogoutIcon from "@mui/icons-material/Logout";
import RefreshIcon from "@mui/icons-material/Refresh";

interface LiveSession {
  _id: string;
  email: string;
  role: string;
  loginAt: string;
  lastSeenAt: string;
  // True for the admin's own session (it cannot be ended from here).
  isCurrent: boolean;
}

const API = `${process.env.REACT_APP_API_BASE_URL}/api/live-sessions`;
const REFRESH_INTERVAL_MS = 30 * 1000;

const formatDateTime = (value: string) =>
  new Date(value).toLocaleString(undefined, {
    year: "numeric",
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });

const errorMessage = (err: unknown, fallback: string) =>
  (axios.isAxiosError(err) && (err.response?.data as { error?: string } | undefined)?.error) ||
  fallback;

// Admin only: users logged in right now, with an "End Session" button per user.
const LiveUsers: React.FC = () => {
  const [sessions, setSessions] = useState<LiveSession[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [ending, setEnding] = useState<LiveSession | null>(null);
  const [endInProgress, setEndInProgress] = useState(false);

  const load = useCallback(() => {
    setLoading(true);
    axios
      .get<LiveSession[]>(API)
      .then((res) => {
        setSessions(res.data);
        setError(null);
      })
      .catch((err) => setError(errorMessage(err, "Could not load live users.")))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    load();
    const id = window.setInterval(load, REFRESH_INTERVAL_MS);
    return () => window.clearInterval(id);
  }, [load]);

  const handleConfirmEnd = async () => {
    if (!ending) return;
    const session = ending;
    setEndInProgress(true);
    setError(null);
    try {
      await axios.delete(`${API}/${session._id}`);
      setSessions((list) => list.filter((s) => s._id !== session._id));
      setNotice(`Session ended for ${session.email}. They will be logged out within 30 seconds.`);
    } catch (err) {
      setError(errorMessage(err, `Could not end the session of ${session.email}.`));
    } finally {
      setEndInProgress(false);
      setEnding(null);
    }
  };

  return (
    <Box sx={{ mt: 2 }}>
      <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", mb: 2 }}>
        <Typography variant="h6" sx={{ color: "#6846C6", fontWeight: 700 }}>
          Live Users
        </Typography>
        <Button
          size="small"
          startIcon={loading ? <CircularProgress size={14} color="inherit" /> : <RefreshIcon />}
          onClick={load}
          disabled={loading}
          sx={{ color: "#6846C6", textTransform: "none" }}
        >
          Refresh
        </Button>
      </Box>

      {error && (
        <Alert severity="error" sx={{ mb: 2 }}>
          {error}
        </Alert>
      )}

      <TableContainer component={Paper} sx={{ borderRadius: 3, border: "1px solid #E7E3F1" }}>
        <Table size="small" sx={{ "& .MuiTableCell-root": { whiteSpace: "nowrap", px: 1.25 } }}>
          <TableHead>
            <TableRow>
              <TableCell sx={{ fontWeight: 700, width: 50 }}>S.No</TableCell>
              <TableCell sx={{ fontWeight: 700 }}>Email ID</TableCell>
              <TableCell sx={{ fontWeight: 700 }}>Role</TableCell>
              <TableCell sx={{ fontWeight: 700 }}>Logged In At</TableCell>
              <TableCell sx={{ fontWeight: 700 }}>Last Active</TableCell>
              <TableCell sx={{ fontWeight: 700 }} align="center">
                Actions
              </TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {loading && sessions.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} align="center">
                  <CircularProgress size={24} sx={{ color: "#6846C6" }} />
                </TableCell>
              </TableRow>
            ) : sessions.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} align="center" sx={{ color: "#6B7280" }}>
                  No users are logged in right now
                </TableCell>
              </TableRow>
            ) : (
              sessions.map((s, i) => (
                <TableRow key={s._id} hover>
                  <TableCell>{i + 1}</TableCell>
                  <TableCell>
                    {s.email}
                    {s.isCurrent && (
                      <Chip
                        label="You"
                        size="small"
                        sx={{ ml: 1, height: 20, bgcolor: "#F0EBFB", color: "#6846C6", fontWeight: 600 }}
                      />
                    )}
                  </TableCell>
                  <TableCell>{s.role}</TableCell>
                  <TableCell>{formatDateTime(s.loginAt)}</TableCell>
                  <TableCell>{formatDateTime(s.lastSeenAt)}</TableCell>
                  <TableCell align="center">
                    {s.isCurrent ? (
                      <Typography variant="body2" sx={{ color: "#6B7280" }}>
                        Current session
                      </Typography>
                    ) : (
                      <Button
                        size="small"
                        variant="outlined"
                        color="error"
                        startIcon={<LogoutIcon fontSize="small" />}
                        onClick={() => setEnding(s)}
                        sx={{ textTransform: "none" }}
                      >
                        End Session
                      </Button>
                    )}
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </TableContainer>

      <Dialog
        open={Boolean(ending)}
        onClose={() => !endInProgress && setEnding(null)}
        maxWidth="xs"
        fullWidth
      >
        <DialogTitle sx={{ fontWeight: 700 }}>End session?</DialogTitle>
        <DialogContent>
          <DialogContentText>
            <strong>{ending?.email}</strong> will be logged out and must log in again. Unsaved
            changes on their screen will be lost.
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setEnding(null)} disabled={endInProgress}>
            Cancel
          </Button>
          <Button
            onClick={handleConfirmEnd}
            color="error"
            variant="contained"
            disabled={endInProgress}
            startIcon={endInProgress ? <CircularProgress size={16} color="inherit" /> : <LogoutIcon />}
          >
            End Session
          </Button>
        </DialogActions>
      </Dialog>

      <Snackbar
        open={Boolean(notice)}
        autoHideDuration={4000}
        onClose={() => setNotice(null)}
        anchorOrigin={{ vertical: "bottom", horizontal: "center" }}
      >
        <Alert severity="success" variant="filled" onClose={() => setNotice(null)}>
          {notice}
        </Alert>
      </Snackbar>
    </Box>
  );
};

export default LiveUsers;
