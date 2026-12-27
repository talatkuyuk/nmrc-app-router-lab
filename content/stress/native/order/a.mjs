// Reports which React copy this module got when Node.js loaded it.
import * as React from "react";

export const whichReact = () =>
  "__SERVER_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE" in React ? "page React" : "node_modules React";
