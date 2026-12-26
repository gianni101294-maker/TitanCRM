import { memo } from "react";
import { DeleteOutlined } from "@mui/icons-material";
import { IconButton, TableCell, TableRow, Typography } from "@mui/material";

import type { Currency } from "@/features/products/api/products";
import { formatMoney } from "@/utils/format";
import { lineTotal, type Line } from "../lines";

interface QuoteLineRowProps {
  line: Line;
  index: number;
  currency: Currency;
  readOnly: boolean;
  showCosts: boolean;
  onChange: (key: string, field: "name" | "unit" | "quantity" | "unit_price", value: string) => void;
  onRemove: (key: string) => void;
}

/** Memorizada: un pedido puede tener cientos de filas y solo se repinta la editada. */
export const QuoteLineRow = memo(function QuoteLineRow({
  line,
  index,
  currency,
  readOnly,
  showCosts,
  onChange,
  onRemove,
}: QuoteLineRowProps) {
  const price = Number(line.unit_price);
  const cost = line.unit_cost === null ? null : Number(line.unit_cost);
  const missingPrice = !(price > 0);
  const label = line.name || `partida ${index + 1}`;

  return (
    <TableRow sx={{ bgcolor: missingPrice ? "rgba(237, 108, 2, 0.08)" : undefined }}>
      <TableCell>{index + 1}</TableCell>
      <TableCell sx={{ whiteSpace: "nowrap" }}>
        {line.sku ?? "—"}
        {line.below_minimum && (
          <Typography variant="caption" color="error" sx={{ display: "block" }}>
            Bajo el mínimo
          </Typography>
        )}
        {!line.product_id && (
          <Typography variant="caption" color="text.secondary" sx={{ display: "block" }}>
            Fuera del catálogo
          </Typography>
        )}
      </TableCell>
      <TableCell sx={{ minWidth: 280 }}>
        <textarea
          className="line-field"
          rows={1}
          readOnly={readOnly}
          value={line.name}
          onChange={(event) => onChange(line.key, "name", event.target.value)}
          aria-label={`Descripción de ${label}`}
          maxLength={255}
        />
      </TableCell>
      <TableCell sx={{ minWidth: 76 }}>
        <input
          className="line-field"
          readOnly={readOnly}
          value={line.unit}
          onChange={(event) => onChange(line.key, "unit", event.target.value)}
          aria-label={`Unidad de ${label}`}
          maxLength={20}
        />
      </TableCell>
      <TableCell sx={{ minWidth: 100 }}>
        <input
          className="line-field"
          type="number"
          readOnly={readOnly}
          value={line.quantity}
          onChange={(event) => onChange(line.key, "quantity", event.target.value)}
          aria-label={`Cantidad de ${label}`}
          min={0}
          step="any"
        />
      </TableCell>
      <TableCell sx={{ minWidth: 120 }}>
        <input
          className={missingPrice ? "line-field missing" : "line-field"}
          type="number"
          readOnly={readOnly}
          value={line.unit_price}
          placeholder="Sin precio"
          onChange={(event) => onChange(line.key, "unit_price", event.target.value)}
          aria-label={`Precio unitario de ${label}`}
          min={0}
          step="any"
        />
      </TableCell>
      <TableCell align="right" sx={{ whiteSpace: "nowrap" }}>
        {formatMoney(lineTotal(line), currency)}
      </TableCell>
      {showCosts && (
        <TableCell
          align="right"
          sx={{ whiteSpace: "nowrap", color: cost !== null && price < cost ? "error.main" : undefined }}
        >
          {cost === null ? "—" : formatMoney(cost, currency, 4)}
          {cost !== null && price > 0 && (
            <Typography variant="caption" sx={{ display: "block" }}>
              {(((price - cost) / price) * 100).toFixed(1)} %
            </Typography>
          )}
        </TableCell>
      )}
      {!readOnly && (
        <TableCell>
          <IconButton size="small" aria-label={`Quitar ${label}`} onClick={() => onRemove(line.key)}>
            <DeleteOutlined fontSize="small" />
          </IconButton>
        </TableCell>
      )}
    </TableRow>
  );
});
