import { useEffect, useState, type FormEvent } from "react";
import { Add, Edit } from "@mui/icons-material";
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  MenuItem,
  TextField,
} from "@mui/material";

import type {
  Customer,
  CustomerCreate,
} from "../api/customers";
import { usePermissions } from "@/features/auth/hooks/usePermissions";
import { PERMISSIONS } from "@/features/auth/permissions";
import { getUserOptions, type UserOption } from "@/features/users/api/users";

interface CustomerFormDialogProps {
  open: boolean;
  customer: Customer | null;
  formData: CustomerCreate;
  formError: string;
  isSaving: boolean;
  onClose: () => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  onFieldChange: <K extends keyof CustomerCreate>(
    field: K,
    value: CustomerCreate[K],
  ) => void;
}

export function CustomerFormDialog({
  open,
  customer,
  formData,
  formError,
  isSaving,
  onClose,
  onSubmit,
  onFieldChange,
}: CustomerFormDialogProps) {
  const isEditing = Boolean(customer);
  const { can } = usePermissions();
  const canManage = can(PERMISSIONS.COSTS_VIEW);
  const [users, setUsers] = useState<UserOption[]>([]);

  useEffect(() => {
    if (!open || !canManage) return;
    getUserOptions().then(setUsers).catch(() => setUsers([]));
  }, [open, canManage]);

  return (
    <Dialog
      open={open}
      onClose={isSaving ? undefined : onClose}
      fullWidth
      maxWidth="sm"
    >
      <Box
        component="form"
        onSubmit={onSubmit}
      >
        <DialogTitle>
          {isEditing
            ? "Editar cliente"
            : "Nuevo cliente"}
        </DialogTitle>

        <DialogContent>
          {formError && (
            <Alert
              severity="error"
              sx={{ mb: 2 }}
            >
              {formError}
            </Alert>
          )}

          <TextField
            fullWidth
            label="Nombre de la empresa"
            value={formData.company_name}
            onChange={(event) =>
              onFieldChange(
                "company_name",
                event.target.value,
              )
            }
            required
            margin="normal"
            autoFocus
          />

          <TextField
            fullWidth
            label="Nombre del contacto"
            value={formData.contact_name}
            onChange={(event) =>
              onFieldChange(
                "contact_name",
                event.target.value,
              )
            }
            required
            margin="normal"
          />

          <TextField
            fullWidth
            type="email"
            label="Correo electrónico"
            value={formData.email}
            onChange={(event) =>
              onFieldChange(
                "email",
                event.target.value,
              )
            }
            required
            margin="normal"
          />

          <TextField
            fullWidth
            label="Teléfono"
            value={formData.phone}
            onChange={(event) =>
              onFieldChange(
                "phone",
                event.target.value,
              )
            }
            required
            margin="normal"
          />
          {canManage && (
            <>
              <TextField
                select
                fullWidth
                margin="normal"
                label="Vendedor a cargo"
                value={
                  users.some((user) => user.id === formData.owner_id)
                    ? formData.owner_id
                    : ""
                }
                onChange={(event) =>
                  onFieldChange("owner_id", Number(event.target.value) || null)
                }
                helperText="Un vendedor solo ve los clientes que tiene a cargo."
              >
                <MenuItem value="">Sin asignar</MenuItem>
                {users.map((user) => (
                  <MenuItem key={user.id} value={user.id}>
                    {user.full_name}
                  </MenuItem>
                ))}
              </TextField>
              <TextField
                fullWidth
                margin="normal"
                type="number"
                label="Ganancia para este cliente (%)"
                value={formData.markup_percent ?? ""}
                onChange={(event) =>
                  onFieldChange("markup_percent", event.target.value || null)
                }
                slotProps={{ htmlInput: { min: 0, max: 1000, step: "any" } }}
                helperText="Sobre el costo. Vacía: usa la de la categoría o la general."
              />
            </>
          )}
        </DialogContent>

        <DialogActions sx={{ px: 3, pb: 3 }}>
          <Button
            onClick={onClose}
            disabled={isSaving}
          >
            Cancelar
          </Button>

          <Button
            type="submit"
            variant="contained"
            disabled={isSaving}
            startIcon={
              isSaving ? (
                <CircularProgress
                  size={18}
                  color="inherit"
                />
              ) : isEditing ? (
                <Edit />
              ) : (
                <Add />
              )
            }
          >
            {isSaving
              ? "Guardando..."
              : isEditing
                ? "Actualizar"
                : "Guardar"}
          </Button>
        </DialogActions>
      </Box>
    </Dialog>
  );
}