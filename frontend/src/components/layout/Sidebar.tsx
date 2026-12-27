import type { ReactNode } from "react";

import {
  Assessment,
  AutoAwesome,
  CalendarMonth,
  Dashboard,
  Groups,
  Inventory2,
  Logout,
  ManageAccounts,
  RequestQuote,
  Settings,
  TrendingUp,
  Work,
} from "@mui/icons-material";
import {
  Box,
  Divider,
  Drawer,
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Toolbar,
  Typography,
} from "@mui/material";
import {
  useLocation,
  useNavigate,
} from "react-router-dom";

import logo from "@/assets/logo-jfg.jpg";
import { clearSession, getStoredUser } from "@/features/auth/session";
import { BRAND } from "@/theme";
import {
  PERMISSIONS,
  type Permission,
} from "@/features/auth/permissions";
import {
  usePermissions,
} from "@/features/auth/hooks/usePermissions";

const SIDEBAR_WIDTH = 250;

interface MenuItem {
  label: string;
  path: string;
  icon: ReactNode;
  permission: Permission;
}

const menuItems: MenuItem[] = [
  {
    label: "Dashboard",
    path: "/dashboard",
    icon: <Dashboard />,
    permission:
      PERMISSIONS.DASHBOARD_VIEW,
  },
  {
    label: "Clientes",
    path: "/customers",
    icon: <Groups />,
    permission:
      PERMISSIONS.CUSTOMERS_VIEW,
  },
  {
    label: "Oportunidades",
    path: "/opportunities",
    icon: <Work />,
    permission:
      PERMISSIONS.OPPORTUNITIES_VIEW,
  },
  {
    label: "Pipeline",
    path: "/pipeline",
    icon: <TrendingUp />,
    permission:
      PERMISSIONS.PIPELINE_VIEW,
  },
  {
    label: "Cotizaciones",
    path: "/quotes",
    icon: <RequestQuote />,
    permission: PERMISSIONS.QUOTES_VIEW,
  },
  {
    label: "Catálogo",
    path: "/products",
    icon: <Inventory2 />,
    permission: PERMISSIONS.PRODUCTS_VIEW,
  },
  {
    label: "Actividades",
    path: "/activities",
    icon: <CalendarMonth />,
    permission:
      PERMISSIONS.ACTIVITIES_VIEW,
  },
  {
    label: "Reportes",
    path: "/reports",
    icon: <Assessment />,
    permission:
      PERMISSIONS.REPORTS_VIEW,
  },
  {
    label: "Automatizaciones",
    path: "/automations",
    icon: <AutoAwesome />,
    permission:
      PERMISSIONS.AUTOMATIONS_VIEW,
  },
  {
    label: "Usuarios",
    path: "/users",
    icon: <ManageAccounts />,
    permission:
      PERMISSIONS.USERS_VIEW,
  },
  {
    label: "Configuración",
    path: "/settings",
    icon: <Settings />,
    permission: PERMISSIONS.SETTINGS_VIEW,
  },
];

interface SidebarProps {
  mobileOpen: boolean;
  onMobileClose: () => void;
}

