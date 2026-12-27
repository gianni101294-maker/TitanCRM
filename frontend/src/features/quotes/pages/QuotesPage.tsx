import { useEffect, useMemo, useState } from "react";
import { Add } from "@mui/icons-material";
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  LinearProgress,
  Link,
  MenuItem,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  TextField,
} from "@mui/material";

import { ResponsiveTable } from "@/components/common/ResponsiveTable";
import { Link as RouterLink } from "react-router-dom";

import { EmptyState } from "@/components/common/EmptyState";
import { PageHeader } from "@/components/common/PageHeader";
import { SearchBar } from "@/components/common/SearchBar";
import { DashboardLayout } from "@/layouts/DashboardLayout";
import { formatDate, formatMoney, getErrorMessage, todayISO } from "@/utils/format";
import { getQuotes, QUOTE_STATUS, type QuoteSummary } from "../api/quotes";

export function QuotesPage() {
  const [quotes, setQuotes] = useState<QuoteSummary[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");

  useEffect(() => {
    getQuotes()
      .then(setQuotes)
      .catch((failure: unknown) =>
        setError(getErrorMessage(failure, "No se pudieron cargar las cotizaciones.")),
      )
      .finally(() => setIsLoading(false));
  }, []);

  const visible = useMemo(() => {
    const text = search.trim().toLowerCase();
    return quotes.filter(
      (quote) =>
        (!status || quote.status === status) &&
        `${quote.number} ${quote.title} ${quote.customer_name}`.toLowerCase().includes(text),
    );
  }, [quotes, search, status]);

  const today = todayISO();

  return (
    <DashboardLayout title="Cotizaciones">
      <PageHeader
        title="Cotizaciones"
        description="Arma la cotización desde el catálogo o desde el Excel del pedido."
        action={
          <Button component={RouterLink} to="/quotes/new" variant="contained" startIcon={<Add />}>
            Nueva cotización
          </Button>
        }
      />
      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
      <Card>
        <CardContent>
          <Box sx={{ display: "grid", gap: 2, mb: 2, gridTemplateColumns: { xs: "1fr", sm: "3fr 1fr" } }}>
            <SearchBar value={search} onChange={setSearch} placeholder="Buscar por número, cliente o referencia" />
            <TextField select label="Estado" value={status} onChange={(event) => setStatus(event.target.value)}>
              <MenuItem value="">Todos</MenuItem>
              {Object.entries(QUOTE_STATUS).map(([value, { label }]) => (
                <MenuItem key={value} value={value}>{label}</MenuItem>
              ))}
            </TextField>
          </Box>
          {isLoading ? (
            <LinearProgress />
          ) : visible.length === 0 ? (
            <EmptyState
              title={quotes.length ? "Sin resultados" : "Aún no hay cotizaciones"}
              description={quotes.length ? "Prueba con otra búsqueda." : "Crea la primera y descárgala en PDF."}
            />
          ) : (
            <ResponsiveTable>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>Número</TableCell>
                    <TableCell>Cliente</TableCell>
                    <TableCell>Referencia</TableCell>
                    <TableCell>Fecha</TableCell>
                    <TableCell>Vence</TableCell>
                    <TableCell>Estado</TableCell>
                    <TableCell>Creada por</TableCell>
                    <TableCell align="right">Total con IGV</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {visible.map((quote) => (
                    <TableRow key={quote.id} hover>
                      <TableCell sx={{ whiteSpace: "nowrap" }}>
                        <Link component={RouterLink} to={`/quotes/${quote.id}`} sx={{ fontWeight: 600 }}>
                          {quote.number}
                        </Link>
                      </TableCell>
                      <TableCell>{quote.customer_name}</TableCell>
                      <TableCell>{quote.title}</TableCell>
                      <TableCell>{formatDate(quote.issue_date)}</TableCell>
                      <TableCell
                        sx={{ color: quote.status === "sent" && quote.valid_until < today ? "error.main" : undefined }}
                      >
                        {formatDate(quote.valid_until)}
                      </TableCell>
                      <TableCell>
                        <Chip size="small" {...QUOTE_STATUS[quote.status]} />
                      </TableCell>
                      <TableCell>{quote.created_by_name ?? "—"}</TableCell>
                      <TableCell align="right" sx={{ whiteSpace: "nowrap", fontWeight: 600 }}>
                        {formatMoney(quote.total, quote.currency)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </ResponsiveTable>
          )}
        </CardContent>
      </Card>
    </DashboardLayout>
  );
}
