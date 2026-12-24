// Apply the saved theme before first paint to avoid a flash. External file so the CSP needs no inline-script exception.
try {
  var t = localStorage.getItem("consentchain.theme");
  if (!t) t = matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  document.documentElement.setAttribute("data-theme", t);
} catch (e) {}
