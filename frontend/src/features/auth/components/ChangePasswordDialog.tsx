import { useState, type FormEvent } from "react";
import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  TextField,
} from "@mui/material";

import { getErrorMessage } from "@/utils/format";
import { changePassword } from "../api/auth";

export function ChangePasswordDialog({
  onClose,
  onChanged,
}: {
  onClose: () => void;
  onChanged: () => void;
}) {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [repeat, setRepeat] = useState("");
  const [error, setError] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (next.length < 8) return setError("La contraseña nueva debe tener al menos 8 caracteres.");
    if (next !== repeat) return setError("Las contraseñas nuevas no coinciden.");
    setIsSaving(true);
    setError("");
    try {
      await changePassword(current, next);
      onChanged();
    } catch (failure) {
      setError(getErrorMessage(failure, "No se pudo cambiar la contraseña."));
      setIsSaving(false);
    }
  }

  const field = (
    label: string,
    value: string,
    onChange: (value: string) => void,
    autoComplete: string,
    helperText?: string,
  ) => (
    <TextField
      type="password"
      label={label}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      autoComplete={autoComplete}
      helperText={helperText}
      disabled={isSaving}
      required
      fullWidth
    />
  );

  return (
    <Dialog open onClose={isSaving ? undefined : onClose} fullWidth maxWidth="xs">
      <form onSubmit={(event) => void handleSubmit(event)}>
        <DialogTitle>Cambiar mi contraseña</DialogTitle>
        <DialogContent>
          <Box sx={{ display: "grid", gap: 2, pt: 1 }}>
            {error && <Alert severity="error">{error}</Alert>}
            {field("Contraseña actual", current, setCurrent, "current-password")}
            {field("Contraseña nueva", next, setNext, "new-password", "Mínimo 8 caracteres")}
            {field("Repite la contraseña nueva", repeat, setRepeat, "new-password")}
          </Box>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 3 }}>
          <Button onClick={onClose} disabled={isSaving}>Cancelar</Button>
          <Button type="submit" variant="contained" disabled={isSaving}>
            {isSaving ? "Guardando..." : "Cambiar contraseña"}
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
