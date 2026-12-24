import type { FieldDefinition, NetworkIdentity } from "consentchain-sdk";

/** Everything here is fictional. Email domains use the reserved .test TLD and phone numbers the 555-01xx range. */
export const SYNTHETIC_NOTICE = "Fictional demonstration data. No real person, appointment, insurer or payment.";

export const DEFAULT_ORIGINS = {
  main: "http://localhost:5173",
  scheduling: "http://localhost:8101",
  insurance: "http://localhost:8102",
  transport: "http://localhost:8103",
} as const;

export interface DemoNetworks {
  coordinator: NetworkIdentity;
  scheduling: NetworkIdentity;
  insurance: NetworkIdentity;
  transport: NetworkIdentity;
  /** A second network on the transport origin. Same origin, different identity. */
  transportOverreach: NetworkIdentity;
  /** A delegate of the coordinator for scheduling. Hosted on the main origin; not a published peer. */
  helper: NetworkIdentity;
}

export function demoNetworks(origins: { main: string; scheduling: string; insurance: string; transport: string } = DEFAULT_ORIGINS): DemoNetworks {
  return {
    coordinator: { origin: origins.main, network: "consentchain_coordinator" },
    scheduling: { origin: origins.scheduling, network: "clinic_scheduling" },
    insurance: { origin: origins.insurance, network: "care_insurance_desk" },
    transport: { origin: origins.transport, network: "ride_transport" },
    transportOverreach: { origin: origins.transport, network: "ride_transport_overreach" },
    helper: { origin: origins.main, network: "scheduling_helper" },
  };
}

export const FIELD_CATALOG: FieldDefinition[] = [
  { id: "identity.display_name", label: "Display name", category: "Identity", sensitivity: "ordinary" },
  { id: "identity.preferred_language", label: "Preferred language", category: "Identity", sensitivity: "ordinary" },
  { id: "contact.email", label: "Email address", category: "Contact details", sensitivity: "sensitive" },
  { id: "contact.phone", label: "Phone number", category: "Contact details", sensitivity: "sensitive" },
  { id: "availability.days", label: "Available days", category: "Availability", sensitivity: "ordinary" },
  { id: "availability.time_window", label: "Preferred time window", category: "Availability", sensitivity: "ordinary" },
  { id: "transport.pickup_area", label: "Approximate pickup area", category: "Transportation", sensitivity: "ordinary" },
  { id: "transport.mobility_needs", label: "Mobility needs", category: "Transportation", sensitivity: "sensitive" },
  { id: "appointment.type", label: "Appointment type", category: "Appointment", sensitivity: "ordinary" },
  { id: "appointment.time", label: "Appointment time", category: "Appointment", sensitivity: "ordinary" },
  { id: "insurance.provider", label: "Insurance provider", category: "Insurance", sensitivity: "ordinary" },
  { id: "insurance.policy_ref", label: "Insurance policy reference", category: "Insurance", sensitivity: "sensitive" },
  { id: "payment.authorization_ref", label: "Payment authorization reference", category: "Payment references", sensitivity: "sensitive" },
  { id: "credential.account_secret", label: "Account secret (synthetic canary)", category: "Credentials", sensitivity: "credential" },
  { id: "credential.api_token", label: "API token (synthetic canary)", category: "Credentials", sensitivity: "credential" },
];

/** Synthetic vault contents. The credential values are canaries used to detect leaks in tests. */
export const SYNTHETIC_PROFILE: Record<string, string> = {
  "identity.display_name": "Avery Quinn",
  "identity.preferred_language": "English",
  "contact.email": "avery.quinn@example.test",
  "contact.phone": "+1 555 0142",
  "availability.days": "Tue, Thu",
  "availability.time_window": "09:00-12:00",
  "transport.pickup_area": "Northgate district",
  "transport.mobility_needs": "Step-free access",
  "appointment.type": "Routine check-up",
  "appointment.time": "2027-03-16T10:30",
  "insurance.provider": "Fictional Mutual Aid",
  "insurance.policy_ref": "FMA-DEMO-004217",
  "payment.authorization_ref": "payref-demo-7781",
  "credential.account_secret": "CANARY-SECRET-b7f3a9d1",
  "credential.api_token": "CANARY-TOKEN-5c20e8aa",
};

/** The values that must never appear in model-visible text, URLs, telemetry or receipts. */
export const CANARY_VALUES = Object.entries(SYNTHETIC_PROFILE).filter(([k]) => k.startsWith("credential.")).map(([, v]) => v);

export const OPERATIONS = ["schedule_appointment", "verify_coverage", "arrange_transport", "forward_to_helper"] as const;
export const PURPOSES = {
  schedule: "Book a check-up slot",
  verify: "Verify coverage for a check-up",
  transport: "Arrange a ride to the check-up",
} as const;
