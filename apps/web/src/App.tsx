import { Navigate, Route, Routes } from "react-router-dom";
import { Layout } from "./components/Layout";
import { Landing } from "./pages/Landing";
import { Flow } from "./pages/Flow";
import { Passport } from "./pages/Passport";
import { Directory } from "./pages/Directory";
import { Grants } from "./pages/Grants";
import { Receipts } from "./pages/Receipts";
import { Stub } from "./pages/Stub";
import { ConsentHost } from "./components/ConsentSheet";

export function App() {
  return (
    <Routes>
      <Route path="/" element={<><Landing /><ConsentHost /></>} />
      <Route element={<Layout />}>
        <Route path="/flow" element={<Flow />} />
        <Route path="/passport" element={<Passport />} />
        <Route path="/directory" element={<Directory />} />
        <Route path="/grants" element={<Grants />} />
        <Route path="/receipts" element={<Receipts />} />
        <Route path="/lab" element={<Stub title="ConsentLab">ConsentLab is built in a later phase (scenario runner with scripted, deterministic and model-driven runs). The policy engine it will drive already exists and is tested in <code>packages/consentchain-sdk</code>.</Stub>} />
        <Route path="/developers" element={<Stub title="Developers">The developer playground ships in a later phase. The reusable policy package is in <code>packages/consentchain-sdk</code>; the published manifest is at <a href="/agent-manifest.json">/agent-manifest.json</a>.</Stub>} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
