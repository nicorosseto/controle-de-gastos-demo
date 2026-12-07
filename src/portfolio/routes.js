export const defaultMonth = "2026-12";
export const path = () => location.hash.startsWith("#/") ? location.hash.slice(1).split("?")[0] : "/";
export const route = (value) => "#" + value;
export const replace = (value) => history.replaceState(null, "", route(value));
export const push = (value) => history.pushState(null, "", route(value));
