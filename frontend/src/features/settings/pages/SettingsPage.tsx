import { useEffect, useState, type FormEvent } from "react";
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  LinearProgress,
  MenuItem,
  Snackbar,
  TextField,
  Typography,
} from "@mui/material";

import { PageHeader } from "@/components/common/PageHeader";
import { DashboardLayout } from "@/layouts/DashboardLayout";
import { getErrorMessage } from "@/utils/format";
import { CategoryMarkupsCard } from "../components/CategoryMarkupsCard";
import { LogoCard } from "../components/LogoCard";
import {
  getCompanySettings,
  saveCompanySettings,
  type CompanySettings,
} from "../api/settings";

const grid = {
  display: "grid",
  gap: 2,
  gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" },
};

export function SettingsPage() {
  const [form, setForm] = useState<CompanySettings | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    getCompanySettings()
      .then(setForm)
      .catch((failure: unknown) =>
        setError(getErrorMessage(failure, "No se pudo cargar la configuración.")),
      );
  }, []);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!form) return;
    setIsSaving(true);
    setError("");
    try {
      setForm(await saveCompanySettings({
          ...form,
          exchange_rate: form.exchange_rate || null,
          default_markup_percent: form.default_markup_percent || null,
        }));
      setMessage("Configuración guardada.");
    } catch (failure) {
      setError(getErrorMessage(failure, "No se pudo guardar la configuración."));
    } finally {
      setIsSaving(false);
    }
  }

  function field(
    name: keyof CompanySettings,
    label: string,
    props: Partial<React.ComponentProps<typeof TextField>> = {},
  ) {
    return (
      <TextField
        label={label}
        value={form?.[name] ?? ""}
        onChange={(event) =>
          setForm((current) => current && { ...current, [name]: event.target.value })
        }
        {...props}
      />
    );
  }

  const number = (min: number, max: number, step: string) => ({
    type: "number",
    slotProps: { htmlInput: { min, max, step } },
  });

  return (
    <DashboardLayout title="Configuración">
      <PageHeader
        title="Configuración"
        description="Datos de la empresa y valores que usan las cotizaciones nuevas."
      />
      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
      {!form && !error && <LinearProgress />}
      {form && (
        <Card sx={{ maxWidth: 860 }}>
          <CardContent component="form" onSubmit={(event) => void handleSubmit(event as FormEvent)}>
            <Typography variant="h6" sx={{ mb: 2 }}>Empresa</Typography>
            <Box sx={grid}>
              {field("company_name", "Razón social", { required: true })}
              {field("tax_id", "RUC")}
              {field("phone", "Teléfono")}
              {field("email", "Correo", { type: "email" })}
              {field("address", "Dirección", { sx: { gridColumn: "1 / -1" } })}
            </Box>
            <Typography variant="h6" sx={{ mt: 4, mb: 2 }}>Cotizaciones</Typography>
            <Box sx={grid}>
              {field("currency", "Moneda", {
                select: true,
                children: [
                  <MenuItem key="PEN" value="PEN">Soles (S/)</MenuItem>,
                  <MenuItem key="USD" value="USD">Dólares (US$)</MenuItem>,
                ],
              })}
              {field("exchange_rate", "Tipo de cambio (soles por dólar)", number(0.0001, 1000, "any"))}
              {field("tax_percent", "IGV (%)", { required: true, ...number(0, 100, "any") })}
              {field("validity_days", "Validez (días)", { required: true, ...number(1, 365, "1") })}
              {field("default_markup_percent", "Ganancia general (%)", {
                ...number(0, 1000, "any"),
                helperText: "Sobre el costo, si el cliente y la categoría no tienen una propia.",
              })}
              {field("min_markup_percent", "Recargo mínimo para vendedores (%)", {
                required: true,
                ...number(0, 1000, "any"),
                helperText: "Sobre el costo. Con 0 no pueden vender por debajo del costo.",
              })}
              {field("terms", "Condiciones habituales", {
                multiline: true,
                minRows: 4,
                sx: { gridColumn: "1 / -1" },
                placeholder: "Forma de pago, plazo de entrega, garantía",
              })}
            </Box>
            <Button type="submit" variant="contained" disabled={isSaving} sx={{ mt: 3 }}>
              {isSaving ? "Guardando..." : "Guardar"}
            </Button>
          </CardContent>
        </Card>
      )}
      {form && <LogoCard onMessage={setMessage} />}
      {form && <CategoryMarkupsCard onMessage={setMessage} />}
      <Snackbar open={Boolean(message)} autoHideDuration={4000} onClose={() => setMessage("")} message={message} />
    </DashboardLayout>
  );
}
