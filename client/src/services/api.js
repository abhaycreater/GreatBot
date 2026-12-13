
import axios from "axios";

const API_BASE =
    import.meta.env.VITE_API_BASE_URL || "http://localhost:3000";
  
export const api = axios.create({
    baseURL: API_BASE,
    withCredentials: true,
});

api.interceptors.response.use(
    (res) => res.data,
    (error) => Promise.reject(error)
);

api.fileDownloadUrl = (fileId, inline = false) =>
    `${API_BASE}/api/files/${fileId}/download${inline ? "?inline=1" : ""}`;
