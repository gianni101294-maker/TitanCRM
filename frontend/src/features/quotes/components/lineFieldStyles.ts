/**
 * Estilos de los campos, aplicados una vez en la tabla. Se usan campos nativos porque
 * los de MUI miden su alto uno por uno y congelan la pantalla con pedidos grandes.
 */
export const lineFieldStyles = {
  "& .line-field": {
    boxSizing: "border-box",
    display: "block",
    width: "100%",
    px: 1,
    py: 0.625,
    border: 1,
    borderColor: "divider",
    borderRadius: 1,
    font: "inherit",
    color: "inherit",
    bgcolor: "background.paper",
    resize: "none",
    fieldSizing: "content",
  },
  "& input.line-field": { fieldSizing: "fixed" },
  "& .line-field:focus": {
    outline: "2px solid",
    outlineColor: "primary.main",
    outlineOffset: "-1px",
  },
  "& .line-field.missing": { borderColor: "warning.main" },
} as const;
