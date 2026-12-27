import { createTheme } from "@mui/material";

/** Colores de jfgsac.com: negro, ámbar y gris claro. */
export const BRAND = {
  black: "#000000",
  ink: "#141414",
  amber: "#ffaa1f",
  amberDark: "#f09400",
  gray: "#e6e8ea",
} as const;

const HEADING = '"Barlow Condensed", "Arial Narrow", Arial, sans-serif';

/**
 * El color principal es negro y no ámbar porque el texto ámbar sobre blanco no se lee.
 * El ámbar se reserva para botones principales y elementos sobre negro, como en la web.
 */
export const theme = createTheme({
  palette: {
    mode: "light",
    primary: { main: BRAND.ink, contrastText: "#ffffff" },
    secondary: { main: BRAND.amber, dark: BRAND.amberDark, contrastText: BRAND.ink },
    background: { default: "#f1f2f3" },
    text: { primary: BRAND.ink, secondary: "#55595e" },
  },
  shape: { borderRadius: 2 },
  typography: {
    fontFamily: 'Barlow, "Segoe UI", Roboto, Arial, sans-serif',
    h4: { fontFamily: HEADING },
    h5: { fontFamily: HEADING },
    h6: { fontFamily: HEADING, fontWeight: 700 },
    button: { textTransform: "none", fontWeight: 600, fontSize: "0.95rem" },
  },
  components: {
    MuiButton: {
      defaultProps: { disableElevation: true },
      variants: [
        {
          props: { variant: "contained", color: "primary" },
          style: {
            "&:not(.Mui-disabled)": { backgroundColor: BRAND.amber, color: BRAND.ink },
            "&:not(.Mui-disabled):hover": { backgroundColor: BRAND.amberDark },
          },
        },
      ],
    },
    MuiLink: { styleOverrides: { root: { textDecorationColor: BRAND.amber } } },
    MuiTableCell: {
      styleOverrides: {
        head: { fontWeight: 700, backgroundColor: BRAND.gray },
        stickyHeader: { backgroundColor: BRAND.gray },
      },
    },
    MuiChip: { styleOverrides: { root: { borderRadius: 3, fontWeight: 600 } } },
  },
});
