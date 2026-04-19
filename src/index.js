import * as React from "react";
import ReactDOM from "react-dom";

import { App } from "./App";
import { ErrorBoundary } from "./components/ErrorBoundary";

const gmApiKey = window.__GM_API_KEY__
const gaTag = window.__GA_TAG__

ReactDOM.hydrate(
  <ErrorBoundary>
    <App gmApiKey={gmApiKey} gaTag={gaTag} />
  </ErrorBoundary>,
  document.getElementById("root")
);
