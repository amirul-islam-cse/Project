export interface WorkingHours {
  days: string[];
  start: string;
  end: string;
}

export interface EmergencyLeave {
  active: boolean;
  start: string | null;
  end: string | null;
  reason: string | null;
}

export interface Technician {
  tech_id: string;
  full_name: string;
  operating_area: string;
  skills: string[];
  is_verified: boolean;
  rating_avg: number | string;
  working_hours: WorkingHours | null;
  emergency_leave: EmergencyLeave | null;
}

export interface QuotationPart {
  part_id: string;
  part_name: string;
  brand: string;
  unit_price_standard: number;
  pickup_status?: string;
}

export interface Quotation {
  service_fee: number;
  procurement_fee: number;
  parts_total: number;
  total_amount: number;
  approved: boolean;
  parts: QuotationPart[];
}

export type BookingStatus =
  | 'assigned'
  | 'en_route'
  | 'diagnosing'
  | 'quote_sent'
  | 'quote_approved'
  | 'parts_pickup'
  | 'repair_completed'
  | 'paid'
  | 'emergency_reschedule'
  | 'admin_queue'
  | 'disputed'
  | 'cancelled';

export interface Booking {
  booking_id: string;
  customer_id: string;
  tech_id: string | null;
  service_type: string;
  issue_description: string;
  area: string;
  street_address: string;
  landmark: string;
  scheduled_slot: string;
  status: BookingStatus;
  quotation: Quotation | null;
  quote_expires_at: string | null;
  completion_otp?: string;
  otp_attempts?: number;
  created_at: string;
}

export interface InventoryPart {
  part_id: string;
  part_name: string;
  sku_code: string;
  category: string;
  brand: string;
  stock_quantity: number;
  unit_price_standard: number | string;
  reorder_threshold: number;
  is_active: boolean;
}

export const SERVICE_AREAS = ['Dhanmondi', 'Mirpur', 'Uttara', 'Banani'] as const;

export const SERVICE_TYPES = [
  'Laptop Repair',
  'Desktop Assembly',
  'Router/Network',
  'OS/Software',
] as const;

export const PART_CATEGORIES = [
  'SSD',
  'RAM',
  'Battery',
  'Screen',
  'Keyboard',
  'Charger',
  'Fan',
  'Network',
  'Cooling',
  'Display',
] as const;

const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

