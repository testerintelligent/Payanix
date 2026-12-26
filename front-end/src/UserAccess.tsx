import React, { useEffect, useState } from "react";
import axios from "axios";
import {
  Alert,
  Box,
  Button,
  Checkbox,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  FormControlLabel,
  IconButton,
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
  Tooltip,
  Typography,
} from "@mui/material";
import AdminPanelSettingsIcon from "@mui/icons-material/AdminPanelSettings";
import DeleteIcon from "@mui/icons-material/Delete";
import GroupsIcon from "@mui/icons-material/Groups";
import ManageAccountsIcon from "@mui/icons-material/ManageAccounts";
import PersonIcon from "@mui/icons-material/Person";
import { StatCard } from "./ExecutiveDashboard";
import { TILES, TileKey, USER_ROLES as ROLES, UserRole as Role } from "./Login";

// Role badge colours in the Role column.
const ROLE_COLORS: Record<Role, { fg: string; bg: string }> = {
  Admin: { fg: "#fff", bg: "#6846C6" },
  Manager: { fg: "#fff", bg: "#2E7D6B" },
  User: { fg: "#6846C6", bg: "#F0EBFB" },
};

// Count cards at the top of the page, one per role after "Total Users".
const ROLE_CARDS: { role: Role; label: string; icon: React.ReactNode; accent: string }[] = [
  { role: "Admin", label: "Admins", icon: <AdminPanelSettingsIcon />, accent: "#00838f" },
  { role: "Manager", label: "Managers", icon: <ManageAccountsIcon />, accent: "#2E7D6B" },
  { role: "User", label: "Users", icon: <PersonIcon />, accent: "#4299e1" },
];

// Order the tiles are listed in the Tile Access column.
const TILE_DISPLAY_ORDER: TileKey[] = ["prism", "agal", "hiring", "training", "onboarding"];
const DISPLAY_TILES = TILE_DISPLAY_ORDER.map((key) => TILES.find((t) => t.key === key)!);

// Role column hugs its dropdown and the padding between Role and Tile Access is halved.
const ROLE_CELL_SX = { width: "1%", pr: 0.625 };
const TILE_CELL_SX = { pl: 0.625 };
// Shifts the Registered On text 30% of its column width towards Actions.
const REGISTERED_SHIFT_SX = { pl: "30%" };

interface RegisteredUser {
  _id: string;
  email: string;
  role: Role;
  tileAccess: TileKey[];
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
  // The count cards stay hidden until the list has loaded, so they never show a false 0.
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<RegisteredUser | null>(null);
  const [deleteInProgress, setDeleteInProgress] = useState(false);

  const handleConfirmDelete = async () => {
    if (!deleting) return;
    const user = deleting;
    setDeleteInProgress(true);
    setError(null);
    try {
      await axios.delete(
        `${process.env.REACT_APP_API_BASE_URL}/api/registered-users/${user._id}`
      );
      setUsers((list) => list.filter((u) => u._id !== user._id));
      setNotice(`${user.email} was deleted.`);
    } catch (err) {
      const message = axios.isAxiosError(err)
        ? (err.response?.data as { error?: string } | undefined)?.error
        : undefined;
      setError(message || `Could not delete ${user.email}.`);
    } finally {
      setDeleteInProgress(false);
      setDeleting(null);
    }
  };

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
        list.map((u) =>
          u._id === user._id
            ? { ...u, role: res.data.role, tileAccess: res.data.tileAccess ?? u.tileAccess }
            : u
        )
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

  const handleTileToggle = async (user: RegisteredUser, tile: TileKey, enabled: boolean) => {
    const current = user.tileAccess ?? [];
    const next = TILES.map((t) => t.key).filter((k) =>
      k === tile ? enabled : current.includes(k)
    );
    setSavingId(user._id);
    setError(null);
    try {
      const res = await axios.patch<RegisteredUser>(
        `${process.env.REACT_APP_API_BASE_URL}/api/registered-users/${user._id}/tile-access`,
        { tileAccess: next }
      );
      setUsers((list) =>
        list.map((u) => (u._id === user._id ? { ...u, tileAccess: res.data.tileAccess } : u))
      );
      const label = TILES.find((t) => t.key === tile)?.label ?? tile;
      setNotice(`${label} access ${enabled ? "granted to" : "removed from"} ${user.email}.`);
    } catch (err) {
      const message = axios.isAxiosError(err)
        ? (err.response?.data as { error?: string } | undefined)?.error
        : undefined;
      setError(message || `Could not update tile access for ${user.email}.`);
    } finally {
      setSavingId(null);
    }
  };

  useEffect(() => {
    axios
      .get<RegisteredUser[]>(`${process.env.REACT_APP_API_BASE_URL}/api/registered-users`)
      .then((res) => {
        setUsers(res.data);
        setLoaded(true);
      })
      .catch(() => setError("Could not load registered users."))
      .finally(() => setLoading(false));
  }, []);

