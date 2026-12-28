import { writable } from "svelte/store";

export const toast = writable("");

let timeout: ReturnType<typeof setTimeout>;

export function showToast(message: string) {
  toast.set(message);
  clearTimeout(timeout);
  timeout = setTimeout(() => toast.set(""), 4000);
}
