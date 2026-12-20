// The Monaco editor component, using the monaco-editor package bundled with the app. @monaco-editor/react would
// otherwise fetch a second, older Monaco from a public CDN, while y-monaco already brings this one in.
import * as monaco from "monaco-editor";
import { Editor, loader } from "@monaco-editor/react";

// Language services run in workers from our own build; new URL(..., import.meta.url) lets webpack bundle each one.
self.MonacoEnvironment = {
  getWorker(_id, label) {
    switch (label) {
      case "typescript": case "javascript":
        return new Worker(new URL("monaco-editor/language/typescript/ts.worker.js", import.meta.url));
      case "css": case "scss": case "less":
        return new Worker(new URL("monaco-editor/language/css/css.worker.js", import.meta.url));
      case "html": case "handlebars": case "razor":
        return new Worker(new URL("monaco-editor/language/html/html.worker.js", import.meta.url));
      case "json":
        return new Worker(new URL("monaco-editor/language/json/json.worker.js", import.meta.url));
      default:
        return new Worker(new URL("monaco-editor/editor/editor.worker.js", import.meta.url));
    }
  },
};
loader.config({ monaco });

export default Editor;
