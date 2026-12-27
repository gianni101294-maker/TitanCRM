import { useCallback, useEffect, useMemo, useState } from "react";
import { Add, Download, UploadFile } from "@mui/icons-material";
import {
  Alert,
  Autocomplete,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  LinearProgress,
  MenuItem,
  Snackbar,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from "@mui/material";

import { ResponsiveTable } from "@/components/common/ResponsiveTable";
import { useNavigate, useParams } from "react-router-dom";

import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { PageHeader } from "@/components/common/PageHeader";
import { usePermissions } from "@/features/auth/hooks/usePermissions";
import { PERMISSIONS } from "@/features/auth/permissions";
import { getCustomers, type Customer } from "@/features/customers/api/customers";
import {
  getOpportunities,
  type Opportunity,
} from "@/features/opportunities/api/opportunities";
import type { Currency, OrderLine, OrderResult, Product } from "@/features/products/api/products";
import { ExcelImportDialog } from "@/features/products/components/ExcelImportDialog";
import { getCompanySettings, type CompanySettings } from "@/features/settings/api/settings";
import { DashboardLayout } from "@/layouts/DashboardLayout";
import { formatMoney, getErrorMessage, todayISO } from "@/utils/format";
import {
  deleteQuote,
  getPrice,
  getQuote,
  QUOTE_STATUS,
  saveQuote,
  setQuoteStatus,
  type Quote,
  type QuoteStatus,
} from "../api/quotes";
import { ProductPicker } from "../components/ProductPicker";
import { lineFieldStyles } from "../components/lineFieldStyles";
import { QuoteLineRow } from "../components/QuoteLineRow";
import { downloadQuotePdf } from "../export/quotePdf";
import {
  calculateTotals,
  convertPrice,
  emptyLine,
  lineFromOrder,
  lineFromProduct,
  linesFromQuote,
  round,
  type Line,
} from "../lines";

interface HeaderForm {
  title: string;
  customer_id: number | null;
  opportunity_id: number | null;
  currency: Currency;
  exchange_rate: string;
  issue_date: string;
  validity_days: string;
  discount_percent: string;
  tax_percent: string;
  terms: string;
}

const headerFromQuote = (quote: Quote): HeaderForm => ({
  title: quote.title,
  customer_id: quote.customer_id,
  opportunity_id: quote.opportunity_id,
  currency: quote.currency,
  exchange_rate: quote.exchange_rate ? String(Number(quote.exchange_rate)) : "",
  issue_date: quote.issue_date,
  validity_days: String(quote.validity_days),
  discount_percent: String(Number(quote.discount_percent)),
  tax_percent: String(Number(quote.tax_percent)),
  terms: quote.terms ?? "",
});

const headerFromSettings = (settings: CompanySettings): HeaderForm => ({
  title: "",
  customer_id: null,
  opportunity_id: null,
  currency: settings.currency,
  exchange_rate: settings.exchange_rate ? String(Number(settings.exchange_rate)) : "",
  issue_date: todayISO(),
  validity_days: String(settings.validity_days),
  discount_percent: "0",
  tax_percent: String(Number(settings.tax_percent)),
  terms: settings.terms ?? "",
});

const NEXT_STATUS: Record<QuoteStatus, { status: QuoteStatus; label: string }[]> = {
  draft: [{ status: "sent", label: "Marcar como enviada" }],
  sent: [
    { status: "accepted", label: "Aceptada" },
    { status: "rejected", label: "Rechazada" },
    { status: "draft", label: "Volver a borrador" },
  ],
  accepted: [{ status: "draft", label: "Volver a borrador" }],
  rejected: [{ status: "draft", label: "Volver a borrador" }],
};

const isPositive = (value: string) => Number(value) > 0;

export function QuoteEditorPage() {
  const { quoteId = "new" } = useParams();
  // La clave reinicia el formulario al cambiar de cotización.
  return <QuoteEditor key={quoteId} quoteId={quoteId === "new" ? null : Number(quoteId)} />;
}

function QuoteEditor({ quoteId }: { quoteId: number | null }) {
  const navigate = useNavigate();
  const { can } = usePermissions();
  const showCosts = can(PERMISSIONS.COSTS_VIEW);

  const [quote, setQuote] = useState<Quote | null>(null);
  const [company, setCompany] = useState<CompanySettings | null>(null);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [opportunities, setOpportunities] = useState<Opportunity[]>([]);
  const [form, setForm] = useState<HeaderForm | null>(null);
  const [lines, setLines] = useState<Line[]>([]);
  const [isDirty, setIsDirty] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [isImporting, setIsImporting] = useState(false);
  const [pendingOrder, setPendingOrder] = useState<OrderLine[] | null>(null);
  const [pendingRate, setPendingRate] = useState("");
  const [adjustment, setAdjustment] = useState("");
  const [isConfirmingDelete, setIsConfirmingDelete] = useState(false);

  const show = useCallback((data: Quote) => {
    setQuote(data);
    setForm(headerFromQuote(data));
    setLines(linesFromQuote(data));
    setIsDirty(false);
  }, []);

  useEffect(() => {
    let isCurrent = true;
    Promise.all([
      getCompanySettings(),
      getCustomers(),
      getOpportunities(),
      quoteId ? getQuote(quoteId) : null,
    ])
      .then(([settings, customerList, opportunityList, saved]) => {
        if (!isCurrent) return;
        setCompany(settings);
        setCustomers(customerList);
        setOpportunities(opportunityList);
        if (saved) show(saved);
        else setForm(headerFromSettings(settings));
      })
      .catch((failure: unknown) => {
        if (isCurrent) setError(getErrorMessage(failure, "No se pudo abrir la cotización."));
      });
    return () => {
      isCurrent = false;
    };
  }, [quoteId, show]);

  useEffect(() => {
    if (!isDirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [isDirty]);

  const changeLine = useCallback(
    (key: string, field: "name" | "unit" | "quantity" | "unit_price", value: string) => {
      setLines((current) =>
        current.map((line) => (line.key === key ? { ...line, [field]: value } : line)),
      );
      setIsDirty(true);
    },
    [],
  );

  const removeLine = useCallback((key: string) => {
    setLines((current) => current.filter((line) => line.key !== key));
    setIsDirty(true);
  }, []);

  const totals = useMemo(
    () => calculateTotals(lines, Number(form?.discount_percent), Number(form?.tax_percent)),
    [lines, form?.discount_percent, form?.tax_percent],
  );

  if (!form) {
    return (
      <DashboardLayout title="Cotización">
        {error ? <Alert severity="error">{error}</Alert> : <LinearProgress />}
      </DashboardLayout>
    );
  }

  const header = form;
  const status = quote?.status ?? "draft";
  const readOnly = status !== "draft";
  const rate = Number(header.exchange_rate);
  const withoutPrice = lines.filter((line) => !isPositive(line.unit_price)).length;

  const belowMinimum = readOnly ? 0 : lines.filter((line) => line.below_minimum).length;

  function setField<K extends keyof HeaderForm>(field: K, value: HeaderForm[K]) {
    setForm((current) => current && { ...current, [field]: value });
    setIsDirty(true);
  }

  function addLines(added: Line[]) {
    setLines((current) => [...current, ...added]);
    setIsDirty(true);
  }

  async function addProduct(product: Product) {
    let quoted;
    try {
      quoted = await getPrice(product.id, header.customer_id);
    } catch (failure) {
      setError(getErrorMessage(failure, "No se pudo obtener el precio del material."));
      return;
    }
    const price = convertPrice(Number(quoted.price), quoted.currency, header.currency, rate);
    if (price === null) {
      setError("Ese material está en otra moneda. Indica primero el tipo de cambio.");
      return;
    }
    setError("");
    addLines([lineFromProduct(product, price)]);
    setMessage(`Agregado: ${product.name}`);
  }

  function changeCurrency(currency: Currency) {
    const converted = lines.map((line) => {
      const price = convertPrice(Number(line.unit_price), header.currency, currency, rate);
      const cost =
        line.unit_cost === null
          ? null
          : convertPrice(Number(line.unit_cost), header.currency, currency, rate);
      return price === null
        ? null
        : { ...line, unit_price: String(price), unit_cost: cost === null ? null : String(cost) };
    });
    if (converted.includes(null)) {
      setError("Para cambiar la moneda, indica primero el tipo de cambio.");
      return;
    }
    setError("");
    setLines(converted as Line[]);
    setField("currency", currency);
  }

  function insertOrder(order: OrderLine[], orderRate: number, ignoreCurrency = false) {
    const toQuoteCurrency = (amount: number, currency: Currency) =>
      ignoreCurrency ? amount : convertPrice(amount, currency, header.currency, orderRate);

    addLines(
      order.map((line) =>
        lineFromOrder(
          line,
          toQuoteCurrency(Number(line.unit_price), line.currency) ?? 0,
          line.unit_cost === null || line.cost_currency === null
            ? null
            : toQuoteCurrency(Number(line.unit_cost), line.cost_currency),
        ),
      ),
    );
    setPendingOrder(null);
    const matched = order.filter((line) => line.product_id !== null).length;
    setMessage(`${order.length} partidas agregadas. ${matched} están en el catálogo.`);
  }

  function handleOrder(result: OrderResult) {
    setIsImporting(false);
    setError(
      result.issues.length
        ? `No se cargaron ${result.issues.length} filas del Excel. ${result.issues
            .slice(0, 5)
            .map((issue) => `Fila ${issue.row}: ${issue.message}`)
            .join(" ")}`
        : "",
    );
    const mixed = result.lines.some(
      (line) => line.currency !== header.currency && Number(line.unit_price) > 0,
    );
    if (mixed) {
      setPendingRate(header.exchange_rate);
      setPendingOrder(result.lines);
    } else {
      insertOrder(result.lines, rate, true);
    }
  }

  function applyAdjustment() {
    const factor = 1 + Number(adjustment) / 100;
    setLines((current) =>
      current.map((line) =>
        isPositive(line.unit_price)
          ? { ...line, unit_price: String(round(Number(line.unit_price) * factor, 4)) }
          : line,
      ),
    );
    setIsDirty(true);
    setMessage(`Precios ajustados ${Number(adjustment) > 0 ? "+" : ""}${Number(adjustment)} %.`);
    setAdjustment("");
  }

  async function save(): Promise<Quote | null> {
    if (!header.customer_id || !header.title.trim()) {
      setError("Elige el cliente y escribe una referencia antes de guardar.");
      return null;
    }
    const incomplete = lines.findIndex((line) => !line.name.trim() || !isPositive(line.quantity));
    if (incomplete >= 0) {
      setError(`La partida ${incomplete + 1} necesita descripción y una cantidad mayor que cero.`);
      return null;
    }
    const saved = await saveQuote(
      {
        ...header,
        customer_id: header.customer_id,
        exchange_rate: header.exchange_rate || null,
        validity_days: Number(header.validity_days),
        discount_percent: header.discount_percent || "0",
        tax_percent: header.tax_percent || "0",
        items: lines.map((line) => ({
          id: line.id,
          product_id: line.product_id,
          sku: line.sku,
          name: line.name,
          unit: line.unit.trim() || "und",
          quantity: String(round(Number(line.quantity))),
          unit_price: String(round(Number(line.unit_price), 4)),
          unit_cost: line.id === null ? line.unit_cost : null,
        })),
      },
      quote?.id,
    );
    show(saved);
    return saved;
  }

  async function run(task: () => Promise<void>, fallback: string) {
    setIsBusy(true);
    setError("");
    try {
      await task();
    } catch (failure) {
      setError(getErrorMessage(failure, fallback));
    } finally {
      setIsBusy(false);
    }
  }

  /** Guarda si hay cambios y entrega la versión vigente. */
  async function current() {
    return isDirty || !quote ? save() : quote;
  }

  function goToSaved(saved: Quote) {
    if (!quoteId) navigate(`/quotes/${saved.id}`, { replace: true });
  }

  const handleSave = () =>
    run(async () => {
      const saved = await save();
      if (!saved) return;
      setMessage("Cotización guardada.");
      goToSaved(saved);
    }, "No se pudo guardar la cotización.");

  const handleDownload = () =>
    run(async () => {
      const saved = await current();
      if (!saved || !company) return;
      if (
        !showCosts &&
        saved.status === "draft" &&
        saved.items.some((item) => item.below_minimum)
      ) {
        setError("Hay precios por debajo del mínimo. Súbelos o pide a un supervisor que envíe la cotización.");
        goToSaved(saved);
        return;
      }
      await downloadQuotePdf(saved, company);
      goToSaved(saved);
    }, "No se pudo generar el PDF.");

  const handleStatus = (next: QuoteStatus) =>
    run(async () => {
      const saved = await current();
      if (!saved) return;
      show(await setQuoteStatus(saved.id, next));
      goToSaved(saved);
    }, "No se pudo cambiar el estado.");

  const handleDelete = () =>
    run(async () => {
      if (!quote) return;
      await deleteQuote(quote.id);
      navigate("/quotes", { replace: true });
    }, "No se pudo eliminar la cotización.");

  const usdCount = pendingOrder?.filter(
    (line) => line.currency !== header.currency && Number(line.unit_price) > 0,
  ).length;
  const otherCurrency = header.currency === "PEN" ? "dólares" : "soles";
  const ownCurrency = header.currency === "PEN" ? "soles" : "dólares";
  const customerOpportunities = opportunities.filter(
    (item) => item.customer_id === header.customer_id,
  );

  return (
    <DashboardLayout title="Cotización">
      <PageHeader
        title={quote ? quote.number : "Nueva cotización"}
        action={
          <Box sx={{ display: "flex", gap: 1, flexWrap: "wrap", alignItems: "center" }}>
            <Chip {...QUOTE_STATUS[status]} />
            {quote &&
              NEXT_STATUS[status].map((next) => (
                <Button key={next.status} disabled={isBusy} onClick={() => void handleStatus(next.status)}>
                  {next.label}
                </Button>
              ))}
            <Button
              variant="outlined"
              startIcon={<Download />}
              disabled={isBusy || lines.length === 0}
              onClick={() => void handleDownload()}
            >
              PDF
            </Button>
            {!readOnly && (
              <Button variant="contained" disabled={isBusy || (!isDirty && quote !== null)} onClick={() => void handleSave()}>
                {isBusy ? "Procesando..." : "Guardar"}
              </Button>
            )}
          </Box>
        }
      />

      {error && <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError("")}>{error}</Alert>}
      {readOnly && (
        <Alert severity="info" sx={{ mb: 2 }}>
          Para cambiar precios o partidas, devuélvela a borrador.
        </Alert>
      )}

      <Card sx={{ mb: 2 }}>
        <CardContent
          sx={{
            display: "grid",
            gap: 2,
            gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr", lg: "repeat(4, 1fr)" },
          }}
        >
          <Autocomplete
            sx={{ gridColumn: { lg: "span 2" } }}
            disabled={readOnly}
            options={customers}
            value={customers.find((item) => item.id === header.customer_id) ?? null}
            onChange={(_, value) => {
              setField("customer_id", value?.id ?? null);
              setField("opportunity_id", null);
            }}
            getOptionLabel={(item) => item.company_name}
            getOptionKey={(item) => item.id}
            renderInput={(params) => <TextField {...params} label="Cliente" required />}
          />
          <TextField
            sx={{ gridColumn: { lg: "span 2" } }}
            label="Referencia"
            required
            disabled={readOnly}
            placeholder="Obra, pedido o requerimiento"
            value={header.title}
            onChange={(event) => setField("title", event.target.value)}
            slotProps={{ htmlInput: { maxLength: 200 } }}
          />
          <TextField
            select
            label="Oportunidad"
            disabled={readOnly || customerOpportunities.length === 0}
            value={
              customerOpportunities.some((item) => item.id === header.opportunity_id)
                ? header.opportunity_id
                : ""
            }
            onChange={(event) => setField("opportunity_id", Number(event.target.value) || null)}
          >
            <MenuItem value="">Sin oportunidad</MenuItem>
            {customerOpportunities.map((item) => (
              <MenuItem key={item.id} value={item.id}>{item.title}</MenuItem>
            ))}
          </TextField>
          <TextField
            label="Fecha"
            type="date"
            disabled={readOnly}
            value={header.issue_date}
            onChange={(event) => setField("issue_date", event.target.value)}
            slotProps={{ inputLabel: { shrink: true } }}
          />
          <TextField
            label="Validez (días)"
            type="number"
            disabled={readOnly}
            value={header.validity_days}
            onChange={(event) => setField("validity_days", event.target.value)}
            slotProps={{ htmlInput: { min: 1, max: 365 } }}
          />
          <Box sx={{ display: "grid", gap: 2, gridTemplateColumns: "1fr 1fr" }}>
            <TextField
              select
              label="Moneda"
              disabled={readOnly}
              value={header.currency}
              onChange={(event) => changeCurrency(event.target.value as Currency)}
            >
              <MenuItem value="PEN">S/</MenuItem>
              <MenuItem value="USD">US$</MenuItem>
            </TextField>
            <TextField
              label="T. de cambio"
              type="number"
              disabled={readOnly}
              value={header.exchange_rate}
              onChange={(event) => setField("exchange_rate", event.target.value)}
              slotProps={{ htmlInput: { min: 0, step: "any" } }}
            />
          </Box>
        </CardContent>
      </Card>

      <Card sx={{ mb: 2 }}>
        <CardContent>
          {!readOnly && (
            <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1.5, mb: 2, alignItems: "center" }}>
              <ProductPicker onSelect={(product) => void addProduct(product)} />
              <Button startIcon={<UploadFile />} variant="outlined" onClick={() => setIsImporting(true)}>
                Cargar pedido Excel
              </Button>
              <Button startIcon={<Add />} onClick={() => addLines([emptyLine()])}>
                Partida libre
              </Button>
              <Box
                component="form"
                sx={{ display: "flex", gap: 1 }}
                onSubmit={(event) => {
                  event.preventDefault();
                  applyAdjustment();
                }}
              >
                <TextField
                  size="small"
                  type="number"
                  label="Ajustar precios %"
                  value={adjustment}
                  onChange={(event) => setAdjustment(event.target.value)}
                  sx={{ width: 180 }}
                  slotProps={{ htmlInput: { min: -99, max: 1000, step: "any" } }}
                />
                <Button type="submit" disabled={!Number(adjustment) || lines.length === 0}>
                  Aplicar a todos
                </Button>
              </Box>
            </Box>
          )}

          {withoutPrice > 0 && (
            <Alert severity="warning" sx={{ mb: 2 }}>
              {withoutPrice === 1 ? "Falta el precio de 1 partida" : `Falta el precio de ${withoutPrice} partidas`}.
              Complétalo antes de enviar la cotización.
            </Alert>
          )}

          {belowMinimum > 0 && (
            <Alert severity={showCosts ? "warning" : "error"} sx={{ mb: 2 }}>
              {belowMinimum === 1
                ? "1 partida está por debajo del precio mínimo para vendedores."
                : `${belowMinimum} partidas están por debajo del precio mínimo para vendedores.`}{" "}
              {showCosts
                ? "Tú puedes enviarla de todos modos."
                : "Sube esos precios y guarda, o pide a un supervisor que la envíe."}
            </Alert>
          )}

          {lines.length === 0 ? (
            <Typography color="text.secondary" sx={{ py: 4, textAlign: "center" }}>
              Busca materiales en el catálogo o carga el Excel del pedido.
            </Typography>
          ) : (
            <ResponsiveTable sx={{ maxHeight: "70vh" }}>
              <Table size="small" stickyHeader sx={{ ...lineFieldStyles, "& td": { px: 1, py: 0.5 }, "& th": { px: 1 } }}>
                <TableHead>
                  <TableRow>
                    <TableCell>N.º</TableCell>
                    <TableCell>Código</TableCell>
                    <TableCell>Descripción</TableCell>
                    <TableCell>Und.</TableCell>
                    <TableCell>Cantidad</TableCell>
                    <TableCell>P. unitario</TableCell>
                    <TableCell align="right">Importe</TableCell>
                    {showCosts && <TableCell align="right">Costo y margen</TableCell>}
                    {!readOnly && <TableCell />}
                  </TableRow>
                </TableHead>
                <TableBody>
                  {lines.map((line, index) => (
                    <QuoteLineRow
                      key={line.key}
                      line={line}
                      index={index}
                      currency={header.currency}
                      readOnly={readOnly}
                      showCosts={showCosts}
                      onChange={changeLine}
                      onRemove={removeLine}
                    />
                  ))}
                </TableBody>
              </Table>
            </ResponsiveTable>
          )}
        </CardContent>
      </Card>

      <Box sx={{ display: "grid", gap: 2, gridTemplateColumns: { xs: "1fr", md: "3fr 2fr" }, alignItems: "start" }}>
        <Card>
          <CardContent>
            <TextField
              fullWidth
              multiline
              minRows={5}
              label="Condiciones"
              disabled={readOnly}
              placeholder="Forma de pago, plazo de entrega, garantía"
              value={header.terms}
              onChange={(event) => setField("terms", event.target.value)}
            />
            {quote && can(PERMISSIONS.QUOTES_DELETE) && (
              <Button color="error" sx={{ mt: 2 }} disabled={isBusy} onClick={() => setIsConfirmingDelete(true)}>
                Eliminar cotización
              </Button>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardContent sx={{ display: "grid", gap: 1.5 }}>
            <Row label="Subtotal" value={formatMoney(totals.subtotal, header.currency)} />
            <Row
              label={
                <PercentField label="Descuento %" value={header.discount_percent} disabled={readOnly} onChange={(value) => setField("discount_percent", value)} />
              }
              value={`-${formatMoney(totals.discount, header.currency)}`}
            />
            <Row
              label={
                <PercentField label="IGV %" value={header.tax_percent} disabled={readOnly} onChange={(value) => setField("tax_percent", value)} />
              }
              value={formatMoney(totals.tax, header.currency)}
            />
            <Box sx={{ borderTop: 2, borderColor: "primary.main", pt: 1.5 }}>
              <Row label="Total" value={formatMoney(totals.total, header.currency)} strong />
            </Box>
            {showCosts && quote && lines.length > 0 && (
              <Typography variant="body2" color="text.secondary">
                {isDirty
                  ? "Guarda para ver el margen actualizado."
                  : quote.margin !== null
                    ? `Margen: ${formatMoney(quote.margin, header.currency)} (${Number(quote.margin_percent).toFixed(1)} % de la venta).`
                    : `No se puede calcular el margen: falta el costo de ${quote.items_without_cost} partidas.`}
              </Typography>
            )}
          </CardContent>
        </Card>
      </Box>

      {isImporting && (
        <ExcelImportDialog
          mode="order"
          customerId={header.customer_id}
          onClose={() => setIsImporting(false)} onRead={handleOrder} />
      )}

      {pendingOrder && (
        <Dialog open onClose={() => setPendingOrder(null)} maxWidth="xs" fullWidth>
          <DialogTitle>Hay precios en {otherCurrency}</DialogTitle>
          <DialogContent>
            <Typography sx={{ mb: 2 }}>
              {usdCount} de {pendingOrder.length} partidas tienen el precio en {otherCurrency}. Indica el
              tipo de cambio para pasarlas a {ownCurrency}.
            </Typography>
            <TextField
              autoFocus
              fullWidth
              type="number"
              label="Soles por dólar"
              value={pendingRate}
              onChange={(event) => setPendingRate(event.target.value)}
              slotProps={{ htmlInput: { min: 0, step: "any" } }}
            />
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 3, flexWrap: "wrap", gap: 1 }}>
            <Button onClick={() => insertOrder(pendingOrder, 0, true)}>Ya están en {ownCurrency}</Button>
            <Button
              variant="contained"
              disabled={!isPositive(pendingRate)}
              onClick={() => {
                setField("exchange_rate", pendingRate);
                insertOrder(pendingOrder, Number(pendingRate));
              }}
            >
              Convertir
            </Button>
          </DialogActions>
        </Dialog>
      )}

      <ConfirmDialog
        open={isConfirmingDelete}
        title="Eliminar cotización"
        description={`Se eliminará ${quote?.number ?? ""}. No se puede deshacer.`}
        confirmLabel="Eliminar"
        isLoading={isBusy}
        onClose={() => setIsConfirmingDelete(false)}
        onConfirm={() => void handleDelete()}
      />
      <Snackbar open={Boolean(message)} autoHideDuration={4000} onClose={() => setMessage("")} message={message} />
    </DashboardLayout>
  );
}

function Row({ label, value, strong = false }: { label: React.ReactNode; value: string; strong?: boolean }) {
  return (
    <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 2 }}>
      <Typography component="div" variant={strong ? "h6" : "body1"}>{label}</Typography>
      <Typography variant={strong ? "h6" : "body1"} sx={{ whiteSpace: "nowrap" }}>{value}</Typography>
    </Box>
  );
}

function PercentField(props: {
  label: string;
  value: string;
  disabled: boolean;
  onChange: (value: string) => void;
}) {
  return (
    <TextField
      size="small"
      type="number"
      label={props.label}
      value={props.value}
      disabled={props.disabled}
      onChange={(event) => props.onChange(event.target.value)}
      sx={{ width: 130 }}
      slotProps={{ htmlInput: { min: 0, max: 100, step: "any" } }}
    />
  );
}
