import { useState, type ChangeEvent } from "react";
import { UploadFile } from "@mui/icons-material";
import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  LinearProgress,
  MenuItem,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from "@mui/material";

import { getErrorMessage } from "@/utils/format";
import {
  importProducts,
  previewImport,
  readOrder,
  type Currency,
  type ImportField,
  type ImportIssue,
  type ImportMapping,
  type ImportOptions,
  type ImportResult,
  type OrderResult,
  type SheetPreview,
} from "../api/products";

const LABELS: Record<ImportField, string> = {
  sku: "Código Odoo",
  client_code: "Código del cliente",
  name: "Descripción del material",
  description: "Detalle técnico",
  brand: "Marca",
  category: "Categoría",
  unit: "Unidad",
  currency: "Moneda",
  cost: "Costo sin IGV",
  price: "Precio de venta sin IGV",
  quantity: "Cantidad",
};

const FIELDS: Record<"catalog" | "order", ImportField[]> = {
  catalog: [
    "sku",
    "client_code",
    "name",
    "price",
    "cost",
    "unit",
    "category",
    "brand",
    "description",
    "currency",
  ],
  order: ["sku", "client_code", "name", "quantity", "unit", "cost", "price", "currency"],
};

function columnName(index: number) {
  return index < 26
    ? String.fromCharCode(65 + index)
    : `${String.fromCharCode(64 + Math.floor(index / 26))}${String.fromCharCode(65 + (index % 26))}`;
}

function Issues({ issues, total }: { issues: ImportIssue[]; total: number }) {
  if (!issues.length) return null;
  return (
    <Alert severity="warning" sx={{ mt: 2 }}>
      {total === 1 ? "Se omite 1 fila:" : `Se omiten ${total} filas:`}
      <Box component="ul" sx={{ m: 0, pl: 2.5, maxHeight: 160, overflowY: "auto" }}>
        {issues.map((issue) => (
          <li key={issue.row}>
            Fila {issue.row}: {issue.message}
          </li>
        ))}
      </Box>
    </Alert>
  );
}

type ExcelImportDialogProps = { onClose: () => void } & (
  | { mode: "catalog"; onImported: (result: ImportResult) => void }
  | { mode: "order"; customerId: number | null; onRead: (result: OrderResult) => void }
);

