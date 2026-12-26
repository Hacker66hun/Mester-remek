const API_URL = "http://localhost:3000/api";

// egy helyen az összes kérést a szerver felé
// ha van mentett token, automatikusan elküldi
export async function api(path, method = "GET", body) {
  const headers = { "Content-Type": "application/json" };
  const token = localStorage.getItem("token");
  if (token) {
    headers.Authorization = "Bearer " + token;
  }

  const res = await fetch(API_URL + path, {
    method: method,
    headers: headers,
    body: body ? JSON.stringify(body) : undefined,
  });

  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || "Hiba történt");
  }
  return data;
}