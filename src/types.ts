export type UserRole = 'CUSTOMER' | 'ADMIN' | 'WORKER' | 'OWNER';

export interface UserProfile {
  id: string;
  username: string;
  password?: string;
  name: string;
  email: string;
  phone: string;
  role: UserRole;
  avatar?: string;
  created: string;
  muted_until?: number;
}

export type OrderStatus = 'BELUM_ORDER' | 'BOOKING' | 'ANTRIAN_LOGIN' | 'PROSES_WORKER' | 'BUTUH_LOGIN_ULANG' | 'SELESAI' | 'BATAL';

export interface GameOrder {
  id: string;
  customer_id: string;
  customer_name: string;
  customer_phone: string;
  game_name: string;
  package_name: string;
  price: number;
  status: OrderStatus;
  game_username: string;
  game_password?: string;
  login_method?: string;
  note?: string;
  payment_method?: 'QRIS' | 'DANA' | 'CASH' | string;
  payment_proof?: string;
  worker_id?: string;
  worker_name?: string;
  cloud_number?: string;
  created: string;
  updated: string;
  catalogId?: string;
  roblox_usernames?: string[];
  roblox_profiles?: any[];
  robloxUsername?: string;
  robloxDisplayName?: string;
  robloxAvatarUrl?: string;
  jokiPassword?: string;
  workerNote?: string;
  initialGameMoney?: string;
  paymentStatus?: string;
  orderStatus?: string;
  proofOfPayment?: string;
  totalPrice?: number;
  paymentMethod?: string;
  packageName?: string;
  customerName?: string;
  customerId?: string;
  orderId?: string;
}

export interface ChatMessage {
  id: string;
  order_id: string;
  sender_id: string;
  sender_name: string;
  sender_role: UserRole;
  message: string;
  is_read: boolean;
  created: string;
  createdAt?: string;
  media_url?: string;
  media_type?: 'IMAGE' | 'VIDEO';
  is_quick_reply?: boolean;
  is_system?: boolean;
  type?: string;
}

export interface GameItem {
  id: string;
  game_name: string;
  package_name: string;
  category: string;
  price: number;
  description: string;
  estimated_time: string;
  is_closed?: boolean;
  is_open?: boolean;
  stock?: number;
  robloxUsername?: string;
  robloxProfile?: any;
}

export interface PricelistItem {
  id: string;
  code: string;
  name: string;
  description: string;
  price: number;
  originalPrice?: number;
  estimatedTime: string;
  is_closed?: boolean;
}

export interface ReviewItem {
  id: string;
  userId?: string;
  userName: string; // Nama customer (misal: Ka****is atau custom dari admin)
  rating: number; // 4 atau 5 Bintang
  comment: string;
  catalogId: string; // ID Katalog Game terkait
  gameTitle: string; // Contoh: Drag Drive Simulator, Fish It!, Fisch
  productName: string; // Contoh: Custom Plate, 1 Ability Spin x3
  createdAt: any;
  isDummy?: boolean; // Penanda ulasan fiktif buatan admin
  helpfulCount?: number;
}

export interface GameCatalog {
  id: string;
  title: string;
  category: 'gift' | 'joki';
  imageUrl: string;
  isPopular?: boolean;
  discountTag?: string;
  totalSold?: number;
  pricelists: PricelistItem[];
  is_closed?: boolean;
}

export interface QuickReplyTemplate {
  id: string;
  shortcut: string;
  title: string;
  message: string;
}

export interface CartEntry {
  item: GameItem;
  qty: number;
}

export interface StaffAttendanceRecord {
  id: string;
  staff_id: string;
  staff_name: string;
  date: string;
  check_in: string;
  check_out?: string;
  status: 'HADIR' | 'IZIN' | 'SAKIT';
  notes?: string;
}

export interface FinanceRecord {
  id: string;
  type: 'INCOME' | 'EXPENSE';
  category: string;
  amount: number;
  description: string;
  date: string;
  created_by: string;
}

export const resolveChatRoomId = (rawId: string, currentOrders: GameOrder[] = []): string => {
  if (!rawId) return '';
  const clean = rawId.replace(/^direct-/, '');
  const ord = currentOrders.find(o => o.id === clean || o.customer_id === clean || o.customer_phone === clean);
  if (ord && ord.customer_id) {
    return `direct-${ord.customer_id}`;
  }
  if (clean.startsWith('cust-')) return `direct-${clean}`;
  if (clean.startsWith('ORD-') || clean.startsWith('ORD_')) {
    // If it's an order ID, try to find the order's customer_id
    const foundOrd = currentOrders.find(o => o.id === clean);
    if (foundOrd && foundOrd.customer_id) {
      return `direct-${foundOrd.customer_id}`;
    }
    return clean;
  }
  return `direct-${clean}`;
};

