const API = import.meta.env.VITE_API_BASE || "";

export async function request(path, options = {}) {
  const token = localStorage.getItem("deblue_admin_token");

  const headers = {
    "Content-Type": "application/json",
    ...(options.headers || {}),
  };

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(`${API}${path}`, {
    ...options,
    headers,
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    const error = new Error(
      data.error || "Something went wrong."
    );

    error.status = response.status;
    throw error;
  }

  return data;
}

export const imageUrl = (url, width = 1000) => {
  if (!url || !url.includes("res.cloudinary.com")) {
    return url;
  }

  return url.replace(
    "/upload/",
    `/upload/f_auto,q_auto,w_${width},c_limit/`
  );
};
