import { useState } from "react";
import { AccountCircle, InstallMobile, Key, Logout } from "@mui/icons-material";
import {
  Avatar,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  IconButton,
  ListItemIcon,
  ListItemText,
  Menu,
  MenuItem,
  Snackbar,
  Tooltip,
  Typography,
} from "@mui/material";
import { useNavigate } from "react-router-dom";

import { ChangePasswordDialog } from "@/features/auth/components/ChangePasswordDialog";
import { clearSession, getStoredUser } from "@/features/auth/session";
import { isInstalled, useInstallPrompt } from "@/pwa";

export function AccountMenu() {
  const navigate = useNavigate();
  const install = useInstallPrompt();
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const [dialog, setDialog] = useState<"password" | "install" | null>(null);
  const [message, setMessage] = useState("");
  const user = getStoredUser();

  function run(action: () => void) {
    setAnchor(null);
    action();
  }

  return (
    <>
      <Tooltip title="Mi cuenta">
        <IconButton
          aria-label="Mi cuenta"
          aria-haspopup="true"
          onClick={(event) => setAnchor(event.currentTarget)}
        >
          <Avatar sx={{ width: 36, height: 36, bgcolor: "secondary.main", color: "primary.main" }}>
            <AccountCircle />
          </Avatar>
        </IconButton>
      </Tooltip>
      <Menu anchorEl={anchor} open={Boolean(anchor)} onClose={() => setAnchor(null)}>
        <Box sx={{ px: 2, py: 1 }}>
          <Typography sx={{ fontWeight: 700 }}>{user?.full_name}</Typography>
          <Typography variant="body2" color="text.secondary">{user?.email}</Typography>
        </Box>
        <Divider />
        <MenuItem onClick={() => run(() => setDialog("password"))}>
          <ListItemIcon><Key /></ListItemIcon>
          <ListItemText>Cambiar mi contraseña</ListItemText>
        </MenuItem>
        {!isInstalled() && (
          <MenuItem onClick={() => run(() => (install ? void install() : setDialog("install")))}>
            <ListItemIcon><InstallMobile /></ListItemIcon>
            <ListItemText>Instalar como aplicación</ListItemText>
          </MenuItem>
        )}
        <MenuItem
          onClick={() =>
            run(() => {
              clearSession();
              navigate("/login", { replace: true });
            })
          }
        >
          <ListItemIcon><Logout /></ListItemIcon>
          <ListItemText>Cerrar sesión</ListItemText>
        </MenuItem>
      </Menu>

      {dialog === "password" && (
        <ChangePasswordDialog
          onClose={() => setDialog(null)}
          onChanged={() => {
            setDialog(null);
            setMessage("Contraseña cambiada.");
          }}
        />
      )}
      <Dialog open={dialog === "install"} onClose={() => setDialog(null)} maxWidth="xs" fullWidth>
        <DialogTitle>Instalar el CRM</DialogTitle>
        <DialogContent>
          <Typography sx={{ mb: 1.5 }}>
            <strong>iPhone o iPad:</strong> en Safari, toca Compartir y luego «Agregar a inicio».
          </Typography>
          <Typography sx={{ mb: 1.5 }}>
            <strong>Android:</strong> en Chrome, abre el menú ⋮ y toca «Instalar app» o «Agregar a
            pantalla principal».
          </Typography>
          <Typography>
            <strong>Computadora:</strong> en Chrome o Edge, usa el icono de instalar de la barra de
            direcciones.
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDialog(null)}>Entendido</Button>
        </DialogActions>
      </Dialog>
      <Snackbar open={Boolean(message)} autoHideDuration={4000} onClose={() => setMessage("")} message={message} />
    </>
  );
}