  return (
    <Box sx={{ mt: 2 }}>
      <Typography variant="h6" sx={{ color: "#6846C6", fontWeight: 700, mb: 2, fontSize: "1rem" }}>
        User Access
      </Typography>

      {error && (
        <Alert severity="error" sx={{ mb: 2, fontSize: "0.7rem" }}>
          {error}
        </Alert>
      )}

      {loaded && (
        <Box sx={{ display: "flex", flexWrap: "wrap", gap: 2, mb: 2 }}>
          <StatCard
            icon={<GroupsIcon />}
            label="Total Users"
            value={users.length}
            accent="#6846C6"
          />
          {ROLE_CARDS.map(({ role, label, icon, accent }) => (
            <StatCard
              key={role}
              icon={icon}
              label={label}
              value={users.filter((u) => u.role === role).length}
              accent={accent}
            />
          ))}
        </Box>
      )}

      <TableContainer
        component={Paper}
        sx={{
          borderRadius: 3,
          border: "1px solid #E7E3F1",
          // Vertical scroll inside the table; the header row stays pinned.
          maxHeight: "calc(100vh - 320px)",
          overflowY: "auto",
        }}
      >
        <Table
          size="small"
          stickyHeader
          sx={{
            // Keep each user on a single line: no wrapping, compact padding.
            "& .MuiTableCell-root": { whiteSpace: "nowrap", px: 1.25, fontSize: "0.7rem" },
            "& .MuiTableHead-root .MuiTableCell-root": { bgcolor: "#fff" },
          }}
        >
          <TableHead>
            <TableRow>
              <TableCell sx={{ fontWeight: 700, width: 50 }}>S.No</TableCell>
              <TableCell sx={{ fontWeight: 700 }}>Email ID</TableCell>
              <TableCell sx={{ fontWeight: 700, ...ROLE_CELL_SX }}>Role</TableCell>
              <TableCell sx={{ fontWeight: 700, ...TILE_CELL_SX }}>Tile Access</TableCell>
              <TableCell sx={{ fontWeight: 700 }}>
                <Box sx={REGISTERED_SHIFT_SX}>Registered On</Box>
              </TableCell>
              <TableCell sx={{ fontWeight: 700 }} align="center">
                Actions
              </TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell colSpan={6} align="center">
                  <CircularProgress size={24} sx={{ color: "#6846C6" }} />
                </TableCell>
              </TableRow>
            ) : users.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} align="center" sx={{ color: "#6B7280" }}>
                  No registered users yet
                </TableCell>
              </TableRow>
            ) : (
              users.map((u, i) => (
                <TableRow key={u._id} hover>
                  <TableCell>{i + 1}</TableCell>
                  <TableCell>{u.email}</TableCell>
                  <TableCell sx={ROLE_CELL_SX}>
                    <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                      <Select
                        size="small"
                        value={u.role}
                        disabled={savingId === u._id}
                        onChange={(e) => handleRoleChange(u, e.target.value as Role)}
                        inputProps={{ "aria-label": `Role for ${u.email}` }}
                        sx={{
                          minWidth: 110,
                          fontWeight: 600,
                          fontSize: "0.8rem",
                          "& .MuiSelect-select": { py: 0.5 },
                          color: ROLE_COLORS[u.role].fg,
                          bgcolor: ROLE_COLORS[u.role].bg,
                          "& .MuiOutlinedInput-notchedOutline": { border: "none" },
                          "& .MuiSvgIcon-root": { color: ROLE_COLORS[u.role].fg },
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
                  <TableCell sx={TILE_CELL_SX}>
                    <Tooltip
                      title={
                        u.role === "Admin"
                          ? "Admins can open every tile"
                          : u.role === "Manager"
                          ? "Managers can enter data in their checked tiles; summary pages are view-only"
                          : ""
                      }
                      placement="top-start"
                    >
                      <Box sx={{ display: "flex", flexWrap: "nowrap", columnGap: 1.25 }}>
                        {DISPLAY_TILES.map((t) => (
                          <FormControlLabel
                            key={t.key}
                            label={t.label}
                            disabled={u.role === "Admin" || savingId === u._id}
                            sx={{
                              m: 0,
                              whiteSpace: "nowrap",
                              "& .MuiFormControlLabel-label": { fontSize: "0.68rem" },
                            }}
                            control={
                              <Checkbox
                                size="small"
                                checked={u.role === "Admin" || (u.tileAccess ?? []).includes(t.key)}
                                onChange={(e) => handleTileToggle(u, t.key, e.target.checked)}
                                inputProps={{ "aria-label": `${t.label} access for ${u.email}` }}
                                sx={{ p: 0.5, color: "#6846C6", "&.Mui-checked": { color: "#6846C6" } }}
                              />
                            }
                          />
                        ))}
                      </Box>
                    </Tooltip>
                  </TableCell>
                  <TableCell>
                    <Box sx={REGISTERED_SHIFT_SX}>{formatDate(u.createdAt)}</Box>
                  </TableCell>
                  <TableCell align="center">
                    <Tooltip title="Delete user">
                      <span>
                        <IconButton
                          size="small"
                          aria-label={`Delete ${u.email}`}
                          onClick={() => setDeleting(u)}
                          disabled={savingId === u._id}
                          sx={{ color: "#D32F2F" }}
                        >
                          <DeleteIcon fontSize="small" />
                        </IconButton>
                      </span>
                    </Tooltip>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </TableContainer>

      <Dialog
        open={Boolean(deleting)}
        onClose={() => !deleteInProgress && setDeleting(null)}
        maxWidth="xs"
        fullWidth
      >
        <DialogTitle sx={{ fontWeight: 700 }}>Delete user?</DialogTitle>
        <DialogContent>
          <DialogContentText>
            <strong>{deleting?.email}</strong> will be removed and will no longer be able
            to log in. This cannot be undone.
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDeleting(null)} disabled={deleteInProgress}>
            Cancel
          </Button>
          <Button
            onClick={handleConfirmDelete}
            color="error"
            variant="contained"
            disabled={deleteInProgress}
            startIcon={
              deleteInProgress ? <CircularProgress size={16} color="inherit" /> : <DeleteIcon />
            }
          >
            Delete
          </Button>
        </DialogActions>
      </Dialog>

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
