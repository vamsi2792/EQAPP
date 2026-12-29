const API_URL = process.env.EXPO_PUBLIC_API_URL;

/**
 * An <Image> source for a picture the server stores ("/uploads/...") or any full web address.
 * The header lets pictures load through the free ngrok tunnel without its warning page.
 */
export const imageSource = (url?: string | null) => {
  if (!url) return undefined;
  const uri = url.startsWith("/") ? `${API_URL}${url}` : url;
  return { uri, headers: { "ngrok-skip-browser-warning": "true" } };
};
