// A locally authored ES module that MDX loads through NMRC's native import
// fallback. Nothing in the application imports it, so no bundler sees it.
export function greet(name) {
  return `Hello, ${name} (local module)`;
}
