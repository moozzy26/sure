export function sureMiloUrl(value: string): string {
  let url: URL;
  try { url = new URL(value.trim()); }
  catch { throw new Error("Enter your Milo server address, starting with https://."); }
  if (url.protocol !== "https:" || url.username || url.password || url.search || url.hash ||
      !["/", "/milo", "/milo/"].includes(url.pathname)) {
    throw new Error("Use your Milo server's HTTPS address without passwords, query parameters or other paths.");
  }
  return `${url.origin}/milo`;
}
