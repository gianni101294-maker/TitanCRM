import { useState, type FormEvent } from "react";
import {
  Alert,
  Autocomplete,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  MenuItem,
  Switch,
  TextField,
} from "@mui/material";

import { getErrorMessage } from "@/utils/format";
import {
  saveProduct,
  type Currency,
  type Product,
  type ProductSave,
} from "../api/products";

interface ProductFormDialogProps {
  product: Product | null;
  brands: string[];
  categories: string[];
  onClose: () => void;
  onSaved: () => void;
}

export function ProductFormDialog({
  product,
  brands,
  categories,
  onClose,
  onSaved,
}: ProductFormDialogProps) {
  const [form, setForm] = useState({
    sku: product?.sku ?? "",
    client_code: product?.client_code ?? "",
    name: product?.name ?? "",
    description: product?.description ?? "",
    brand: product?.brand ?? "",
    category: product?.category ?? "",
    unit: product?.unit ?? "und",
    currency: product?.currency ?? ("PEN" as Currency),
    cost: product?.cost ? String(Number(product.cost)) : "",
    price: product ? String(Number(product.price)) : "",
    is_active: product?.is_active ?? true,
  });
  const [error, setError] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  const set = (field: keyof typeof form, value: string | boolean) =>
    setForm((current) => ({ ...current, [field]: value }));

  const cost = Number(form.cost);
  const price = Number(form.price);
  const margin = form.cost && price > 0 ? ((price - cost) / price) * 100 : null;

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setIsSaving(true);
    setError("");
    try {
      const payload: ProductSave = {
        ...form,
        cost: form.cost || null,
        price: form.price || "0",
      };
      await saveProduct(payload, product?.id);
      onSaved();
    } catch (failure) {
      setError(getErrorMessage(failure, "No se pudo guardar el material."));
      setIsSaving(false);
    }
  }

  const number = { htmlInput: { min: 0, step: "any" } };

  return (
    <Dialog open onClose={isSaving ? undefined : onClose} fullWidth maxWidth="sm">
      <Box component="form" onSubmit={(event) => void handleSubmit(event)}>
        <DialogTitle>{product ? "Editar material" : "Nuevo material"}</DialogTitle>
        <DialogContent>
          {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
          <Box
            sx={{
              display: "grid",
              gap: 2,
              pt: 1,
              gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" },
              "& .wide": { gridColumn: "1 / -1" },
            }}
          >
            <TextField
              className="wide"
              label="Descripción del material"
              required
              autoFocus
              value={form.name}
              onChange={(event) => set("name", event.target.value)}
              slotProps={{ htmlInput: { maxLength: 255 } }}
            />
            <TextField
              label="Código Odoo"
              value={form.sku}
              onChange={(event) => set("sku", event.target.value)}
              slotProps={{ htmlInput: { maxLength: 80 } }}
            />
            <TextField
              label="Código del cliente"
              value={form.client_code}
              onChange={(event) => set("client_code", event.target.value)}
              slotProps={{ htmlInput: { maxLength: 80 } }}
            />
            <Autocomplete
              freeSolo
              options={categories}
              inputValue={form.category}
              onInputChange={(_, value) => set("category", value)}
              renderInput={(params) => <TextField {...params} label="Categoría" />}
            />
            <Autocomplete
              freeSolo
              options={brands}
              inputValue={form.brand}
              onInputChange={(_, value) => set("brand", value)}
              renderInput={(params) => <TextField {...params} label="Marca" />}
            />
            <TextField
              select
              label="Moneda"
              value={form.currency}
              onChange={(event) => set("currency", event.target.value)}
            >
              <MenuItem value="PEN">Soles (S/)</MenuItem>
              <MenuItem value="USD">Dólares (US$)</MenuItem>
            </TextField>
            <TextField
              label="Unidad"
              required
              value={form.unit}
              onChange={(event) => set("unit", event.target.value)}
              slotProps={{ htmlInput: { maxLength: 20 } }}
            />
            <TextField
              label="Costo sin IGV"
              type="number"
              value={form.cost}
              onChange={(event) => set("cost", event.target.value)}
              slotProps={number}
              helperText="Los vendedores no lo ven"
            />
            <TextField
              label="Precio de venta sin IGV"
              type="number"
              value={form.price}
              onChange={(event) => set("price", event.target.value)}
              slotProps={number}
              helperText={
                margin === null ? " " : `Margen sobre la venta: ${margin.toFixed(1)} %`
              }
            />
            <TextField
              className="wide"
              label="Detalle técnico"
              multiline
              minRows={2}
              value={form.description}
              onChange={(event) => set("description", event.target.value)}
              slotProps={{ htmlInput: { maxLength: 4000 } }}
            />
            <FormControlLabel
              className="wide"
              control={
                <Switch
                  checked={form.is_active}
                  onChange={(event) => set("is_active", event.target.checked)}
                />
              }
              label="Disponible para cotizar"
            />
          </Box>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 3 }}>
          <Button onClick={onClose} disabled={isSaving}>Cancelar</Button>
          <Button type="submit" variant="contained" disabled={isSaving}>
            {isSaving ? "Guardando..." : "Guardar"}
          </Button>
        </DialogActions>
      </Box>
    </Dialog>
  );
}