export function Sidebar({
  mobileOpen,
  onMobileClose,
}: SidebarProps) {
  const navigate = useNavigate();
  const location = useLocation();

  const {
    can,
    role,
  } = usePermissions();

  const user = getStoredUser();

  const visibleMenuItems =
    menuItems.filter((item) =>
      can(item.permission),
    );

  function handleNavigate(
    path: string,
  ) {
    navigate(path);
    onMobileClose();
  }

  function handleLogout() {
    clearSession();

    onMobileClose();

    navigate(
      "/login",
      {
        replace: true,
      },
    );
  }

  const sidebarContent = (
    <Box
      sx={{
        width: "100%",
        minHeight: "100%",
        bgcolor: BRAND.black,
        color: "white",
        display: "flex",
        flexDirection: "column",
      }}
    >
      <Toolbar
        sx={{
          minHeight: 72,
          // Sin esto, en pantallas bajas se encoge y corta el logo.
          flexShrink: 0,
          px: 2.5,
          pb: 1.5,
        }}
      >
        <Box
          sx={{
            minWidth: 0,
          }}
        >
          <Box
            component="img"
            src={logo}
            alt="JFG SAC"
            sx={{ display: "block", width: 190, height: "auto", my: 1.5 }}
          />

          {user?.full_name && (
            <Typography
              variant="caption"
              sx={{
                display: "block",
                mt: 0.25,
                color:
                  "rgba(255, 255, 255, 0.85)",
                overflow: "hidden",
                textOverflow:
                  "ellipsis",
                whiteSpace: "nowrap",
              }}
            >
              {user.full_name}
            </Typography>
          )}

          <Typography
            variant="caption"
            sx={{
              display: "block",
              color:
                "rgba(255, 255, 255, 0.6)",
              textTransform:
                "capitalize",
            }}
          >
            Rol: {role ?? "Sin sesión"}
          </Typography>
        </Box>
      </Toolbar>

      <Divider
        sx={{
          borderColor:
            "rgba(255, 255, 255, 0.12)",
        }}
      />

      <List
        sx={{
          flexGrow: 1,
          px: 1.25,
          py: 1.5,
        }}
      >
        {visibleMenuItems.map(
          (item) => {
            const isSelected =
              location.pathname ===
                item.path ||
              location.pathname.startsWith(
                `${item.path}/`,
              );

            return (
              <ListItemButton
                key={item.path}
                selected={
                  isSelected
                }
                onClick={() =>
                  handleNavigate(
                    item.path,
                  )
                }
                sx={{
                  mb: 0.5,
                  borderLeft: "4px solid transparent",
                  borderRadius: 2,
                  minHeight: 48,
                  color:
                    "rgba(255, 255, 255, 0.82)",

                  "& .MuiListItemIcon-root":
                    {
                      color:
                        "inherit",
                    },

                  "&.Mui-selected": {
                    bgcolor:
                      "rgba(255, 170, 31, 0.18)",
                    borderLeftColor: BRAND.amber,
                    color: BRAND.amber,
                  },

                  "&.Mui-selected:hover":
                    {
                      bgcolor:
                        "rgba(255, 170, 31, 0.26)",
                    },

                  "&:hover": {
                    bgcolor:
                      "rgba(255, 255, 255, 0.08)",
                    color:
                      "white",
                  },
                }}
              >
                <ListItemIcon
                  sx={{
                    minWidth: 42,
                  }}
                >
                  {item.icon}
                </ListItemIcon>

                <ListItemText
                  primary={
                    item.label
                  }
                  slotProps={{
                    primary: {
                      sx: {
                        fontWeight:
                          isSelected
                            ? 700
                            : 500,
                      },
                    },
                  }}
                />
              </ListItemButton>
            );
          },
        )}
      </List>

      <Divider
        sx={{
          borderColor:
            "rgba(255, 255, 255, 0.12)",
        }}
      />

      <List
        sx={{
          px: 1.25,
          py: 1.5,
        }}
      >
        <ListItemButton
          onClick={handleLogout}
          sx={{
            borderRadius: 2,
            minHeight: 48,
            color:
              "rgba(255, 255, 255, 0.82)",

            "& .MuiListItemIcon-root":
              {
                color:
                  "inherit",
              },

            "&:hover": {
              bgcolor:
                "rgba(239, 68, 68, 0.18)",
              color:
                "white",
            },
          }}
        >
          <ListItemIcon
            sx={{
              minWidth: 42,
            }}
          >
            <Logout />
          </ListItemIcon>

          <ListItemText
            primary="Cerrar sesión"
            slotProps={{
              primary: {
                sx: {
                  fontWeight: 500,
                },
              },
            }}
          />
        </ListItemButton>
      </List>
    </Box>
  );

  return (
    <Box
      component="nav"
      aria-label="Navegación principal"
      sx={{
        width: {
          md: SIDEBAR_WIDTH,
        },
        flexShrink: {
          md: 0,
        },
      }}
    >
      <Drawer
        variant="temporary"
        open={mobileOpen}
        onClose={onMobileClose}
        ModalProps={{
          keepMounted: true,
        }}
        sx={{
          display: {
            xs: "block",
            md: "none",
          },

          "& .MuiDrawer-paper": {
            width:
              SIDEBAR_WIDTH,
            boxSizing:
              "border-box",
            border: 0,
            bgcolor: BRAND.black,
            overflowX: "hidden",
            scrollbarWidth: "thin",
            scrollbarColor: "#4a4a4a #000000",
          },
        }}
      >
        {sidebarContent}
      </Drawer>

      <Drawer
        variant="permanent"
        open
        sx={{
          display: {
            xs: "none",
            md: "block",
          },

          "& .MuiDrawer-paper": {
            width:
              SIDEBAR_WIDTH,
            boxSizing:
              "border-box",
            border: 0,
            bgcolor: BRAND.black,
            overflowX: "hidden",
            scrollbarWidth: "thin",
            scrollbarColor: "#4a4a4a #000000",
          },
        }}
      >
        {sidebarContent}
      </Drawer>
    </Box>
  );
}