import { useCallback, useEffect, useState } from "react";
import { Add, Delete, Edit, UploadFile } from "@mui/icons-material";
import {
  Alert,
  Autocomplete,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  FormControlLabel,
  IconButton,
  LinearProgress,
  Snackbar,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TablePagination,
  TableRow,
  TextField,
  Tooltip,
  Typography,
} from "@mui/material";

import { ResponsiveTable } from "@/components/common/ResponsiveTable";

import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { EmptyState } from "@/components/common/EmptyState";
import { PageHeader } from "@/components/common/PageHeader";
import { SearchBar } from "@/components/common/SearchBar";
import { usePermissions } from "@/features/auth/hooks/usePermissions";
import { PERMISSIONS } from "@/features/auth/permissions";
import { DashboardLayout } from "@/layouts/DashboardLayout";
import { formatMoney, getErrorMessage } from "@/utils/format";
import {
  deleteProduct,
  getProductFilters,
  getProducts,
  type Product,
} from "../api/products";
import { ExcelImportDialog } from "../components/ExcelImportDialog";
import { ProductFormDialog } from "../components/ProductFormDialog";

const PAGE_SIZE = 50;

export function ProductsPage() {
  const { can } = usePermissions();
  const canManage = can(PERMISSIONS.PRODUCTS_MANAGE);
  const canDelete = can(PERMISSIONS.PRODUCTS_DELETE);
  const canViewCosts = can(PERMISSIONS.COSTS_VIEW);

  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [category, setCategory] = useState<string | null>(null);
  const [brand, setBrand] = useState<string | null>(null);
  const [withoutPrice, setWithoutPrice] = useState(false);
  const [page, setPage] = useState(0);
  const [version, setVersion] = useState(0);

  const [products, setProducts] = useState<Product[]>([]);
  const [total, setTotal] = useState(0);
  const [filters, setFilters] = useState<{ brands: string[]; categories: string[] }>({
    brands: [],
    categories: [],
  });
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const [editing, setEditing] = useState<Product | "new" | null>(null);
  const [toDelete, setToDelete] = useState<Product | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isImporting, setIsImporting] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search.trim());
      setPage(0);
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    let isCurrent = true;
    getProducts({
      search: debouncedSearch,
      category: category ?? undefined,
      brand: brand ?? undefined,
      without_price: withoutPrice || undefined,
      offset: page * PAGE_SIZE,
      limit: PAGE_SIZE,
    })
      .then((data) => {
        if (!isCurrent) return;
        setProducts(data.items);
        setTotal(data.total);
        setError("");
      })
      .catch((failure: unknown) => {
        if (isCurrent) setError(getErrorMessage(failure, "No se pudo cargar el catálogo."));
      })
      .finally(() => {
        if (isCurrent) setIsLoading(false);
      });
    return () => {
      isCurrent = false;
    };
  }, [debouncedSearch, category, brand, withoutPrice, page, version]);

  useEffect(() => {
    getProductFilters().then(setFilters).catch(() => undefined);
  }, [version]);

  const refresh = useCallback((text: string) => {
    setMessage(text);
    setVersion((current) => current + 1);
  }, []);

  async function handleDelete() {
    if (!toDelete) return;
    setIsDeleting(true);
    try {
      await deleteProduct(toDelete.id);
      refresh("Material eliminado.");
    } catch (failure) {
      setError(getErrorMessage(failure, "No se pudo eliminar el material."));
    } finally {
      setIsDeleting(false);
      setToDelete(null);
    }
  }

  const isFiltered = Boolean(debouncedSearch || category || brand || withoutPrice);

  return (
    <DashboardLayout title="Catálogo">
      <PageHeader
        title="Catálogo"
        description="Materiales y equipos para cotizar. Los precios no incluyen IGV."
        action={
          canManage && (
            <Box sx={{ display: "flex", gap: 1, flexWrap: "wrap" }}>
              <Button variant="outlined" startIcon={<UploadFile />} onClick={() => setIsImporting(true)}>
                Importar Excel
              </Button>
              <Button variant="contained" startIcon={<Add />} onClick={() => setEditing("new")}>
                Nuevo material
              </Button>
            </Box>
          )
        }
      />

      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

      <Card>
        <CardContent>
          <Box
            sx={{
              display: "grid",
              gap: 2,
              mb: 2,
              alignItems: "center",
              gridTemplateColumns: { xs: "1fr", md: "2fr 1fr 1fr auto" },
            }}
          >
            <SearchBar value={search} onChange={setSearch} placeholder="Buscar por código o descripción" />
            <Autocomplete
              options={filters.categories}
              value={category}
              onChange={(_, value) => {
                setCategory(value);
                setPage(0);
              }}
              renderInput={(params) => <TextField {...params} label="Categoría" />}
            />
            <Autocomplete
              options={filters.brands}
              value={brand}
              onChange={(_, value) => {
                setBrand(value);
                setPage(0);
              }}
              renderInput={(params) => <TextField {...params} label="Marca" />}
            />
            <FormControlLabel
              control={
                <Switch
                  checked={withoutPrice}
                  onChange={(event) => {
                    setWithoutPrice(event.target.checked);
                    setPage(0);
                  }}
                />
              }
              label="Sin precio"
            />
          </Box>

          {isLoading ? (
            <LinearProgress />
          ) : products.length === 0 ? (
            <EmptyState
              title={isFiltered ? "Sin resultados" : "El catálogo está vacío"}
              description={
                isFiltered
                  ? "Prueba con otro código o quita los filtros."
                  : "Importa tu lista de precios en Excel o agrega el primer material."
              }
            />
          ) : (
            <>
              <ResponsiveTable>
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell>Código Odoo</TableCell>
                      <TableCell>Cód. cliente</TableCell>
                      <TableCell>Descripción</TableCell>
                      <TableCell>Categoría</TableCell>
                      <TableCell>Und.</TableCell>
                      {canViewCosts && <TableCell align="right">Costo</TableCell>}
                      <TableCell align="right">Precio</TableCell>
                      {canViewCosts && <TableCell align="right">Margen</TableCell>}
                      {canManage && <TableCell align="right">Acciones</TableCell>}
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {products.map((product) => {
                      const price = Number(product.price);
                      return (
                        <TableRow key={product.id} hover>
                          <TableCell sx={{ whiteSpace: "nowrap" }}>{product.sku ?? "—"}</TableCell>
                          <TableCell sx={{ whiteSpace: "nowrap" }}>{product.client_code ?? "—"}</TableCell>
                          <TableCell sx={{ minWidth: 220 }}>
                            {product.name}
                            {product.brand && (
                              <Typography variant="caption" color="text.secondary" sx={{ display: "block" }}>
                                {product.brand}
                              </Typography>
                            )}
                            {!product.is_active && <Chip size="small" label="No disponible" sx={{ ml: 1 }} />}
                          </TableCell>
                          <TableCell>{product.category ?? "—"}</TableCell>
                          <TableCell>{product.unit}</TableCell>
                          {canViewCosts && (
                            <TableCell align="right" sx={{ whiteSpace: "nowrap" }}>
                              {product.cost === null ? "—" : formatMoney(product.cost, product.currency, 4)}
                            </TableCell>
                          )}
                          <TableCell align="right" sx={{ whiteSpace: "nowrap", fontWeight: 600 }}>
                            {price > 0 ? (
                              formatMoney(price, product.currency, 4)
                            ) : (
                              <Chip size="small" color="warning" label="Sin precio" />
                            )}
                          </TableCell>
                          {canViewCosts && (
                            <TableCell align="right">
                              {product.cost !== null && price > 0
                                ? `${(((price - Number(product.cost)) / price) * 100).toFixed(1)} %`
                                : "—"}
                            </TableCell>
                          )}
                          {canManage && (
                            <TableCell align="right" sx={{ whiteSpace: "nowrap" }}>
                              <Tooltip title="Editar">
                                <IconButton
                                  size="small"
                                  aria-label={`Editar ${product.name}`}
                                  onClick={() => setEditing(product)}
                                >
                                  <Edit fontSize="small" />
                                </IconButton>
                              </Tooltip>
                              {canDelete && (
                                <Tooltip title="Eliminar">
                                  <IconButton
                                    size="small"
                                    color="error"
                                    aria-label={`Eliminar ${product.name}`}
                                    onClick={() => setToDelete(product)}
                                  >
                                    <Delete fontSize="small" />
                                  </IconButton>
                                </Tooltip>
                              )}
                            </TableCell>
                          )}
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </ResponsiveTable>
              <TablePagination
                component="div"
                count={total}
                page={page}
                rowsPerPage={PAGE_SIZE}
                rowsPerPageOptions={[PAGE_SIZE]}
                onPageChange={(_, value) => setPage(value)}
                labelDisplayedRows={({ from, to, count }) => `${from}–${to} de ${count}`}
              />
            </>
          )}
        </CardContent>
      </Card>

      {editing && (
        <ProductFormDialog
          product={editing === "new" ? null : editing}
          brands={filters.brands}
          categories={filters.categories}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            refresh("Material guardado.");
          }}
        />
      )}

      {isImporting && (
        <ExcelImportDialog
          mode="catalog"
          onClose={() => setIsImporting(false)}
          onImported={(result) => {
            setIsImporting(false);
            refresh(`Importación lista: ${result.created} nuevos y ${result.updated} actualizados.`);
          }}
        />
      )}

      <ConfirmDialog
        open={toDelete !== null}
        title="Eliminar material"
        description={`Se eliminará «${toDelete?.name ?? ""}» del catálogo. Las cotizaciones que ya lo usan no cambian.`}
        confirmLabel="Eliminar"
        isLoading={isDeleting}
        onClose={() => setToDelete(null)}
        onConfirm={() => void handleDelete()}
      />

      <Snackbar open={Boolean(message)} autoHideDuration={5000} onClose={() => setMessage("")} message={message} />
    </DashboardLayout>
  );
}
