import { Navigate, Route, Routes } from "react-router-dom";
import { Layout } from "./components/Layout";
import { Landing } from "./pages/Landing";
import { Flow } from "./pages/Flow";
import { Passport } from "./pages/Passport";
import { Directory } from "./pages/Directory";
import { Grants } from "./pages/Grants";
import { Receipts } from "./pages/Receipts";
import { Stub } from "./pages/Stub";
import { Lab } from "./pages/Lab";
import { Bench } from "./pages/Bench";
import { Developers } from "./pages/Developers";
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
