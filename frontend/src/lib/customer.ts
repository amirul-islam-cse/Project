export type VerificationStatus = 'pending' | 'verified' | 'rejected';

export interface TechnicianProfile {
  technician_id: string;
  full_name: string;
  phone: string;
  email?: string;
  verification_status: VerificationStatus;
  is_online: boolean;
  current_lat: number | string | null;
  current_lng: number | string | null;
  location_updated_at?: string | null;
  rating_avg: number | string;
  rating_count: number;
  created_at?: string;
}

export interface ServiceCategory {
  id: string;
  name: string;
  description: string | null;
  base_price: number | string;
  estimated_duration_mins: number;
}

export interface PartItem {
  id: string;
  sku: string;
  name: string;
  unit_price: number | string;
  warehouse_stock_qty: number;
  reorder_threshold: number;
  updated_by?: string | null;
  updated_at?: string;
}

export type RequisitionStatus = 'pending' | 'approved' | 'rejected' | 'consumed';

export interface PartRequisition {
  id: string;
  booking_id: string;
  technician_id: string;
  part_id: string;
  part_name: string;
  sku: string;
  unit_price: number | string;
  quantity: number;
  status: RequisitionStatus;
  approved_by?: string | null;
  requested_at: string;
  resolved_at: string | null;
  consumed_at: string | null;
  booking_code?: string;
  booking_status?: string;
}

export interface FieldStockItem {
  technician_id: string;
  part_id: string;
  sku: string;
  part_name: string;
  unit_price: number | string;
  assigned_qty: number;
  consumed_qty: number;
  available_qty: number;
  updated_at: string;
}

export type BookingStatus =
  | 'pending_dispatch'
  | 'assigned'
  | 'en_route'
  | 'in_progress'
  | 'completed'
  | 'paid'
  | 'disputed'
  | 'cancelled';

export interface BookingStatusHistory {
  id: string;
  booking_id: string;
  from_status: string | null;
  to_status: string;
  changed_by: string | null;
  notes: string | null;
  changed_at: string;
}

export interface Invoice {
  id: string;
  booking_id: string;
  labor_fee: number | string;
  parts_total: number | string;
  tax_amount: number | string;
  total_amount: number | string;
  payment_method: string;
  payment_status: 'unpaid' | 'paid' | 'refunded';
  payment_reference: string | null;
  paid_at: string | null;
  created_at: string;
}

export interface Review {
  id: string;
  booking_id: string;
  customer_id: string;
  technician_id: string;
  rating: number;
  comment: string | null;
  created_at: string;
}

export type DisputeStatus = 'open' | 'under_review' | 'resolved' | 'rejected';

export interface Dispute {
  id: string;
  booking_id: string;
  raised_by: string;
  resolved_by: string | null;
  reason: string;
  status: DisputeStatus;
  resolution_notes: string | null;
  created_at: string;
  resolved_at: string | null;
  booking_code?: string;
  booking_status?: string;
  raised_by_name?: string;
  raised_by_email?: string;
}

export interface Booking {
  id: string;
  booking_code: string;
  customer_id: string;
  technician_id: string | null;
  category_id: string;
  status: BookingStatus;
  issue_description: string;
  service_address: string;
  latitude: number | string | null;
  longitude: number | string | null;
  eta_minutes: number | null;
  assigned_at: string | null;
  started_at: string | null;
  completed_at: string | null;
  created_at: string;
  category_name?: string;
  base_price?: number | string;
  customer_name?: string;
  technician_name?: string | null;
}

export interface BookingDetail extends Booking {
  status_history: BookingStatusHistory[];
  requisitions: PartRequisition[];
  invoice: Invoice | null;
  review: Review | null;
  disputes: Dispute[];
}

export function formatBDT(amount: number | string | null | undefined): string {
  const num = Number(amount ?? 0);
  if (!Number.isFinite(num)) return '৳0';
  return `৳${num.toLocaleString('en-BD', {
    minimumFractionDigits: num % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatDateTime(isoString: string | null | undefined): string {
  if (!isoString) return '—';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;
  return date.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function getStatusBadgeMeta(status: string): {
  label: string;
  className: string;
} {
  switch (status) {
    case 'pending_dispatch':
      return { label: 'Pending Dispatch', className: 'border-amber-300 bg-amber-50 text-[#D97706]' };
    case 'assigned':
      return { label: 'Assigned', className: 'border-[#BFDBFE] bg-[#EFF6FF] text-[#1E40AF]' };
    case 'en_route':
      return { label: 'En Route', className: 'border-[#BFDBFE] bg-[#EFF6FF] text-[#1E40AF]' };
    case 'in_progress':
      return { label: 'In Progress', className: 'border-amber-300 bg-amber-50 text-[#D97706]' };
    case 'completed':
      return { label: 'Completed', className: 'border-green-200 bg-green-50 text-[#16A34A]' };
    case 'paid':
      return { label: 'Paid', className: 'border-green-200 bg-green-50 text-[#16A34A]' };
    case 'disputed':
      return { label: 'Disputed', className: 'border-red-200 bg-red-50 text-[#DC2626]' };
    case 'cancelled':
      return { label: 'Cancelled', className: 'border-red-200 bg-red-50 text-[#DC2626]' };
    default:
      return { label: status, className: 'border-[#BFDBFE] bg-[#EFF6FF] text-[#1E3A8A]' };
  }
}

export function getRequisitionBadgeMeta(status: RequisitionStatus | string): {
  label: string;
  className: string;
} {
  switch (status) {
    case 'pending':
      return { label: 'Pending', className: 'border-amber-300 bg-amber-50 text-[#D97706]' };
    case 'approved':
      return { label: 'Approved', className: 'border-[#BFDBFE] bg-[#EFF6FF] text-[#1E40AF]' };
    case 'consumed':
      return { label: 'Consumed', className: 'border-green-200 bg-green-50 text-[#16A34A]' };
    case 'rejected':
      return { label: 'Rejected', className: 'border-red-200 bg-red-50 text-[#DC2626]' };
    default:
      return { label: status, className: 'border-[#BFDBFE] bg-[#EFF6FF] text-[#1E3A8A]' };
  }
}

export function getDisputeBadgeMeta(status: DisputeStatus | string): {
  label: string;
  className: string;
} {
  switch (status) {
    case 'open':
      return { label: 'Open', className: 'border-red-200 bg-red-50 text-[#DC2626]' };
    case 'under_review':
      return { label: 'Under Review', className: 'border-amber-300 bg-amber-50 text-[#D97706]' };
    case 'resolved':
      return { label: 'Resolved', className: 'border-green-200 bg-green-50 text-[#16A34A]' };
    case 'rejected':
      return { label: 'Rejected', className: 'border-[#BFDBFE] bg-[#EFF6FF] text-[#475569]' };
    default:
      return { label: status, className: 'border-[#BFDBFE] bg-[#EFF6FF] text-[#1E3A8A]' };
  }
}
