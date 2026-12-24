import { lazy } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { Layout } from "./components/Layout";
import { Landing } from "./pages/Landing";
const Flow = lazy(() => import("./pages/Flow").then((m) => ({ default: m.Flow })));
import { Passport } from "./pages/Passport";
const Directory = lazy(() => import("./pages/Directory").then((m) => ({ default: m.Directory })));
import { Grants } from "./pages/Grants";
import { Receipts } from "./pages/Receipts";
import { Stub } from "./pages/Stub";
const Lab = lazy(() => import("./pages/Lab").then((m) => ({ default: m.Lab })));
const Bench = lazy(() => import("./pages/Bench").then((m) => ({ default: m.Bench })));
const Developers = lazy(() => import("./pages/Developers").then((m) => ({ default: m.Developers })));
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
        <Route path="/lab" element={<Lab />} />
        <Route path="/benchmark" element={<Bench />} />
        <Route path="/developers" element={<Developers />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
