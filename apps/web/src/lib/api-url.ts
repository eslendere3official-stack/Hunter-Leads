// En producción la API sirve también la web, así que comparten origen.
export const API_URL: string =
  import.meta.env.VITE_API_URL ||
  (import.meta.env.PROD ? window.location.origin : 'http://localhost:4000');
