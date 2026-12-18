// A locally authored ES module with its own npm dependency. It is loaded only
// through NMRC's native import fallback, so its `date-fns` import is resolved
// by Node.js from this file's location at request time.
import { format } from "date-fns";

export function published(year, monthIndex, day) {
  return `Published ${format(new Date(year, monthIndex, day), "yyyy-MM-dd")} (local module + date-fns)`;
}
