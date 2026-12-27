import { useEffect, useState, type FormEvent } from "react";
import { Alert, Box, Button, Card, CardContent, TextField, Typography } from "@mui/material";

import { getProductFilters } from "@/features/products/api/products";
import { getErrorMessage } from "@/utils/format";
import { getCategoryMarkups, saveCategoryMarkups } from "../api/settings";

export function CategoryMarkupsCard({ onMessage }: { onMessage: (message: string) => void }) {
  const [categories, setCategories] = useState<string[]>([]);
  const [values, setValues] = useState<Record<string, string>>({});
  const [isLoaded, setIsLoaded] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    Promise.all([getProductFilters(), getCategoryMarkups()])
      .then(([filters, rules]) => {
        setCategories([
          ...new Set([...filters.categories, ...rules.map((rule) => rule.category)]),
        ]);
        setValues(
          Object.fromEntries(
            rules.map((rule) => [rule.category, String(Number(rule.markup_percent))]),
          ),
        );
        setIsLoaded(true);
      })
      .catch((failure: unknown) =>
        setError(getErrorMessage(failure, "No se pudieron cargar las ganancias.")),
      );
  }, []);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setIsSaving(true);
    setError("");
    try {
      await saveCategoryMarkups(
        Object.entries(values)
          .filter(([, value]) => value !== "")
          .map(([category, markup_percent]) => ({ category, markup_percent })),
      );
      onMessage("Ganancias guardadas.");
    } catch (failure) {
      setError(getErrorMessage(failure, "No se pudieron guardar las ganancias."));
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <Card sx={{ maxWidth: 860, mt: 3 }}>
      <CardContent>
        <form onSubmit={(event) => void handleSubmit(event)}>
          <Typography variant="h6">Ganancia por categoría</Typography>
          <Typography color="text.secondary" sx={{ mb: 2 }}>
            Porcentaje sobre el costo, sin IGV. La ganancia de un cliente se pone en su ficha y
            tiene prioridad.
          </Typography>
          {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
          {isLoaded && categories.length === 0 && (
            <Typography>Primero agrega materiales con categoría en el catálogo.</Typography>
          )}
          <Box
            sx={{
              display: "grid",
              gap: 2,
              gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr", md: "repeat(3, 1fr)" },
            }}
          >
            {categories.map((category) => (
              <TextField
                key={category}
                type="number"
                label={category}
                value={values[category] ?? ""}
                onChange={(event) =>
                  setValues((current) => ({ ...current, [category]: event.target.value }))
                }
                placeholder="Usa la general"
                slotProps={{
                  inputLabel: { shrink: true },
                  htmlInput: { min: 0, max: 1000, step: "any" },
                }}
              />
            ))}
          </Box>
          {categories.length > 0 && (
            <Button type="submit" variant="contained" disabled={isSaving} sx={{ mt: 3 }}>
              {isSaving ? "Guardando..." : "Guardar ganancias"}
            </Button>
          )}
        </form>
      </CardContent>
    </Card>
  );
}
