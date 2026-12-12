import { useSyncExternalStore } from "react";

const key = "linklist_district";
const changed = "linklist:district";
const readDistrict = () => localStorage.getItem(key) || "";

function subscribe(listener) {
  window.addEventListener(changed, listener);
  window.addEventListener("storage", listener);
  return () => {
    window.removeEventListener(changed, listener);
    window.removeEventListener("storage", listener);
  };
}

export const useDistrict = () => useSyncExternalStore(subscribe, readDistrict);

export function setDistrict(district) {
  localStorage.setItem(key, district.trim());
  window.dispatchEvent(new Event(changed));
}
