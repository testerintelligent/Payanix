import React, { useEffect, useState } from "react";
import axios from "axios";
import {
  Alert,
  Box,
  CircularProgress,
  MenuItem,
  Paper,
  Select,
  Snackbar,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Typography,
} from "@mui/material";

type Role = "Admin" | "User";
const ROLES: Role[] = ["Admin", "User"];

interface RegisteredUser {
  _id: string;
  email: string;
  role: Role;
  createdAt?: string;
}

const formatDate = (value?: string) =>
  value
    ? new Date(value).toLocaleString(undefined, {
        year: "numeric",
        month: "short",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
      })
    : "-";

const UserAccess: React.FC = () => {
  const [users, setUsers] = useState<RegisteredUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const handleRoleChange = async (user: RegisteredUser, role: Role) => {
    if (role === user.role) return;
    setSavingId(user._id);
    setError(null);
    try {
      const res = await axios.patch<RegisteredUser>(
        `${process.env.REACT_APP_API_BASE_URL}/api/registered-users/${user._id}/role`,
        { role }
      );
      setUsers((list) =>
        list.map((u) => (u._id === user._id ? { ...u, role: res.data.role } : u))
      );
      setNotice(`${user.email} is now ${res.data.role}.`);
    } catch (err) {
      const message = axios.isAxiosError(err)
        ? (err.response?.data as { error?: string } | undefined)?.error
        : undefined;
      setError(message || `Could not change the role of ${user.email}.`);
    } finally {
      setSavingId(null);
    }
  };

  useEffect(() => {
    axios
      .get<RegisteredUser[]>(`${process.env.REACT_APP_API_BASE_URL}/api/registered-users`)
      .then((res) => setUsers(res.data))
      .catch(() => setError("Could not load registered users."))
      .finally(() => setLoading(false));
  }, []);

  return (
    <Box sx={{ mt: 2 }}>
      <Typography variant="h6" sx={{ color: "#6846C6", fontWeight: 700, mb: 2 }}>
        User Access
      </Typography>

      {error && (
        <Alert severity="error" sx={{ mb: 2 }}>
          {error}
        </Alert>
      )}

      <TableContainer component={Paper} sx={{ borderRadius: 3, border: "1px solid #E7E3F1" }}>
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell sx={{ fontWeight: 700, width: 60 }}>S.No</TableCell>
              <TableCell sx={{ fontWeight: 700 }}>Email ID</TableCell>
              <TableCell sx={{ fontWeight: 700 }}>Role</TableCell>
              <TableCell sx={{ fontWeight: 700 }}>Registered On</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell colSpan={4} align="center">
                  <CircularProgress size={24} sx={{ color: "#6846C6" }} />
                </TableCell>
              </TableRow>
            ) : users.length === 0 ? (
              <TableRow>
                <TableCell colSpan={4} align="center" sx={{ color: "#6B7280" }}>
                  No registered users yet
                </TableCell>
              </TableRow>
            ) : (
              users.map((u, i) => (
                <TableRow key={u._id} hover>
                  <TableCell>{i + 1}</TableCell>
                  <TableCell>{u.email}</TableCell>
                  <TableCell>
                    <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                      <Select
                        size="small"
                        value={u.role}
                        disabled={savingId === u._id}
                        onChange={(e) => handleRoleChange(u, e.target.value as Role)}
                        inputProps={{ "aria-label": `Role for ${u.email}` }}
                        sx={{
                          minWidth: 120,
                          fontWeight: 600,
                          color: u.role === "Admin" ? "#fff" : "#6846C6",
                          bgcolor: u.role === "Admin" ? "#6846C6" : "#F0EBFB",
                          "& .MuiOutlinedInput-notchedOutline": { border: "none" },
                          "& .MuiSvgIcon-root": {
                            color: u.role === "Admin" ? "#fff" : "#6846C6",
                          },
                        }}
                      >
                        {ROLES.map((r) => (
                          <MenuItem key={r} value={r}>
                            {r}
                          </MenuItem>
                        ))}
                      </Select>
                      {savingId === u._id && (
                        <CircularProgress size={18} sx={{ color: "#6846C6" }} />
                      )}
                    </Box>
                  </TableCell>
                  <TableCell>{formatDate(u.createdAt)}</TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </TableContainer>

      <Snackbar
        open={Boolean(notice)}
        autoHideDuration={3000}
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

export default UserAccess;
