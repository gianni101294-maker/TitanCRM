import { useEffect, useRef } from "react";
import { TableContainer, type TableContainerProps } from "@mui/material";

const mobileCards = {
  "& table, & tbody, & tr, & td": { display: "block", minWidth: "0 !important" },
  "& thead": { display: "none" },
  "& tr": {
    border: 1,
    borderColor: "divider",
    borderLeft: "4px solid",
    borderLeftColor: "secondary.main",
    mb: 1.5,
    py: 0.5,
  },
  "& td": {
    border: 0,
    display: "flex",
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "flex-end",
    alignItems: "center",
    columnGap: 1.5,
    px: "12px !important",
    py: "5px !important",
    textAlign: "right",
    whiteSpace: "normal !important",
    overflowWrap: "anywhere",
  },
  "& td[data-label]::before": {
    content: "attr(data-label)",
    flexShrink: 0,
    mr: "auto",
    color: "text.secondary",
    fontSize: "0.8rem",
    fontWeight: 600,
  },
  // Los mensajes de tabla vacía ocupan todo el ancho.
  "& td[colspan]": { display: "block", textAlign: "center" },
  "& td .line-field": { maxWidth: 210, textAlign: "right", fontSize: "16px" },
};

/**
 * Tabla en pantallas anchas y tarjetas en el celular. Los títulos de cada dato se
 * toman del encabezado de la propia tabla.
 */
export function ResponsiveTable({ sx, ...props }: TableContainerProps) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = ref.current;
    if (!root) return;
    const labels = [...root.querySelectorAll("thead th")].map((cell) => cell.textContent ?? "");
    for (const row of root.querySelectorAll("tbody tr")) {
      [...row.children].forEach((cell, index) => {
        if (labels[index] && !cell.hasAttribute("colspan") && cell.getAttribute("data-label") !== labels[index]) {
          cell.setAttribute("data-label", labels[index]);
        }
      });
    }
  });

  return (
    <TableContainer
      ref={ref}
      sx={[
        ...(Array.isArray(sx) ? sx : [sx]),
        (theme) => ({ [theme.breakpoints.down("sm")]: { overflow: "visible", maxHeight: "none", ...theme.unstable_sx(mobileCards) } }),
      ]}
      {...props}
    />
  );
}
