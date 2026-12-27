export function clearSession() {
  localStorage.removeItem("titancrm_access_token");
  localStorage.removeItem("titancrm_user");
  localStorage.removeItem("titancrm_user_role");
}

export function getStoredUser(): { full_name?: string; email?: string } | null {
  try {
    return JSON.parse(localStorage.getItem("titancrm_user") ?? "null");
  } catch {
    return null;
  }
}
