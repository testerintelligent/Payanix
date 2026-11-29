import React, { useEffect, useState } from "react";
import axios from "axios";
import {
  Alert,
  Box,
  Chip,
  CircularProgress,
  Paper,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Typography,
} from "@mui/material";

interface RegisteredUser {
  _id: string;
  email: string;
  role: "Admin" | "User";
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
                    <Chip
                      label={u.role}
                      size="small"
                      sx={
                        u.role === "Admin"
                          ? { bgcolor: "#6846C6", color: "#fff", fontWeight: 600 }
                          : { bgcolor: "#F0EBFB", color: "#6846C6", fontWeight: 600 }
                      }
                    />
                  </TableCell>
                  <TableCell>{formatDate(u.createdAt)}</TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </TableContainer>
    </Box>
  );
};

export default UserAccess;
