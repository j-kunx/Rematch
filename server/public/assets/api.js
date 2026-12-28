/**
 * Calls the hub and throws an Error with a message people can act on.
 * Someone who is no longer signed in gets the sign-in page, which returns here afterwards.
 */
export async function api(path, body) {
  let res;
  try {
    res = await fetch(`/api/${path}`, {
      method: body ? "POST" : "GET",
      headers: body ? { "content-type": "application/json" } : {},
      body: body && JSON.stringify(body),
    });
  } catch {
    throw new Error("The site did not answer. Check your connection and try again.");
  }
  if (res.status === 401 && path !== "login") location.reload();
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw Object.assign(new Error(data.error ?? "The site is starting. Try again in a minute."), { status: res.status });
  }
  return data;
}
