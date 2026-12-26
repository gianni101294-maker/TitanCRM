import { useEffect, useState } from "react";
import { Autocomplete, Box, TextField, Typography } from "@mui/material";

import { getProducts, type Product } from "@/features/products/api/products";
import { formatMoney } from "@/utils/format";

export function ProductPicker({ onSelect }: { onSelect: (product: Product) => void }) {
  const [text, setText] = useState("");
  const [options, setOptions] = useState<Product[]>([]);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let isCurrent = true;
    const timer = setTimeout(() => {
      getProducts({ search: text.trim(), active: true, limit: 30 })
        .then((data) => {
          if (!isCurrent) return;
          setOptions(data.items);
          setFailed(false);
        })
        .catch(() => {
          if (isCurrent) setFailed(true);
        });
    }, 250);
    return () => {
      isCurrent = false;
      clearTimeout(timer);
    };
  }, [text]);

  return (
    <Autocomplete
      sx={{ flexGrow: 1, minWidth: 240 }}
      options={options}
      value={null}
      inputValue={text}
      onInputChange={(_, value, reason) => {
        if (reason === "input" || reason === "clear") setText(value);
      }}
      onChange={(_, product) => {
        if (product) onSelect(product);
      }}
      disableCloseOnSelect
      blurOnSelect={false}
      filterOptions={(items) => items}
      getOptionLabel={(product) => product.name}
      getOptionKey={(product) => product.id}
      noOptionsText={failed ? "No se pudo buscar" : "Ningún material coincide"}
      renderOption={({ key, ...props }, product) => (
        <Box component="li" key={key} {...props} sx={{ display: "flex", gap: 2 }}>
          <Box sx={{ flexGrow: 1, minWidth: 0 }}>
            {product.name}
            <Typography variant="caption" color="text.secondary" sx={{ display: "block" }}>
              {[product.sku, product.client_code, product.brand].filter(Boolean).join(" · ")}
            </Typography>
          </Box>
          <Typography variant="body2" sx={{ whiteSpace: "nowrap", fontWeight: 600 }}>
            {Number(product.price) > 0 ? formatMoney(product.price, product.currency, 4) : "Sin precio"}
          </Typography>
        </Box>
      )}
      renderInput={(params) => (
        <TextField {...params} size="small" label="Agregar del catálogo" placeholder="Código o descripción" />
      )}
    />
  );
}