export function ExcelImportDialog(props: ExcelImportDialogProps) {
  const { mode, onClose } = props;
  const [file, setFile] = useState<File | null>(null);
  const [sheets, setSheets] = useState<SheetPreview[]>([]);
  const [sheetIndex, setSheetIndex] = useState(0);
  const [mapping, setMapping] = useState<ImportMapping>({});
  const [currency, setCurrency] = useState<Currency>("PEN");
  const [brand, setBrand] = useState("");
  const [markup, setMarkup] = useState("");
  const [trial, setTrial] = useState<ImportResult | null>(null);
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState("");

  const sheet = sheets[sheetIndex] as SheetPreview | undefined;
  const needsMarkup = mapping.cost !== undefined && mapping.price === undefined;
  const showsMarkup = mode === "order" || needsMarkup;
  const canContinue =
    (mapping.name !== undefined || mapping.sku !== undefined) &&
    (mode === "order" || !needsMarkup || (markup !== "" && Number(markup) >= 0));

  function selectSheet(list: SheetPreview[], index: number) {
    setSheetIndex(index);
    setMapping(
      Object.fromEntries(
        Object.entries(list[index].mapping).filter(([field]) =>
          FIELDS[mode].includes(field as ImportField),
        ),
      ),
    );
    setCurrency(list[index].currency ?? "PEN");
    setTrial(null);
    setError("");
  }

  async function run(task: () => Promise<void>) {
    setIsBusy(true);
    setError("");
    try {
      await task();
    } catch (failure) {
      setError(getErrorMessage(failure, "No se pudo procesar el archivo."));
    } finally {
      setIsBusy(false);
    }
  }

  function handleFile(event: ChangeEvent<HTMLInputElement>) {
    const selected = event.target.files?.[0];
    event.target.value = "";
    if (!selected) return;
    void run(async () => {
      const list = await previewImport(selected);
      setFile(selected);
      setSheets(list);
      selectSheet(list, 0);
    });
  }

  function handleContinue() {
    if (!file || !sheet) return;
    const options: ImportOptions = {
      sheet: sheet.name,
      header_row: sheet.header_row,
      mapping,
      currency,
      brand: brand.trim() || null,
      markup_percent: (showsMarkup && markup) || null,
      customer_id: props.mode === "order" ? props.customerId : null,
      dry_run: !trial,
    };
    void run(async () => {
      if (props.mode === "order") {
        props.onRead(await readOrder(file, options));
        return;
      }
      const result = await importProducts(file, options);
      if (result.dry_run) setTrial(result);
      else props.onImported(result);
    });
  }

  function change(apply: () => void) {
    apply();
    setTrial(null);
  }

  return (
    <Dialog open onClose={isBusy ? undefined : onClose} fullWidth maxWidth="md">
      <DialogTitle>
        {mode === "catalog" ? "Importar materiales desde Excel" : "Cargar pedido desde Excel"}
      </DialogTitle>
      {isBusy && <LinearProgress />}
      <DialogContent>
        {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

        <Typography color="text.secondary" sx={{ mb: 2 }}>
          {mode === "catalog"
            ? "Los códigos que ya existen se actualizan y los nuevos se agregan. Las celdas vacías no borran nada."
            : "Cada material se busca en el catálogo por su código. Si el Excel no trae costo ni precio, se usa el precio del catálogo."}
        </Typography>

        <Button component="label" variant={file ? "outlined" : "contained"} startIcon={<UploadFile />} disabled={isBusy}>
          {file ? `Cambiar archivo (${file.name})` : "Elegir archivo .xlsx"}
          <input type="file" hidden accept=".xlsx" onChange={handleFile} />
        </Button>

        {sheet && (
          <>
            <Box
              sx={{
                display: "grid",
                gap: 2,
                mt: 3,
                gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr", md: "repeat(3, 1fr)" },
              }}
            >
              {sheets.length > 1 && (
                <TextField
                  select
                  size="small"
                  label="Hoja"
                  value={sheetIndex}
                  onChange={(event) => selectSheet(sheets, Number(event.target.value))}
                >
                  {sheets.map((item, index) => (
                    <MenuItem key={item.name} value={index}>{item.name}</MenuItem>
                  ))}
                </TextField>
              )}
              {FIELDS[mode].map((field) => (
                <TextField
                  key={field}
                  select
                  size="small"
                  label={LABELS[field]}
                  value={mapping[field] ?? -1}
                  onChange={(event) =>
                    change(() => {
                      const column = Number(event.target.value);
                      setMapping((current) => {
                        const next = { ...current };
                        if (column < 0) delete next[field];
                        else next[field] = column;
                        return next;
                      });
                    })
                  }
                >
                  <MenuItem value={-1}><em>No está en el Excel</em></MenuItem>
                  {sheet.columns.map((name, index) => (
                    <MenuItem key={index} value={index}>
                      {columnName(index)}: {name || "(sin título)"}
                    </MenuItem>
                  ))}
                </TextField>
              ))}
              <TextField
                select
                size="small"
                label="Moneda si la celda no la indica"
                value={currency}
                onChange={(event) => change(() => setCurrency(event.target.value as Currency))}
              >
                <MenuItem value="PEN">Soles (S/)</MenuItem>
                <MenuItem value="USD">Dólares (US$)</MenuItem>
              </TextField>
              {mode === "catalog" && mapping.brand === undefined && (
                <TextField
                  size="small"
                  label="Marca para toda la hoja"
                  value={brand}
                  onChange={(event) => change(() => setBrand(event.target.value))}
                />
              )}
              {showsMarkup && (
                <TextField
                  size="small"
                  type="number"
                  required={mode === "catalog"}
                  label="Recargo sobre el costo (%)"
                  value={markup}
                  onChange={(event) => change(() => setMarkup(event.target.value))}
                  helperText={
                    mode === "order"
                      ? "Vacío: usa las ganancias configuradas. El IGV va aparte."
                      : "Escribe 0 para vender al costo. El IGV se suma en la cotización."
                  }
                  slotProps={{ htmlInput: { min: 0, max: 1000, step: "any" } }}
                />
              )}
            </Box>

            <Typography variant="subtitle2" sx={{ mt: 3, mb: 1 }}>
              Primeras filas (títulos en la fila {sheet.header_row})
            </Typography>
            <TableContainer sx={{ border: 1, borderColor: "divider", borderRadius: 1 }}>
              <Table size="small" sx={{ "& td, & th": { whiteSpace: "nowrap" } }}>
                <TableHead>
                  <TableRow>
                    {sheet.columns.map((name, index) => (
                      <TableCell key={index}>{columnName(index)}: {name}</TableCell>
                    ))}
                  </TableRow>
                </TableHead>
                <TableBody>
                  {sheet.rows.map((row, rowIndex) => (
                    <TableRow key={rowIndex}>
                      {row.map((value, index) => <TableCell key={index}>{value}</TableCell>)}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          </>
        )}

        {trial && (
          <>
            <Alert severity="info" sx={{ mt: 2 }}>
              Se agregarán {trial.created} materiales y se actualizarán {trial.updated}.{" "}
              {trial.unchanged > 0 && `${trial.unchanged} no cambian. `}
              {trial.without_price > 0 && `${trial.without_price} quedarán sin precio.`}
            </Alert>
            <Issues issues={trial.issues} total={trial.skipped} />
          </>
        )}
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 3 }}>
        <Button onClick={onClose} disabled={isBusy}>Cancelar</Button>
        <Button
          variant="contained"
          onClick={handleContinue}
          disabled={isBusy || !sheet || !canContinue}
        >
          {mode === "order" ? "Agregar a la cotización" : trial ? "Importar" : "Revisar cambios"}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
