export type DispatchStatus =
  | "pending_print"
  | "printed"
  | "packed"
  | "dispatched"
  | "in_transit"
  | "delivered"
  | "returned";

export type DispatchHistoryEntry = {
  status: DispatchStatus | string;
  label: string;
  note?: string | null;
  timestamp: string;
  actor?: string | null;
};

export type PostageDispatchRow = {
  id: string;
  tracking_code: string;
  claim_id: string | null;
  policy_id: string | null;
  user_id: string | null;
  registration_no: string;
  policy_number: string | null;
  insurer_name: string | null;
  vehicle_label: string | null;
  recipient_name: string;
  recipient_mobile: string | null;
  shipping_address: string | null;
  shipping_city: string | null;
  shipping_state: string | null;
  shipping_pincode: string | null;
  address_confirmed: boolean;
  service_type: string;
  consignment_no: string | null;
  dispatch_status: DispatchStatus;
  printed_at: string | null;
  dispatched_at: string | null;
  delivered_at: string | null;
  status_history: DispatchHistoryEntry[];
  remarks: string | null;
  claimed_by_name: string | null;
  created_at: string;
  updated_at: string;
};

export type PublicDispatchTracking = {
  tracking_code: string;
  registration_no: string;
  policy_number: string | null;
  insurer_name: string | null;
  vehicle_label: string | null;
  recipient_name: string;
  shipping_city: string | null;
  shipping_state: string | null;
  shipping_pincode: string | null;
  service_type: string;
  consignment_no: string | null;
  dispatch_status: DispatchStatus;
  printed_at: string | null;
  dispatched_at: string | null;
  delivered_at: string | null;
  status_history: DispatchHistoryEntry[];
  updated_at: string;
};

export const DISPATCH_STATUS_LABELS: Record<DispatchStatus, string> = {
  pending_print: "Pending Print",
  printed: "Printed",
  packed: "Packed",
  dispatched: "Dispatched",
  in_transit: "In Transit",
  delivered: "Delivered",
  returned: "Returned / RTO",
};

export const INDIA_POST_SERVICES = [
  "India Post - Speed Post",
  "India Post - Registered Post",
  "Courier",
  "Hand Delivery",
] as const;
