import { FIELD_CATALOG } from "@consentchain/demo-fixtures";
export const fieldLabel = (id: string) => FIELD_CATALOG.find((f) => f.id === id)?.label ?? id;
export const fieldClass = (id: string) => FIELD_CATALOG.find((f) => f.id === id)?.sensitivity;
