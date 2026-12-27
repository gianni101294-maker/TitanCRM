import { useEffect, useState, type ChangeEvent } from "react";
import { UploadFile } from "@mui/icons-material";
import { Alert, Box, Button, Card, CardContent, Typography } from "@mui/material";

import defaultLogo from "@/assets/logo-jfg.jpg";
import { getErrorMessage } from "@/utils/format";
import { deleteLogo, getLogo, uploadLogo } from "../api/settings";

export function LogoCard({ onMessage }: { onMessage: (message: string) => void }) {
  const [customUrl, setCustomUrl] = useState<string | null>(null);
  const [version, setVersion] = useState(0);
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let isCurrent = true;
    let url: string | null = null;
    getLogo()
      .then((logo) => {
        if (!isCurrent) return;
        url = logo && URL.createObjectURL(logo);
        setCustomUrl(url);
      })
      .catch(() => {
        if (isCurrent) setError("No se pudo cargar el logo.");
      });
    return () => {
      isCurrent = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [version]);

  async function run(task: () => Promise<void>, message: string) {
    setIsBusy(true);
    setError("");
    try {
      await task();
      setVersion((current) => current + 1);
      onMessage(message);
    } catch (failure) {
      setError(getErrorMessage(failure, "No se pudo guardar el logo."));
    } finally {
      setIsBusy(false);
    }
  }

  function handleFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (file) void run(() => uploadLogo(file), "Logo actualizado.");
  }

  return (
    <Card sx={{ maxWidth: 860, mt: 3 }}>
      <CardContent>
        <Typography variant="h6">Logo de las cotizaciones</Typography>
        <Typography color="text.secondary" sx={{ mb: 2 }}>
          Sale en la cabecera del PDF. PNG o JPG, máximo 2 MB.
        </Typography>
        {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
        <Box
          component="img"
          src={customUrl ?? defaultLogo}
          alt="Logo actual"
          sx={{ display: "block", maxWidth: 260, maxHeight: 120, mb: 2, bgcolor: "#9a9da1" }}
        />
        <Box sx={{ display: "flex", gap: 1, flexWrap: "wrap" }}>
          <Button component="label" variant="outlined" startIcon={<UploadFile />} disabled={isBusy}>
            Cambiar logo
            <input type="file" hidden accept="image/png,image/jpeg" onChange={handleFile} />
          </Button>
          {customUrl && (
            <Button disabled={isBusy} onClick={() => void run(deleteLogo, "Logo original restaurado.")}>
              Volver al original
            </Button>
          )}
        </Box>
      </CardContent>
    </Card>
  );
}
