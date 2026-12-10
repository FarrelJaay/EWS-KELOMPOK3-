export type UserRole = 'ADMIN' | 'WARGA';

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
  tokenType: string;
  expiresIn: number;
  pengguna: Pengguna;
}

export interface LaporanResponse {
  id: number;
  namaPelapor: string;
  namaJenisBencana: string;
  namaWilayah: string | null;
  judul: string;
  deskripsi: string;
  latitude: number | null;
  longitude: number | null;
  statusVerifikasi: 'MENUNGGU' | 'DIVERIFIKASI' | 'DITOLAK' | string;
  catatanPetugas: string | null;
  waktuLaporan: string;
  waktuVerifikasi: string | null;
}
