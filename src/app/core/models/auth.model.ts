export type UserRole = 'WARGA' | 'ADMIN' | 'PETUGAS';

export interface Pengguna {
  id: number;
  nama: string;
  email: string;
  peran: UserRole;
  nomorTelepon?: string;
  aktif: boolean;
  dibuatPada?: string;
}

export interface RegisterRequest {
  nama: string;
  email: string;
  kataSandi: string;
  nomorTelepon?: string;
}

export interface LoginResponse {
  accessToken: string;
  tokenType: string; // "Bearer"
  expiresIn: number; // 900 (15 menit)
  pengguna: Pengguna;
}

export interface LaporanResponse {
  id: number;
  namaPelapor: string;
  namaJenisBencana: string;
  namaWilayah: string;
  judul: string;
  deskripsi: string;
  latitude: number;
  longitude: number;
  statusVerifikasi: 'MENUNGGU' | 'DIVERIFIKASI' | 'DITOLAK' | string;
  catatanPetugas: string | null;
  waktuLaporan: string;
  waktuVerifikasi: string | null;
}