export function formatBDT(amount: number | string | null | undefined): string {
  const num = Number(amount ?? 0);
  if (!Number.isFinite(num)) return '৳0';
  return `৳${num.toLocaleString('en-BD', {
    minimumFractionDigits: num % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatSlotDateTime(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;
  return date.toLocaleString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    timeZone: 'UTC',
  }) + ' UTC';
}

function parseMinutes(hhmm: string): number | null {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec((hhmm || '').trim());
  if (!match) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}

function formatHourRange(startMinutes: number): string {
  const formatOne = (mins: number) => {
    const h24 = Math.floor(mins / 60) % 24;
    const m = mins % 60;
    const period = h24 >= 12 ? 'PM' : 'AM';
    const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
    return `${h12}:${String(m).padStart(2, '0')} ${period}`;
  };
  return `${formatOne(startMinutes)} – ${formatOne(startMinutes + 120)}`;
}

export interface GeneratedSlot {
  iso: string;
  label: string;
  disabled: boolean;
  reason?: string;
}

export function generateSlotsForDayOffset(
  tech: Technician,
  dayOffset: number,
  nowMs: number = Date.now()
): GeneratedSlot[] {
  const hours = tech.working_hours;
  if (!hours || !Array.isArray(hours.days) || hours.days.length === 0) {
    return [];
  }

  const startMin = parseMinutes(hours.start);
  const endMin = parseMinutes(hours.end);
  if (startMin === null || endMin === null || startMin >= endMin) {
    return [];
  }

  const now = new Date(nowMs);
  const baseUtc = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate() + dayOffset,
    0,
    0,
    0,
    0
  );
  const dayDate = new Date(baseUtc);
  const dayName = DAY_NAMES[dayDate.getUTCDay()];
  const worksOnDay = hours.days.includes(dayName);

  const leave = tech.emergency_leave;
  const leaveActive = Boolean(leave?.active && leave.start && leave.end);
  const leaveStartMs = leaveActive && leave?.start ? new Date(leave.start).getTime() : NaN;
  const leaveEndMs = leaveActive && leave?.end ? new Date(leave.end).getTime() : NaN;

  const slots: GeneratedSlot[] = [];
  for (let mins = startMin; mins + 120 <= endMin; mins += 120) {
    const slotMs = baseUtc + mins * 60 * 1000;
    const slotIso = new Date(slotMs).toISOString();
    let disabled = false;
    let reason: string | undefined;

    if (!worksOnDay) {
      disabled = true;
      reason = 'Off day';
    } else if (slotMs <= nowMs) {
      disabled = true;
      reason = 'Past';
    } else if (
      leaveActive &&
      !Number.isNaN(leaveStartMs) &&
      !Number.isNaN(leaveEndMs) &&
      slotMs >= leaveStartMs &&
      slotMs <= leaveEndMs
    ) {
      disabled = true;
      reason = 'Emergency Leave';
    }

    slots.push({
      iso: slotIso,
      label: formatHourRange(mins),
      disabled,
      reason,
    });
  }

  return slots;
}

export function getNextAvailableSlotLabel(tech: Technician): string | null {
  const nowMs = Date.now();
  for (let offset = 0; offset <= 2; offset += 1) {
    const slots = generateSlotsForDayOffset(tech, offset, nowMs);
    const firstOpen = slots.find((s) => !s.disabled);
    if (firstOpen) {
      const dayLabel = offset === 0 ? 'Today' : offset === 1 ? 'Tomorrow' : '+2 Days';
      return `${dayLabel} ${firstOpen.label.split(' – ')[0]}`;
    }
  }
  return null;
}

export function getStatusBadgeMeta(status: BookingStatus): {
  label: string;
  className: string;
} {
  switch (status) {
    case 'assigned':
      return { label: 'Assigned', className: 'border-[#BFDBFE] bg-[#EFF6FF] text-[#1E40AF]' };
    case 'en_route':
      return { label: 'En Route', className: 'border-[#BFDBFE] bg-[#EFF6FF] text-[#1E40AF]' };
    case 'diagnosing':
      return { label: 'Diagnosing', className: 'border-[#BFDBFE] bg-[#EFF6FF] text-[#1E40AF]' };
    case 'quote_sent':
      return { label: 'Quote Sent', className: 'border-amber-300 bg-amber-50 text-[#D97706]' };
    case 'quote_approved':
      return { label: 'Quote Approved', className: 'border-green-200 bg-green-50 text-[#16A34A]' };
    case 'parts_pickup':
      return { label: 'Parts Pickup', className: 'border-[#BFDBFE] bg-[#EFF6FF] text-[#1E40AF]' };
    case 'repair_completed':
      return { label: 'Repair Completed', className: 'border-green-200 bg-green-50 text-[#16A34A]' };
    case 'paid':
      return { label: 'Paid', className: 'border-green-200 bg-green-50 text-[#16A34A]' };
    case 'emergency_reschedule':
      return { label: 'Emergency Reschedule', className: 'border-amber-300 bg-amber-50 text-[#D97706]' };
    case 'admin_queue':
      return { label: 'Admin Emergency Queue', className: 'border-amber-300 bg-amber-50 text-[#D97706]' };
    case 'disputed':
      return { label: 'Disputed (Locked)', className: 'border-red-200 bg-red-50 text-[#DC2626]' };
    case 'cancelled':
      return { label: 'Cancelled', className: 'border-red-200 bg-red-50 text-[#DC2626]' };
    default:
      return { label: status, className: 'border-[#BFDBFE] bg-[#EFF6FF] text-[#1E3A8A]' };
  }
}
